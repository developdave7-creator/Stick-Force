import type { Def, GameEvent, Intent, MoveDef } from './types.ts';
import { emptyIntent, overlap } from './types.ts';
import { Fighter, hitboxOf, defaultStats } from './fighter.ts';
import type { Stats } from './fighter.ts';
import { think } from './ai.ts';
import { ALL_ENEMIES, scaleEnemy } from './enemies.ts';

export const GRAVITY = 2600;
export const DASH_SPEED = 720;
export const DASH_TIME = 0.2;
export const PARRY_WINDOW = 0.18;
export const COMBO_WINDOW = 1.6;

export interface Projectile {
  x: number; y: number; vx: number; life: number; team: 0 | 1; owner: number;
  move: MoveDef; mult: number; hit: Set<number>;
}
export interface Strike { x: number; delay: number; owner: number; team: 0 | 1; move: MoveDef; mult: number }
export interface Field { owner: number; team: 0 | 1; t: number; tick: number; move: MoveDef; mult: number }
export type PickupType = 'health' | 'energy' | 'shield' | 'fury' | 'speed' | 'crit' | 'elemental' | 'crystal' | 'potion';
export interface Pickup { x: number; y: number; vy: number; type: PickupType; life: number }

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class World {
  width: number;
  fighters: Fighter[] = [];
  projectiles: Projectile[] = [];
  strikes: Strike[] = [];
  fields: Field[] = [];
  pickups: Pickup[] = [];
  events: GameEvent[] = [];
  rng: () => number;
  difficulty = 1;
  time = 0;
  player: Fighter | null = null;
  kills = 0;
  dropRate = 0.22;
  noDrops = false;

  constructor(width = 1600, seed = 1337) {
    this.width = width;
    this.rng = mulberry32(seed);
  }

  emit(e: GameEvent): void { if (this.events.length < 400) this.events.push(e); }
  drain(): GameEvent[] { const e = this.events; this.events = []; return e; }

  addPlayer(def: Def, stats: Stats = defaultStats(), x = 300): Fighter {
    const f = new Fighter(def, 0, stats);
    f.x = x; this.fighters.push(f); this.player = f; return f;
  }

  spawnEnemy(id: string, x: number, difficulty = this.difficulty): Fighter {
    const base = ALL_ENEMIES[id];
    if (!base) throw new Error('Unknown enemy ' + id);
    const f = new Fighter(scaleEnemy(base, difficulty), 1);
    f.x = Math.max(40, Math.min(this.width - 40, x));
    f.facing = f.x > (this.player?.x ?? 0) ? -1 : 1;
    this.fighters.push(f);
    this.emit({ type: 'spawn', x: f.x, y: 0, id: f.id, style: 'void' });
    return f;
  }

  foes(of: Fighter): Fighter[] { return this.fighters.filter((o) => o.team !== of.team && !o.dead); }
  nearestFoe(of: Fighter): Fighter | null {
    let best: Fighter | null = null; let bd = Infinity;
    for (const o of this.foes(of)) { const d = Math.abs(o.x - of.x); if (d < bd) { bd = d; best = o; } }
    return best;
  }
  enemiesAlive(): number { return this.fighters.filter((f) => f.team === 1 && !f.dead).length; }

  // ------------------------------------------------------------------ step
  step(dt: number, playerIntent: Intent = emptyIntent()): void {
    this.time += dt;
    for (const f of this.fighters) {
      if (f === this.player) f.intent = playerIntent;
      else if (f.team === 1 && !f.dead) f.intent = think(f, this, dt);
      else f.intent = emptyIntent();
      this.updateFighter(f, dt);
      f.prev = { ...f.intent };
    }
    this.updateProjectiles(dt);
    this.updateStrikes(dt);
    this.updateFields(dt);
    this.updatePickups(dt);
    this.separate();
    this.fighters = this.fighters.filter((f) => !(f.dead && f.deadT > 1.6 && f !== this.player));
  }

  // ------------------------------------------------------------- fighters
  private updateFighter(f: Fighter, dt: number): void {
    const I = f.intent; const P = f.prev;
    const pressed = (k: keyof Intent): boolean => !!I[k] && !P[k];
    for (const k of Object.keys(f.cd)) f.cd[k] = Math.max(0, f.cd[k] - dt);
    f.invuln = Math.max(0, f.invuln - dt);
    f.slowT = Math.max(0, f.slowT - dt);
    f.stunT = Math.max(0, f.stunT - dt);
    f.chainT = Math.max(0, f.chainT - dt);
    f.bufferT = Math.max(0, f.bufferT - dt);
    f.dashCd = Math.max(0, f.dashCd - dt);
    f.dashRecent = Math.max(0, f.dashRecent - dt);
    f.landT = Math.max(0, f.landT - dt);
    f.comboT = Math.max(0, f.comboT - dt);
    if (f.comboT === 0) f.combo = 0;
    for (const k of Object.keys(f.buffs) as (keyof typeof f.buffs)[]) f.buffs[k] = Math.max(0, f.buffs[k] - dt);
    if (f.bufferT === 0) f.buffer = '';
    f.t += dt;

    if (f.dead) { f.deadT += dt; this.physics(f, dt); return; }

    if (f.team === 0) f.energy = Math.min(f.maxEnergy, f.energy + f.def.energyRegen * f.stats.regenMul * dt);
    if (f.def.kind === 'boss') this.updateBoss(f);

    if (pressed('light')) { f.buffer = 'light'; f.bufferT = 0.3; }
    if (pressed('heavy')) { f.buffer = 'heavy'; f.bufferT = 0.3; }
    if (pressed('s1')) { f.buffer = 's1'; f.bufferT = 0.3; }
    if (pressed('s2')) { f.buffer = 's2'; f.bufferT = 0.3; }
    if (pressed('ult')) { f.buffer = 'ult'; f.bufferT = 0.3; }

    switch (f.state) {
      case 'hit':
        f.vx *= Math.pow(0.002, dt);
        if (f.grounded && f.t >= f.hitTime && !f.launched) this.setState(f, 'idle');
        break;
      case 'down':
        f.vx *= Math.pow(0.001, dt);
        if (f.t >= 0.55) this.setState(f, 'getup');
        break;
      case 'getup':
        if (f.t >= 0.3) { this.setState(f, 'idle'); f.invuln = Math.max(f.invuln, 0.2); }
        break;
      case 'dash':
        f.dashT -= dt;
        f.vx = f.facing * DASH_SPEED;
        if (f.dashT <= 0) { f.vx *= 0.3; this.setState(f, f.grounded ? 'idle' : 'fall'); f.dashRecent = 0.25; }
        break;
      case 'attack':
        this.runMove(f, dt);
        break;
      default:
        this.control(f, dt, pressed);
    }
    if (f.state === 'attack') this.maybeChain(f);
    this.physics(f, dt);
    if (f.state === 'idle' || f.state === 'run' || f.state === 'block' || f.state === 'jump' || f.state === 'fall') {
      if (!f.grounded) { const s = f.vy > 0 ? 'jump' : 'fall'; if (f.state !== s) this.setState(f, s); }
    }
  }

  private setState(f: Fighter, s: Fighter['state']): void {
    if (f.state === s) return;
    f.state = s; f.t = 0;
  }

  private control(f: Fighter, dt: number, pressed: (k: keyof Intent) => boolean): void {
    const I = f.intent;
    const locked = f.stunT > 0;
    // block
    const wantBlock = I.block && f.grounded && !locked;
    if (wantBlock) { f.blockT += dt; f.blocking = true; if (f.state !== 'block') this.setState(f, 'block'); }
    else { if (f.blocking) { f.blocking = false; f.blockT = 0; if (f.state === 'block') this.setState(f, 'idle'); } }

    if (!locked) {
      if (pressed('dash') && f.dashCd <= 0 && !f.blocking) this.startDash(f);
      if (f.state !== 'dash' && pressed('jump') && !f.blocking) {
        if (f.grounded) { f.vy = f.def.jumpV; f.grounded = false; f.jumps = 1; this.emit({ type: 'jump', x: f.x, y: f.y, team: f.team, sfx: 'jump' }); }
        else if (f.def.doubleJump && f.jumps < 2) { f.vy = f.def.jumpV * 0.92; f.jumps = 2; this.emit({ type: 'jump', x: f.x, y: f.y, team: f.team, sfx: 'jump', big: true }); }
      }
      if (f.state !== 'dash' && f.buffer && !f.blocking) this.tryBuffered(f);
    }
    if (f.state === 'dash' || f.state === 'attack') return;

    // movement
    const m = locked ? 0 : I.move;
    const speed = f.runSpeed * (f.blocking ? 0.35 : 1);
    const target = m * speed;
    const accel = f.grounded ? 3200 : 1600;
    if (Math.abs(target - f.vx) < accel * dt) f.vx = target;
    else f.vx += Math.sign(target - f.vx) * accel * dt;
    if (Math.abs(m) > 0.15) f.facing = m > 0 ? 1 : -1;
    else if (I.face !== 0) f.facing = I.face > 0 ? 1 : -1;
    if (f.grounded && !f.blocking && f.state !== 'hit') {
      const s = Math.abs(f.vx) > 20 ? 'run' : 'idle';
      if (f.state !== s && (f.state === 'idle' || f.state === 'run' || f.state === 'jump' || f.state === 'fall')) this.setState(f, s);
    }
  }

  private startDash(f: Fighter): void {
    const dir = Math.abs(f.intent.move) > 0.15 ? Math.sign(f.intent.move) : f.facing;
    f.facing = dir > 0 ? 1 : -1;
    this.setState(f, 'dash');
    f.dashT = DASH_TIME; f.dashCd = 0.8; f.invuln = Math.max(f.invuln, 0.17);
    f.dodgeCredit = true; f.vy = f.grounded ? 0 : f.vy * 0.3;
    this.emit({ type: 'dash', x: f.x, y: f.y, team: f.team, sfx: 'dash' });
  }

  private tryBuffered(f: Fighter): void {
    const b = f.buffer; const d = f.def;
    let ok = false;
    if (b === 'light') ok = this.startMove(f, this.pickLight(f), 1);
    else if (b === 'heavy') ok = this.startMove(f, f.grounded ? d.heavy : d.air, this.heavyMult(f));
    else if (b === 's1' && d.s1) ok = this.startMove(f, d.s1, f.stats.specialMul);
    else if (b === 's2' && d.s2) ok = this.startMove(f, d.s2, f.stats.specialMul);
    else if (b === 'ult' && d.ult) ok = this.startMove(f, d.ult, f.stats.ultMul);
    if (ok || b === '') { f.buffer = ''; f.bufferT = 0; }
    else if (b !== 'light' && b !== 'heavy') { f.buffer = ''; f.bufferT = 0; }
  }

  private pickLight(f: Fighter): MoveDef {
    if (!f.grounded) return f.def.air;
    const chain = f.def.light;
    f.chain = f.chainT > 0 ? (f.chain + 1) % chain.length : 0;
    return chain[f.chain];
  }
  private heavyMult(f: Fighter): number {
    let m = 1;
    if (f.chainT > 0 && f.chain >= 2) m *= 1.4;          // light-light-heavy finisher
    if (f.dashRecent > 0 || f.state === 'dash') m *= 1.25; // running attack
    return m;
  }

  /** Begin a move; returns false (and emits 'deny') when cost/cooldown/ult requirements fail. */
  startMove(f: Fighter, m: MoveDef, mult: number): boolean {
    if (f.cd[m.id] > 0) return false;
    if (m.ultimate) { if (f.ult < 100) { this.emit({ type: 'deny', x: f.x, y: f.y, team: f.team, sfx: 'deny' }); return false; } }
    else if (m.cost > 0 && f.energy < m.cost) { this.emit({ type: 'deny', x: f.x, y: f.y, team: f.team, sfx: 'deny' }); return false; }
    if (m.ultimate) { f.ult = 0; this.emit({ type: 'ultimate', x: f.x, y: f.y, team: f.team, style: m.style, text: m.label }); }
    else f.energy -= m.cost;
    if (m.cooldown > 0) f.cd[m.id] = m.cooldown * (f.def.kind === 'boss' && f.enraged ? 0.6 : 1);
    f.move = m; f.moveT = 0; f.moveStarted = false; f.moveMul = mult; f.hitIds.clear(); f.multiT = 0; f.serial++;
    f.blocking = false; f.blockT = 0;
    this.setState(f, 'attack');
    if (f.grounded) f.vx *= 0.15;
    return true;
  }

  private maybeChain(f: Fighter): void {
    const m = f.move; if (!m || !f.buffer) return;
    if (f.moveT < m.startup + m.active) return;          // only cancel in recovery
    if (m.ultimate || m.cost > 0) return;
    const isBasic = f.def.light.includes(m) || m === f.def.heavy || m === f.def.air;
    if (!isBasic) return;
    if (f.moveT >= m.startup + m.active + m.recovery * 0.45 && (f.buffer === 'light' || f.buffer === 'heavy')) {
      if (f.def.light.includes(m)) f.chainT = 0.5;
      this.endMove(f, false);
      this.tryBuffered(f);
    }
  }

  private endMove(f: Fighter, setIdle = true): void {
    const m = f.move;
    if (m && (f.def.light.includes(m))) f.chainT = 0.5;
    f.move = null; f.moveStarted = false;
    if (setIdle) this.setState(f, f.grounded ? 'idle' : 'fall');
  }

  private runMove(f: Fighter, dt: number): void {
    const m = f.move; if (!m) { this.setState(f, 'idle'); return; }
    f.moveT += dt * f.atkSpeed;
    const a0 = m.startup; const a1 = m.startup + m.active;
    if (f.moveT >= a0 && !f.moveStarted) { f.moveStarted = true; this.onActiveStart(f, m); }
    if (f.moveT >= a0 && f.moveT < a1) this.onActive(f, m, dt);
    if (f.moveT >= a1 && m.kind === 'rush') f.vx *= 0.5;
    if (f.moveT >= a1 + m.recovery) this.endMove(f);
  }

  private onActiveStart(f: Fighter, m: MoveDef): void {
    const s = f.def.scale;
    const mult = f.moveMul;
    this.emit({ type: 'swing', x: f.x, y: f.y + 60, team: f.team, style: m.style, sfx: m.sfx, id: f.id });
    switch (m.kind) {
      case 'projectile':
        this.projectiles.push({ x: f.x + f.facing * 40 * s, y: f.y + 62 * s, vx: f.facing * m.speed, life: 1.6, team: f.team, owner: f.id, move: m, mult, hit: new Set() });
        this.emit({ type: 'projectile', x: f.x, y: f.y + 62, style: m.style, team: f.team });
        break;
      case 'blink': {
        const t = this.nearestFoe(f);
        if (t && Math.abs(t.x - f.x) < 700) {
          const dir = Math.sign(t.x - f.x) || f.facing;
          this.emit({ type: 'blink', x: f.x, y: f.y, style: m.style, team: f.team });
          f.x = Math.max(30, Math.min(this.width - 30, t.x - dir * 55)); f.facing = dir > 0 ? 1 : -1;
          f.y = t.y; this.emit({ type: 'blink', x: f.x, y: f.y, style: m.style, team: f.team });
        }
        f.invuln = Math.max(f.invuln, 0.25);
        break;
      }
      case 'field':
        this.fields.push({ owner: f.id, team: f.team, t: m.duration, tick: 0, move: m, mult });
        f.buffs.shield = Math.max(f.buffs.shield, m.duration);
        this.emit({ type: 'field', x: f.x, y: f.y, style: m.style, radius: m.radius, team: f.team, big: true });
        break;
      case 'rain': {
        const foe = this.nearestFoe(f);
        const cx = foe ? foe.x : f.x + f.facing * 350;
        for (let i = 0; i < m.count; i++) {
          const x = cx + (m.count === 1 ? 0 : ((i / (m.count - 1)) - 0.5) * 2 * (260 + m.count * 14)) + (this.rng() - 0.5) * 50;
          this.strikes.push({ x: Math.max(20, Math.min(this.width - 20, x)), delay: 0.25 + i * 0.12 + this.rng() * 0.08, owner: f.id, team: f.team, move: m, mult });
        }
        break;
      }
      case 'area':
        this.emit({ type: 'impact', x: f.x + f.facing * m.offsetX, y: f.y, style: m.style, radius: m.reach * s, big: m.stun >= 3, sfx: m.sfx, team: f.team });
        break;
      default: break;
    }
  }

  private onActive(f: Fighter, m: MoveDef, dt: number): void {
    if (m.kind === 'rush') f.vx = f.facing * m.speed;
    if (m.kind === 'projectile' || m.kind === 'rain' || m.kind === 'field') return;
    if (m.hits > 1) {
      f.multiT += dt * f.atkSpeed;
      const interval = m.active / m.hits;
      if (f.multiT >= interval) { f.multiT -= interval; f.hitIds.clear(); }
    }
    const box = hitboxOf(f); if (!box) return;
    for (const t of this.foes(f)) {
      if (f.hitIds.has(t.id)) continue;
      if (overlap(box, t.hurtbox)) {
        f.hitIds.add(t.id);
        this.applyHit(f, t, m, f.moveMul);
      }
    }
  }

  // -------------------------------------------------------------- damage
  /** Returns true if damage/effect was actually applied (false when blocked fully, parried or invulnerable). */
  applyHit(att: Fighter | null, tgt: Fighter, m: MoveDef, mult: number, dirHint = 0): boolean {
    if (tgt.dead || tgt.invulnerable) {
      if (tgt.dodgeCredit && tgt.state === 'dash') { tgt.dodgeCredit = false; tgt.ult = Math.min(100, tgt.ult + 10); this.emit({ type: 'dodge', x: tgt.x, y: tgt.y + 60, team: tgt.team, text: 'DODGE' }); }
      return false;
    }
    const dir = att ? (Math.sign(tgt.x - att.x) || att.facing) : (dirHint || 1);
    const sourceDmg = att ? att.dmgMul : 1;
    let dmg = m.damage * mult * sourceDmg;
    let crit = false;
    if (att && this.rng() < att.critChance) { crit = true; dmg *= 1.7; }
    // facing check for guard: tgt must face the attacker
    const facingAtt = dir !== 0 && tgt.facing === -dir;
    if (tgt.blocking && tgt.grounded && facingAtt && m.kind !== 'rain') {
      if (tgt.blockT <= PARRY_WINDOW) {
        this.emit({ type: 'parry', x: tgt.x + dir * -20, y: tgt.y + 60, team: tgt.team, sfx: 'parry', text: 'PARRY' });
        tgt.ult = Math.min(100, tgt.ult + 15); tgt.energy = Math.min(tgt.maxEnergy, tgt.energy + 10);
        tgt.invuln = 0.3;
        if (att && !att.dead) { att.stunT = 0.5; att.vx = dir * -200; this.setState(att, 'hit'); att.hitTime = 0.55; att.move = null; }
        return false;
      }
      dmg *= 0.2;
      tgt.hp -= dmg * (100 / (100 + tgt.armor));
      tgt.vx += dir * m.knock * 0.3;
      tgt.energy = Math.max(0, tgt.energy - 4);
      this.emit({ type: 'block', x: tgt.x - tgt.facing * -20, y: tgt.y + 60, team: tgt.team, sfx: 'block', dmg });
      if (tgt.hp <= 0) this.kill(tgt, att);
      return false;
    }
    if (tgt.buffs.shield > 0) dmg *= 0.3;
    if (att && att.buffs.elem > 0) { dmg *= 1.15; tgt.slowT = Math.max(tgt.slowT, 1.2); }
    dmg *= 100 / (100 + tgt.armor);
    dmg = Math.max(1, Math.round(dmg * 10) / 10);
    tgt.hp -= dmg;
    if (att) {
      att.combo++; att.comboT = COMBO_WINDOW; att.bestCombo = Math.max(att.bestCombo, att.combo);
      if (att.team === 0 && !m.ultimate) att.ult = Math.min(100, att.ult + 2 + dmg * 0.18 + (att.combo >= 3 ? 1.5 : 0));
      if (att.team === 0) att.energy = Math.min(att.maxEnergy, att.energy + 2);
    }
    this.emit({ type: 'hit', x: tgt.x, y: tgt.y + 60 * tgt.def.scale, style: m.style, sfx: m.stun >= 3 ? 'heavy' : 'hit', dmg, crit, team: tgt.team, big: m.stun >= 3 || crit });
    // reaction
    if (tgt.hp <= 0) { tgt.vx = dir * (m.knock + 120); if (m.launch > 0 || m.stun >= 3) { tgt.vy = Math.max(m.launch, 300); tgt.grounded = false; } this.kill(tgt, att); return true; }
    if (m.freeze > 0) tgt.stunT = Math.max(tgt.stunT, m.freeze);
    if (m.slow > 0) tgt.slowT = Math.max(tgt.slowT, m.slow);
    if (m.stun > tgt.def.poise || m.freeze > 0 || m.launch > 0) {
      tgt.move = null; tgt.moveStarted = false; tgt.blocking = false; tgt.buffer = '';
      this.setState(tgt, 'hit');
      tgt.t = 0;
      tgt.hitTime = (0.22 + m.stun * 0.06) * (m.freeze > 0 ? 1 : 1) + (m.freeze > 0 ? m.freeze : 0);
      tgt.vx = dir * m.knock * (1 - Math.min(0.8, tgt.def.poise * 0.25));
      if (m.launch > 0) { tgt.vy = m.launch; tgt.grounded = false; tgt.launched = true; }
      else if (!tgt.grounded) { tgt.vy = Math.max(tgt.vy, 260); tgt.launched = true; }  // air juggle
    } else {
      tgt.vx += dir * m.knock * 0.12;
    }
    return true;
  }

  private kill(t: Fighter, killer: Fighter | null): void {
    t.hp = 0; t.dead = true; t.deadT = 0; t.move = null; t.blocking = false;
    this.setState(t, 'dead');
    t.launched = !t.grounded;
    this.emit({ type: 'kill', x: t.x, y: t.y + 50, team: t.team, style: 'slash', sfx: 'death', id: t.id });
    if (killer && killer.team === 0) killer.ult = Math.min(100, killer.ult + 10);
    if (t.team === 1) {
      this.kills++;
      if (!this.noDrops && this.rng() < (t.def.kind === 'enemy' ? this.dropRate : 1)) this.dropPickup(t.x);
    }
  }

  private dropPickup(x: number): void {
    const table: [PickupType, number][] = [['health', 5], ['energy', 4], ['shield', 2], ['fury', 2], ['speed', 2], ['crit', 2], ['elemental', 1], ['crystal', 2], ['potion', 1]];
    const total = table.reduce((s, [, w]) => s + w, 0);
    let r = this.rng() * total; let type: PickupType = 'health';
    for (const [t, w] of table) { if ((r -= w) <= 0) { type = t; break; } }
    this.pickups.push({ x, y: 40, vy: 400, type, life: 14 });
  }

  applyPickup(p: PickupType, f: Fighter): void {
    switch (p) {
      case 'health': f.hp = Math.min(f.maxHp, f.hp + f.maxHp * 0.2); break;
      case 'potion': f.hp = Math.min(f.maxHp, f.hp + f.maxHp * 0.5); break;
      case 'energy': f.energy = Math.min(f.maxEnergy, f.energy + f.maxEnergy * 0.4); break;
      case 'shield': f.buffs.shield = 6; break;
      case 'fury': f.buffs.fury = 8; break;
      case 'speed': f.buffs.speed = 8; break;
      case 'crit': f.buffs.crit = 10; break;
      case 'elemental': f.buffs.elem = 10; break;
      case 'crystal': f.ult = Math.min(100, f.ult + 35); break;
    }
    this.emit({ type: 'pickup', x: f.x, y: f.y + 60, text: p, team: f.team, sfx: 'pickup' });
  }

  // ------------------------------------------------------------- physics
  private physics(f: Fighter, dt: number): void {
    if (f.state !== 'dash' || !f.grounded) { f.vy -= GRAVITY * dt; }
    f.x += f.vx * dt; f.y += f.vy * dt;
    f.x = Math.max(30, Math.min(this.width - 30, f.x));
    if (f.y <= 0) {
      const wasAir = !f.grounded;
      f.y = 0;
      if (f.vy < 0) f.vy = 0;
      f.grounded = true; f.jumps = 0;
      if (wasAir) {
        f.landT = 0.12;
        if (f.launched && (f.state === 'hit' || f.state === 'dead')) {
          f.launched = false;
          if (f.state === 'hit') { this.setState(f, 'down'); this.emit({ type: 'down', x: f.x, y: 0, team: f.team, sfx: 'thud' }); }
          f.vx *= 0.3;
        } else if (!f.dead) { this.emit({ type: 'land', x: f.x, y: 0, team: f.team }); if (f.state === 'jump' || f.state === 'fall') this.setState(f, 'idle'); }
      }
    } else f.grounded = false;
  }

  private separate(): void {
    const live = this.fighters.filter((f) => !f.dead && f.grounded);
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
      const a = live[i]; const b = live[j];
      if (a.state === 'dash' || b.state === 'dash') continue;
      if (a.state === 'down' || b.state === 'down') continue;
      const min = 30 * ((a.def.scale + b.def.scale) / 2);
      const dx = b.x - a.x; const ad = Math.abs(dx);
      if (ad < min) {
        const push = (min - ad) / 2 * (dx >= 0 ? 1 : -1);
        a.x -= push; b.x += push;
        a.x = Math.max(30, Math.min(this.width - 30, a.x)); b.x = Math.max(30, Math.min(this.width - 30, b.x));
      }
    }
  }

  // ---------------------------------------------- projectiles / aoe / misc
  private updateProjectiles(dt: number): void {
    for (const p of this.projectiles) {
      p.x += p.vx * dt; p.life -= dt;
      const owner = this.fighters.find((f) => f.id === p.owner);
      const box = { l: p.x - 14, r: p.x + 14, b: p.y - 12, t: p.y + 12 };
      for (const t of this.fighters) {
        if (t.team === p.team || t.dead || p.hit.has(t.id)) continue;
        if (overlap(box, t.hurtbox)) {
          p.hit.add(t.id);
          this.applyHit(owner ?? null, t, p.move, p.mult, Math.sign(p.vx));
          if (!p.move.pierce) { p.life = 0; break; }
        }
      }
      if (p.x < 0 || p.x > this.width) p.life = 0;
    }
    this.projectiles = this.projectiles.filter((p) => p.life > 0);
  }

  private updateStrikes(dt: number): void {
    for (const s of this.strikes) {
      s.delay -= dt;
      if (s.delay <= 0) {
        const owner = this.fighters.find((f) => f.id === s.owner) ?? null;
        this.emit({ type: 'impact', x: s.x, y: 0, style: s.move.style, radius: s.move.radius, big: true, sfx: s.move.sfx, team: s.team });
        const box = { l: s.x - s.move.radius, r: s.x + s.move.radius, b: -20, t: 220 };
        for (const t of this.fighters) {
          if (t.team === s.team || t.dead) continue;
          if (overlap(box, t.hurtbox)) this.applyHit(owner, t, s.move, s.mult, Math.sign(t.x - s.x));
        }
      }
    }
    this.strikes = this.strikes.filter((s) => s.delay > 0);
  }

  private updateFields(dt: number): void {
    for (const fl of this.fields) {
      fl.t -= dt; fl.tick -= dt;
      const owner = this.fighters.find((f) => f.id === fl.owner);
      if (!owner || owner.dead) { fl.t = 0; continue; }
      if (fl.tick <= 0) {
        fl.tick = 0.35;
        const box = { l: owner.x - fl.move.radius, r: owner.x + fl.move.radius, b: -20, t: 200 };
        for (const t of this.foes(owner)) if (overlap(box, t.hurtbox)) this.applyHit(owner, t, fl.move, fl.mult, Math.sign(t.x - owner.x));
      }
    }
    this.fields = this.fields.filter((f) => f.t > 0);
  }

  private updatePickups(dt: number): void {
    const pl = this.player;
    for (const p of this.pickups) {
      p.life -= dt;
      p.vy -= 1800 * dt; p.y += p.vy * dt; if (p.y < 24) { p.y = 24; p.vy = Math.abs(p.vy) * 0.35; if (p.vy < 40) p.vy = 0; }
      if (pl && !pl.dead && Math.abs(pl.x - p.x) < 55 && pl.y < 90) { this.applyPickup(p.type, pl); p.life = 0; }
    }
    this.pickups = this.pickups.filter((p) => p.life > 0);
  }

  // --------------------------------------------------------------- bosses
  private updateBoss(f: Fighter): void {
    const r = f.hp / f.maxHp;
    const phase = r <= 0.33 ? 3 : r <= 0.66 ? 2 : 1;
    if (phase > f.phase) {
      f.phase = phase;
      this.emit({ type: 'phase', x: f.x, y: f.y + 80, text: phase === 3 ? 'ENRAGED' : 'PHASE ' + phase, team: 1, big: true });
      if (phase === 3) f.enraged = true;
      const minions = phase === 2 ? ['grunt', 'striker'] : ['archer', 'striker', 'mage'];
      for (let i = 0; i < minions.length; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        this.spawnEnemy(minions[i], f.x + side * (200 + i * 70), this.difficulty);
      }
      this.emit({ type: 'summon', x: f.x, y: f.y + 80, team: 1, text: 'SUMMON' });
    }
  }
}
