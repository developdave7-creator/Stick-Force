import Phaser from 'phaser';
import { svc, vibrate } from '../game/services.ts';
import { C, FONT, bar, button, txt } from '../game/ui.ts';
import { Encounter } from '../sim/encounter.ts';
import { WARRIOR_BY_ID } from '../sim/warriors.ts';
import { statsFor } from '../sim/progress.ts';
import { STAGES } from '../sim/modes.ts';
import type { ModeId } from '../sim/modes.ts';
import { Rig } from '../game/rig.ts';
import { Vfx } from '../game/vfx.ts';
import { Arena, GROUND_Y, WORLD_W } from '../game/arena.ts';
import type { Fighter } from '../sim/fighter.ts';
import type { PickupType } from '../sim/world.ts';
import { audio } from '../core/audio.ts';
import { TouchControls } from '../core/input.ts';
import type { GameEvent } from '../sim/types.ts';

const STEP = 1 / 60;
const PICKUP_COLOR: Record<PickupType, number> = { health: 0xff4d6a, potion: 0xff9ab0, energy: 0x4fd8ff, shield: 0x6fb8ff, fury: 0xff8a2a, speed: 0x7dffb0, crit: 0xffe14d, elemental: 0xc77bff, crystal: 0xb0f0ff };
const PICKUP_LABEL: Record<PickupType, string> = { health: '+', potion: '++', energy: 'E', shield: 'S', fury: 'F', speed: '»', crit: '✦', elemental: '✺', crystal: '◆' };

interface Item { g: Phaser.GameObjects.Graphics; rig: Rig }

export class GameScene extends Phaser.Scene {
  enc!: Encounter; mode: ModeId = 'campaign'; stage = 1;
  arena!: Arena; vfx!: Vfx; world!: Encounter['world'];
  items = new Map<number, Item>();
  fxg!: Phaser.GameObjects.Graphics; hud!: Phaser.GameObjects.Graphics; world2!: Phaser.GameObjects.Graphics;
  acc = 0; hitstop = 0; slowmo = 0; paused = false; ended = false; endT = 0;
  texts: Record<string, Phaser.GameObjects.Text> = {};
  dmgTexts: { t: Phaser.GameObjects.Text; life: number; vy: number }[] = [];
  banner!: Phaser.GameObjects.Text;
  lastState = ''; lastWave = -1; showDmg = true; intentOverride: any = null; blurHandler = () => {};
  dim!: Phaser.GameObjects.Rectangle;

  constructor() { super('Game'); }
  init(d: { mode: ModeId; stage: number }): void { this.mode = d.mode ?? 'campaign'; this.stage = d.stage ?? 1; }

  create(): void {
    const sd = svc.store.data; const set = sd.settings;
    const def = WARRIOR_BY_ID[sd.selected] ?? WARRIOR_BY_ID.warden;
    this.enc = new Encounter(this.mode, def, statsFor(sd, def.id), this.stage);
    this.world = this.enc.world;
    this.showDmg = set.showDamage || this.mode === 'training';
    const arenaId = this.mode === 'campaign' ? STAGES[this.stage - 1].arena : this.mode === 'bossrush' ? 'volcano' : this.mode === 'tournament' ? 'celestial' : this.mode === 'survival' ? 'forest' : 'battlefield';
    this.arena = new Arena(this, arenaId, set.quality);
    this.world2 = this.add.graphics().setDepth(5);
    this.vfx = new Vfx(this, 20); this.vfx.setQuality(set.quality);
    this.fxg = this.add.graphics().setDepth(18);
    this.hud = this.add.graphics().setScrollFactor(0).setDepth(100);
    this.cameras.main.setBounds(0, 0, WORLD_W, 720); this.cameras.main.setBackgroundColor(0x000000);
    this.dim = this.add.rectangle(640, 360, 1280, 720, 0x000000, 0).setScrollFactor(0).setDepth(90);
    this.texts.wave = txt(this, 640, 14, '', 26, '#ffffff', true).setOrigin(0.5, 0).setScrollFactor(0).setDepth(101);
    this.texts.combo = txt(this, 1240, 120, '', 40, '#ffc94d', true).setOrigin(1, 0).setScrollFactor(0).setDepth(101);
    this.texts.name = txt(this, 24, 10, def.name + '  Lv ' + sd.level, 20, '#ffffff', true).setScrollFactor(0).setDepth(101);
    this.texts.boss = txt(this, 640, 52, '', 18, '#ffffff', true).setOrigin(0.5, 0).setScrollFactor(0).setDepth(101);
    this.texts.buffs = txt(this, 24, 100, '', 16, '#ffe14d').setScrollFactor(0).setDepth(101);
    this.texts.keys = txt(this, 640, 690, '', 15, C.dim).setOrigin(0.5, 0).setScrollFactor(0).setDepth(101);
    this.banner = txt(this, 640, 250, '', 64, '#ffffff', true).setOrigin(0.5).setScrollFactor(0).setDepth(102).setAlpha(0);
    for (let i = 0; i < 3; i++) this.texts['cd' + i] = txt(this, 560 + i * 80, 640, '', 20, '#ffffff', true).setOrigin(0.5).setScrollFactor(0).setDepth(103);
    if (this.mode === 'training') this.texts.keys.setText('Training: infinite energy & ultimate · dummies respawn · Esc pauses');
    else if (!TouchControls.isTouchDevice()) this.texts.keys.setText('A/D move · W jump · J quick · K heavy · L block (tap = parry) · Shift dash · Q/E specials · R ultimate');

    // touch controls
    if (!svc.touch) { svc.touch = new TouchControls(document.getElementById('app')!); }
    svc.touch.settings = { scale: set.touchScale, opacity: set.touchOpacity, sensitivity: set.touchSensitivity }; svc.touch.vibrate = set.vibration; svc.touch.apply();
    svc.touch.show(TouchControls.isTouchDevice());
    svc.input.onPause = () => this.togglePause(); svc.onBack = () => this.togglePause();
    svc.input.onBlur = () => { if (set.pauseOnBlur && !this.ended) this.setPause(true); };
    this.events.once('shutdown', () => { svc.input.onPause = null; svc.input.onBlur = null; svc.onBack = null; svc.touch?.show(false); audio.stopMusic(); this.items.forEach((i) => i.g.destroy()); });
    audio.unlock(); audio.playMusic(arenaId);
    this.cameras.main.fadeIn(350, 0, 0, 0);
  }

  // ------------------------------------------------------------------ pause
  togglePause(): void { if (!this.ended && !this.paused) this.setPause(true); }
  setPause(v: boolean): void {
    if (!v || this.paused || this.ended) return;
    this.paused = true; audio.suspend(); svc.touch?.releaseAll(); svc.input.down.clear();
    this.scene.launch('Pause', { mode: this.mode, stage: this.stage });
    this.scene.pause();
  }
  /** Called by the Pause overlay. */
  resumeGame(): void {
    this.paused = false; audio.resume(); this.scene.resume();
    svc.input.onPause = () => this.togglePause(); svc.onBack = () => this.togglePause();
  }

  // ---------------------------------------------------------------- events
  private handle(e: GameEvent): void {
    this.vfx.handle(e, GROUND_Y);
    if (e.sfx) audio.sfx(e.sfx);
    const set = svc.store.data.settings;
    switch (e.type) {
      case 'hit':
        if (e.team === 1) { if (e.big) { this.hitstop = 0.06; this.cameras.main.shake(110, 0.004); } if (e.crit || e.big) vibrate(25); } else { this.cameras.main.shake(120, 0.006); vibrate(30); this.cameras.main.flash(80, 255, 40, 60, false); }
        if (this.showDmg && e.dmg) this.floatText(e.x, GROUND_Y - e.y - 30, String(Math.round(e.dmg)) + (e.crit ? '!' : ''), e.team === 0 ? '#ff6a7a' : e.crit ? '#ffe14d' : '#ffffff', e.crit ? 34 : 24);
        break;
      case 'parry': case 'dodge': this.floatText(e.x, GROUND_Y - e.y - 50, e.text ?? '', '#4fd8ff', 28); break;
      case 'pickup': this.floatText(e.x, GROUND_Y - e.y - 40, String(e.text ?? '').toUpperCase(), '#ffe14d', 22); break;
      case 'ultimate': this.slowmo = 0.8; this.cameras.main.flash(250, 255, 255, 255, false); this.cameras.main.shake(400, 0.008); this.showBanner(e.text ?? 'ULTIMATE', 0xffe27a); vibrate(120); break;
      case 'phase': this.showBanner(e.text ?? 'PHASE', 0xff6a4a); audio.sfx('boss'); this.cameras.main.shake(500, 0.01); break;
      case 'impact': if (e.big) this.cameras.main.shake(180, 0.007); break;
      default: void set; break;
    }
  }
  private floatText(x: number, y: number, s: string, color: string, size: number): void {
    if (this.dmgTexts.length > 40) { const o = this.dmgTexts.shift()!; o.t.destroy(); }
    const t = this.add.text(x, y, s, { fontFamily: FONT, fontSize: size + 'px', color, fontStyle: 'bold', stroke: '#000', strokeThickness: 4 }).setOrigin(0.5).setDepth(30);
    this.dmgTexts.push({ t, life: 0.9, vy: -90 });
  }
  private showBanner(s: string, color: number): void {
    this.banner.setText(s).setColor('#' + color.toString(16).padStart(6, '0')).setAlpha(1).setScale(1.3);
    this.tweens.add({ targets: this.banner, alpha: 0, scale: 1, duration: 1400, ease: 'Cubic.easeOut' });
  }

  // ----------------------------------------------------------------- update
  update(_t: number, deltaMs: number): void {
    const dtReal = Math.min(0.05, deltaMs / 1000);
    this.arena.update(dtReal, this.cameras.main.scrollX);
    this.vfx.update(this.paused ? 0 : dtReal);
    if (this.paused) { return; }

    let dt = dtReal;
    if (this.slowmo > 0) { this.slowmo -= dtReal; dt *= 0.4; }
    if (this.hitstop > 0) { this.hitstop -= dtReal; dt = 0; }

    const pl = this.enc.player;
    // input (keyboard + gamepad + touch are merged by the InputManager)
    if (svc.touch) svc.input.touch = svc.touch.intent;
    this.acc += dt; let ran = false;
    while (this.acc >= STEP) { this.acc -= STEP; this.enc.update(STEP, svc.input.getIntent()); ran = true; }
    if (ran) svc.input.clearLatch();
    for (const e of this.world.drain()) this.handle(e);

    this.syncFighters(dtReal);
    this.drawWorld(dtReal);
    this.updateCamera(pl);
    this.drawHud(pl);
    this.updateFloats(dtReal);

    // end handling
    if ((this.enc.state === 'won' || this.enc.state === 'lost') && !this.ended) {
      this.ended = true; this.endT = 0;
      this.showBanner(this.enc.state === 'won' ? 'STAGE CLEAR' : 'DEFEATED', this.enc.state === 'won' ? 0x58e08a : 0xff4d6a);
    }
    if (this.ended) {
      this.endT += dtReal;
      if (this.endT > 2.2) {
        const r = this.enc.rewards(); const won = this.enc.state === 'won';
        this.scene.start('Results', { mode: this.mode, stage: this.stage, won, xp: r.xp, coins: r.coins, crystals: r.crystals, kills: this.enc.enemiesDefeated, combo: pl.bestCombo, time: this.enc.elapsed, wave: this.mode === 'survival' ? this.enc.wave : won ? this.enc.totalWaves : this.enc.wave });
      }
    }
    // wave banner
    const label = this.enc.state + ':' + this.enc.wave;
    if (label !== this.lastState) {
      this.lastState = label;
      if (this.enc.state === 'fight' && this.mode !== 'training') {
        const last = this.mode !== 'survival' && this.enc.wave === this.enc.totalWaves - 1;
        this.showBanner(this.mode === 'survival' ? 'WAVE ' + (this.enc.wave + 1) : last && this.world.fighters.some((f) => f.def.kind === 'boss') ? 'BOSS' : 'WAVE ' + (this.enc.wave + 1), 0xffffff);
        if (this.world.fighters.some((f) => f.def.kind === 'boss')) audio.sfx('boss');
      }
    }
  }

  private syncFighters(dt: number): void {
    const live = new Set<number>();
    for (const f of this.world.fighters) {
      live.add(f.id);
      let it = this.items.get(f.id);
      if (!it) { it = { g: this.add.graphics().setDepth(10 + (f.team === 0 ? 1 : 0)), rig: new Rig() }; this.items.set(f.id, it); }
      it.rig.update(f, dt);
      it.g.clear();
      // shadow
      it.g.fillStyle(0x000000, 0.35); it.g.fillEllipse(f.x, GROUND_Y + 4, 60 * f.def.scale * Math.max(0.4, 1 - f.y / 400), 10);
      const alpha = f.dead ? Math.max(0, 1 - Math.max(0, f.deadT - 0.8) / 0.8) : f.invuln > 0 && f.state !== 'dash' && Math.floor(f.invuln * 30) % 2 === 0 ? 0.55 : 1;
      if (f.buffs.shield > 0) { it.g.lineStyle(3, 0x6fb8ff, 0.7); it.g.strokeCircle(f.x, GROUND_Y - f.y - 55 * f.def.scale, 62 * f.def.scale); it.g.fillStyle(0x6fb8ff, 0.1); it.g.fillCircle(f.x, GROUND_Y - f.y - 55 * f.def.scale, 62 * f.def.scale); }
      if (f.buffs.fury > 0) { it.g.lineStyle(2, 0xff8a2a, 0.5); it.g.strokeEllipse(f.x, GROUND_Y - f.y - 55 * f.def.scale, 56 * f.def.scale, 120 * f.def.scale); }
      it.rig.draw(it.g, f, GROUND_Y, alpha);
      if (f.slowT > 0 || f.stunT > 0) { it.g.fillStyle(0x9fe8ff, 0.18); it.g.fillCircle(f.x, GROUND_Y - f.y - 55 * f.def.scale, 40 * f.def.scale); }
      // ambient weapon/body fx
      if (f.state === 'dash' || (f.state === 'attack' && f.move?.kind === 'rush')) this.vfx.trail(f.x - f.facing * 20, GROUND_Y - f.y - 40, f.move?.style ?? 'shield');
      if (f.isActive && f.move && (f.move.style === 'fire' || f.move.style === 'lightning' || f.move.style === 'ice') && f.move.kind === 'melee') this.vfx.trail(f.x + f.facing * 60, GROUND_Y - f.y - 60, f.move.style);
    }
    for (const [id, it] of this.items) if (!live.has(id)) { it.g.destroy(); this.items.delete(id); }
  }

  private drawWorld(dt: number): void {
    const g = this.world2; g.clear(); const w = this.world; const tm = this.time.now / 1000; void dt;
    for (const p of w.pickups) {
      const c = PICKUP_COLOR[p.type]; const y = GROUND_Y - p.y - Math.sin(tm * 4 + p.x) * 4;
      g.fillStyle(c, 0.25); g.fillCircle(p.x, y, 20 + Math.sin(tm * 6) * 2); g.fillStyle(c, 1); g.fillCircle(p.x, y, 10); g.lineStyle(2, 0xffffff, 0.8); g.strokeCircle(p.x, y, 10);
      if (p.life < 4 && Math.floor(p.life * 6) % 2 === 0) g.fillStyle(0x000000, 0.5), g.fillCircle(p.x, y, 10);
    }
    for (const s of w.strikes) {
      const t = Math.max(0, s.delay); const r = s.move.radius;
      g.lineStyle(3, 0xff4d3a, 0.6); g.strokeEllipse(s.x, GROUND_Y + 2, r * 2, 20); g.fillStyle(0xff4d3a, 0.15 * (1 - Math.min(1, t))); g.fillEllipse(s.x, GROUND_Y + 2, r * 2, 20);
      const fall = Math.min(1, t / 0.45); const my = GROUND_Y - 30 - fall * 560;
      const col = s.move.style === 'arrow' ? 0xdfffe9 : s.move.style === 'void' ? 0xb48aff : 0xff7a30;
      if (s.move.style === 'arrow') { g.lineStyle(3, col, 1); g.lineBetween(s.x, my, s.x, my - 50); } else { g.fillStyle(col, 0.3); g.fillCircle(s.x + fall * 80, my, 40); g.fillStyle(col, 1); g.fillCircle(s.x + fall * 80, my, 22); g.lineStyle(10, col, 0.4); g.lineBetween(s.x + fall * 80, my, s.x + fall * 140, my - 90); }
    }
    for (const fl of w.fields) {
      const o = w.fighters.find((f) => f.id === fl.owner); if (!o) continue;
      const r = fl.move.radius; const a = 0.25 + Math.sin(tm * 8) * 0.06;
      g.fillStyle(0x6fb8ff, a * 0.5); g.fillCircle(o.x, GROUND_Y - o.y - 50, r * 0.9); g.lineStyle(4, 0x9fd8ff, 0.8); g.strokeCircle(o.x, GROUND_Y - o.y - 50, r * 0.9);
      g.lineStyle(2, 0xffffff, 0.5); g.strokeCircle(o.x, GROUND_Y - o.y - 50, r * 0.9 * (0.5 + 0.5 * ((tm * 2) % 1)));
    }
    const fx = this.fxg; fx.clear();
    for (const p of w.projectiles) {
      const st = p.move.style; const c = st === 'fire' ? 0xff7a30 : st === 'ice' ? 0x9fe8ff : st === 'lightning' ? 0xfff27a : st === 'void' ? 0xb48aff : st === 'arcane' ? 0xd9a6ff : 0xdfffe9; const y = GROUND_Y - p.y;
      const d = Math.sign(p.vx);
      fx.lineStyle(6, c, 0.25); fx.lineBetween(p.x, y, p.x - d * 60, y); fx.lineStyle(2.5, c, 1); fx.lineBetween(p.x, y, p.x - d * 40, y);
      if (st === 'arrow') { fx.fillStyle(0xffffff, 1); fx.fillTriangle(p.x, y, p.x - d * 10, y - 4, p.x - d * 10, y + 4); } else { fx.fillStyle(c, 0.35); fx.fillCircle(p.x, y, 16); fx.fillStyle(c, 1); fx.fillCircle(p.x, y, 8); }
      if (Math.random() < 0.5) this.vfx.trail(p.x, y, st);
    }
  }

  private updateCamera(pl: Fighter): void {
    const cam = this.cameras.main; const foe = this.world.nearestFoe(pl);
    let tx = pl.x; if (foe) tx = (pl.x * 2 + foe.x) / 3;
    const target = Phaser.Math.Clamp(tx - 640, 0, WORLD_W - 1280);
    cam.scrollX += (target - cam.scrollX) * 0.12; cam.scrollY = 0;
  }

  private drawHud(pl: Fighter): void {
    const g = this.hud; g.clear();
    g.fillStyle(0x000000, 0.35); g.fillRoundedRect(14, 8, 400, 108, 12);
    bar(g, 24, 38, 380, 22, pl.hp / pl.maxHp, 0xe8445a);
    bar(g, 24, 64, 300, 14, pl.energy / pl.maxEnergy, 0x4fd8ff);
    const full = pl.ult >= 100; bar(g, 24, 84, 300, 14, pl.ult / 100, full ? 0xffe27a : 0xa57bff);
    this.texts.name.setText(pl.def.name + '   ' + Math.ceil(pl.hp) + '/' + pl.maxHp + (full ? '    ULTIMATE READY (R)' : ''));
    this.texts.wave.setText(this.mode === 'survival' ? 'Survival · Wave ' + (this.enc.wave + (this.enc.state === 'fight' ? 1 : 0)) : this.mode === 'training' ? 'Training Arena' : (this.mode === 'campaign' ? 'Stage ' + this.stage + ' · ' : this.mode === 'bossrush' ? 'Boss Rush · ' : 'Tournament · ') + 'Round ' + Math.min(this.enc.totalWaves, this.enc.wave + 1) + '/' + this.enc.totalWaves);
    this.texts.combo.setText(pl.combo >= 2 ? pl.combo + ' HIT' + (pl.combo > 2 ? 'S' : '') : '').setAlpha(Math.min(1, pl.comboT * 1.5));
    const buffs = Object.entries(pl.buffs).filter(([, v]) => v > 0).map(([k, v]) => k.toUpperCase() + ' ' + v.toFixed(0) + 's'); this.texts.buffs.setText(buffs.join('   '));
    // enemy bars + boss bar
    const cam = this.cameras.main;
    for (const f of this.world.fighters) {
      if (f.team !== 1 || f.dead || f.def.kind === 'boss') continue;
      const x = f.x - cam.scrollX, y = GROUND_Y - f.y - 130 * f.def.scale; bar(g, x - 28, y, 56, 7, f.hp / f.maxHp, 0xff6a4a);
    }
    const boss = this.world.fighters.find((f) => f.def.kind === 'boss' && !f.dead);
    if (boss) { g.fillStyle(0x000000, 0.4); g.fillRoundedRect(340, 46, 600, 40, 10); bar(g, 350, 66, 580, 14, boss.hp / boss.maxHp, boss.enraged ? 0xff2a2a : 0xff8a2a); this.texts.boss.setText(boss.def.name + (boss.enraged ? ' — ENRAGED' : boss.phase === 2 ? ' — Phase 2' : '')); } else this.texts.boss.setText('');
    // ability HUD (desktop) and touch cooldowns
    const abil: [string, string][] = [['s1', 'Q'], ['s2', 'E'], ['ult', 'R']];
    abil.forEach(([k, key], i) => {
      const m = k === 's1' ? pl.def.s1 : k === 's2' ? pl.def.s2 : pl.def.ult; if (!m) return;
      const cd = pl.cd[m.id] ?? 0; const frac = m.cooldown ? cd / m.cooldown : 0;
      const ok = m.ultimate ? pl.ult >= 100 && cd <= 0 : pl.energy >= m.cost && cd <= 0;
      const x = 520 + i * 80, y = 610;
      g.fillStyle(0x000000, 0.5); g.fillRoundedRect(x, y, 64, 64, 12); g.lineStyle(3, ok ? (m.ultimate ? 0xffe27a : 0x4fd8ff) : 0x444a6a, 1); g.strokeRoundedRect(x, y, 64, 64, 12);
      if (frac > 0) { g.fillStyle(0x000000, 0.65); g.fillRect(x + 3, y + 3, 58, 58 * frac); }
      this.texts['cd' + i].setPosition(x + 32, y + 32).setText(cd > 0 ? cd.toFixed(1) : key).setAlpha(ok || cd > 0 ? 1 : 0.5);
      svc.touch?.setCooldown(k, frac, ok);
    });
    svc.touch?.setCooldown('dash', pl.dashCd / 0.8, pl.dashCd <= 0);
  }

  private updateFloats(dt: number): void {
    for (const d of this.dmgTexts) { d.life -= dt; d.t.y += d.vy * dt; d.t.setAlpha(Math.max(0, d.life / 0.9)); if (d.life <= 0) d.t.destroy(); }
    this.dmgTexts = this.dmgTexts.filter((d) => d.life > 0);
  }
}
