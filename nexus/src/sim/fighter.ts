import type { Def, FState, Intent, MoveDef, Rect } from './types.ts';
import { emptyIntent } from './types.ts';

export interface Stats {
  hpMul: number; dmgMul: number; armorAdd: number; critAdd: number;
  atkSpeedMul: number; regenMul: number; specialMul: number; ultMul: number;
}
export const defaultStats = (): Stats => ({
  hpMul: 1, dmgMul: 1, armorAdd: 0, critAdd: 0, atkSpeedMul: 1, regenMul: 1, specialMul: 1, ultMul: 1,
});

export interface AIState {
  mode: string; t: number; cd: number; hold: number; seen: number; strafe: number; summoned: number;
}

export const HURT_W = 24;
export const HURT_H = 104;

let nextId = 1;
export const resetIds = (): void => { nextId = 1; };

export class Fighter {
  id = nextId++;
  team: 0 | 1;
  def: Def;
  stats: Stats;
  x = 0; y = 0; vx = 0; vy = 0;
  facing: 1 | -1 = 1;
  hp: number; maxHp: number;
  energy: number; maxEnergy: number;
  ult = 0;
  state: FState = 'idle';
  t = 0;
  move: MoveDef | null = null;
  moveT = 0;
  moveStarted = false;
  moveMul = 1;
  hitIds = new Set<number>();
  multiT = 0;
  serial = 0;
  chain = 0; chainT = 0;
  buffer: '' | 'light' | 'heavy' | 's1' | 's2' | 'ult' = ''; bufferT = 0;
  cd: Record<string, number> = {};
  slowT = 0; stunT = 0; invuln = 0; dashT = 0; dashCd = 0; dashRecent = 0; hitTime = 0;
  blockT = 0; blocking = false;
  jumps = 0; grounded = true; launched = false; landT = 0;
  buffs = { fury: 0, speed: 0, crit: 0, shield: 0, elem: 0 };
  combo = 0; comboT = 0; bestCombo = 0;
  prev: Intent = emptyIntent();
  intent: Intent = emptyIntent();
  ai: AIState | null = null;
  phase = 1; enraged = false;
  dead = false; deadT = 0;
  dodgeCredit = false;
  fieldT = 0;

  constructor(def: Def, team: 0 | 1, stats: Stats = defaultStats()) {
    this.def = def; this.team = team; this.stats = stats;
    this.maxHp = Math.round(def.hp * stats.hpMul);
    this.hp = this.maxHp;
    this.maxEnergy = def.energy;
    this.energy = def.energy;
    if (team === 1) this.ai = { mode: 'idle', t: 0, cd: 0.8, hold: 0, seen: 0, strafe: 1, summoned: 0 };
  }

  get armor(): number { return this.def.armor + this.stats.armorAdd; }
  get critChance(): number { return this.def.crit + this.stats.critAdd + (this.buffs.crit > 0 ? 0.3 : 0); }
  get dmgMul(): number {
    return this.def.dmg * this.stats.dmgMul * (this.buffs.fury > 0 ? 1.5 : 1) * (this.enraged ? 1.25 : 1);
  }
  get atkSpeed(): number {
    return this.def.atkSpeed * this.stats.atkSpeedMul * (this.buffs.speed > 0 ? 1.25 : 1) *
      (this.slowT > 0 ? 0.7 : 1) * (this.enraged ? 1.2 : 1);
  }
  get runSpeed(): number {
    return this.def.speed * (this.slowT > 0 ? 0.45 : 1) * (this.buffs.speed > 0 ? 1.3 : 1) * (this.enraged ? 1.25 : 1);
  }
  get hurtbox(): Rect {
    const s = this.def.scale;
    const lying = this.state === 'down' || this.state === 'dead';
    if (lying) return { l: this.x - 50 * s, r: this.x + 50 * s, b: this.y, t: this.y + 26 * s };
    return { l: this.x - HURT_W * s, r: this.x + HURT_W * s, b: this.y, t: this.y + HURT_H * s };
  }
  get invulnerable(): boolean {
    return this.invuln > 0 || this.state === 'down' || this.state === 'getup' || this.dead;
  }
  get inAttack(): boolean { return this.state === 'attack'; }
  /** True while the active frames of the current move are running. */
  get isActive(): boolean {
    const m = this.move;
    return !!m && this.state === 'attack' && this.moveT >= m.startup && this.moveT < m.startup + m.active;
  }
}

/** Hitbox for melee-type moves while active; null otherwise. */
export function hitboxOf(f: Fighter): Rect | null {
  const m = f.move;
  if (!m || !f.isActive) return null;
  if (m.kind === 'projectile' || m.kind === 'rain' || m.kind === 'field') return null;
  const s = f.def.scale;
  if (m.kind === 'area') {
    const cx = f.x + f.facing * m.offsetX;
    const b = f.y + m.yOff;
    return { l: cx - m.reach * s, r: cx + m.reach * s, b, t: b + m.height };
  }
  const x0 = f.x + f.facing * m.offsetX;
  const x1 = x0 + f.facing * m.reach * s;
  const b = f.y + m.yOff;
  return { l: Math.min(x0, x1), r: Math.max(x0, x1), b, t: b + m.height * s };
}
