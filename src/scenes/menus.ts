import Phaser from 'phaser';
import { svc, applySettings } from '../game/services.ts';
import { C, FONT, backdrop, bar, button, onBack, panel, title, txt } from '../game/ui.ts';
import { WARRIORS, WARRIOR_BY_ID, UNLOCK_COST } from '../sim/warriors.ts';
import { STAGES } from '../sim/modes.ts';
import type { ModeId } from '../sim/modes.ts';
import { UPGRADES, buyUpgrade, upgradeCost, unlockWarrior, xpForLevel, addXp } from '../sim/progress.ts';
import { Rig } from '../game/rig.ts';
import { Fighter } from '../sim/fighter.ts';
import { ACTIONS } from '../core/bindings.ts';
import type { Action } from '../core/bindings.ts';
import { audio } from '../core/audio.ts';

const save = () => svc.store.data;
const persist = () => void svc.store.save();

export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }
  create(): void {
    backdrop(this);
    txt(this, 640, 330, 'NEXUS STICKFORCE', 64, '#ffffff', true).setOrigin(0.5);
    txt(this, 640, 400, 'Loading…', 24, C.dim).setOrigin(0.5);
    void svc.store.load().then(() => { applySettings(save().settings); this.scene.start('Menu'); });
  }
}

export class MenuScene extends Phaser.Scene {
  constructor() { super('Menu'); }
  create(): void {
    backdrop(this); svc.touch?.show(false); audio.stopMusic();
    const s = save();
    // animated hero strip
    const g = this.add.graphics().setDepth(1);
    const rigs = WARRIORS.map((d, i) => ({ f: Object.assign(new Fighter(d, 0), { x: 760 + i * 120, state: 'idle' as const }), r: new Rig() }));
    rigs[1].f.facing = -1; rigs[3].f.facing = -1;
    this.events.on('update', (_t: number, dt: number) => { g.clear(); rigs.forEach(({ f, r }, i) => { f.t += dt / 1000; r.update(f, dt / 1000); r.draw(g, f, 640 + (i % 2) * 20); }); });
    txt(this, 48, 40, 'NEXUS STICKFORCE', 62, '#ffffff', true);
    txt(this, 52, 112, 'RIFT ARENA', 40, '#4fd8ff', true);
    txt(this, 52, 160, 'Level ' + s.level + '   ·   ' + s.coins + ' coins   ·   ' + s.crystals + ' crystals', 20, C.dim);
    const items: [string, () => void, number?][] = [
      ['Continue', () => this.go('campaign', Math.min(5, s.stagesCompleted + 1)), C.green],
      ['Story Campaign', () => this.scene.start('Stages')],
      ['Arena Survival', () => this.go('survival')], ['Boss Rush', () => this.go('bossrush')],
      ['Tournament', () => this.go('tournament')], ['Training', () => this.go('training')],
      ['Warriors', () => this.scene.start('Warriors')], ['Upgrades', () => this.scene.start('Upgrades')],
      ['Settings', () => this.scene.start('Settings')], ['Credits', () => this.scene.start('Credits')],
    ];
    items.forEach(([l, cb, col], i) => button(this, 190 + (i % 2) * 300, 250 + Math.floor(i / 2) * 78, 280, 62, l, cb, col ?? C.line));
    txt(this, 48, 690, 'D-Tech Nexus Group  ·  Founder David Mutemwa  ·  v' + __APP_VERSION__, 16, C.dim);
  }
  private go(mode: ModeId, stage = 1): void { svc.audio.sfx('confirm'); this.scene.start('Game', { mode, stage }); }
}

export class StageScene extends Phaser.Scene {
  constructor() { super('Stages'); }
  create(): void {
    backdrop(this); title(this, 'Story Campaign', 'The Rift is open. Fight through five stages.'); onBack(this, () => this.scene.start('Menu'));
    const done = save().stagesCompleted;
    STAGES.forEach((st, i) => {
      const x = 60 + i * 236, y = 150, open = st.id <= done + 1;
      panel(this, x, y, 220, 400, open ? C.cyan : 0x2a2e48);
      txt(this, x + 16, y + 16, 'Stage ' + st.id, 18, C.dim);
      txt(this, x + 16, y + 42, st.name, 24, open ? '#ffffff' : '#555a80', true).setWordWrapWidth(190);
      const d = txt(this, x + 16, y + 128, open ? st.story : 'Complete Stage ' + (st.id - 1) + ' to unlock.', 15, C.dim); d.setWordWrapWidth(190);
      txt(this, x + 16, y + 290, 'Waves: ' + st.waves.length + (st.waves[st.waves.length - 1].length === 1 ? ' + boss' : ''), 16, C.text);
      txt(this, x + 16, y + 314, st.reward.coins + ' coins · ' + st.reward.xp + ' xp' + (st.reward.unlock ? ' · unlocks ' + WARRIOR_BY_ID[st.reward.unlock].name : ''), 14, '#ffc94d').setWordWrapWidth(190);
      const b = button(this, x + 110, y + 368, 180, 44, done >= st.id ? 'Replay' : 'Fight', () => this.scene.start('Game', { mode: 'campaign', stage: st.id }), done >= st.id ? C.green : C.cyan); b.setEnabled(open);
    });
    button(this, 150, 650, 200, 50, 'Back', () => this.scene.start('Menu'));
  }
}

export class WarriorScene extends Phaser.Scene {
  sel = 0; gfx!: Phaser.GameObjects.Graphics; ui: Phaser.GameObjects.GameObject[] = []; rig = new Rig(); fighter!: Fighter; clock = 0;
  constructor() { super('Warriors'); }
  create(): void {
    backdrop(this); title(this, 'Warriors', 'Choose and unlock your fighter.'); onBack(this, () => this.scene.start('Menu'));
    this.sel = Math.max(0, WARRIORS.findIndex((w) => w.id === save().selected));
    this.gfx = this.add.graphics().setDepth(2);
    button(this, 150, 650, 200, 50, 'Back', () => this.scene.start('Menu'));
    this.events.on('update', (_t: number, dt: number) => this.anim(dt / 1000));
    this.render();
  }
  private anim(dt: number): void {
    this.clock += dt; const f = this.fighter; if (!f) return;
    const phase = this.clock % 4;
    f.state = phase < 2 ? 'idle' : 'attack'; f.t += dt;
    if (f.state === 'attack') { const d = f.def; if (!f.move || phase < 2.02) { f.move = d.light[0]; f.moveT = 0; } f.moveT += dt; if (f.moveT > 0.6) { f.move = d.heavy; f.moveT = (phase - 2) % 0.9; } }
    else f.move = null;
    this.rig.update(f, dt); this.gfx.clear(); this.rig.draw(this.gfx, f, 430);
  }
  private render(): void {
    this.ui.forEach((o) => o.destroy()); this.ui = []; const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => { this.ui.push(o); return o; };
    const d = WARRIORS[this.sel]; const owned = save().unlocked.includes(d.id);
    this.fighter = Object.assign(new Fighter(d, 0), { x: 330, facing: 1 as const }); this.rig = new Rig();
    WARRIORS.forEach((w, i) => { const b = button(this, 120 + i * 170, 150, 160, 48, w.name.split(' ')[1] ?? w.name, () => { this.sel = i; this.render(); }, i === this.sel ? C.cyan : C.line); add(b.box); });
    add(panel(this, 60, 200, 520, 420));
    add(txt(this, 600, 190, d.name, 40, '#ffffff', true)); add(txt(this, 602, 238, d.title + ' · ' + d.fightingStyle, 20, '#4fd8ff'));
    add(txt(this, 602, 272, d.blurb, 18, C.dim).setWordWrapWidth(620));
    const stats: [string, number, number][] = [['Health', d.hp, 170], ['Armour', d.armor, 50], ['Speed', d.speed, 320], ['Energy', d.energy, 150], ['Crit', d.crit * 100, 25]];
    const sg = add(this.add.graphics());
    stats.forEach(([n, v, mx], i) => { add(txt(this, 602, 330 + i * 30, n, 18, C.text)); bar(sg, 710, 336 + i * 30, 260, 14, v / mx, C.cyan); add(txt(this, 985, 328 + i * 30, String(Math.round(v)), 18, C.dim)); });
    const moves = [d.s1, d.s2, d.ult].filter(Boolean) as NonNullable<typeof d.s1>[];
    add(txt(this, 602, 490, 'Abilities', 20, '#ffc94d', true));
    moves.forEach((m, i) => add(txt(this, 602, 520 + i * 28, (m.ultimate ? 'Ultimate' : i === 0 ? 'Q' : 'E') + ' · ' + m.label + (m.cost ? '  (' + m.cost + ' energy, ' + m.cooldown + 's)' : '  (full ultimate meter)'), 17, C.text)));
    const ups = save().upgrades[d.id]; const total = ups ? Object.values(ups).reduce((a, b) => a + (b ?? 0), 0) : 0;
    add(txt(this, 80, 570, owned ? 'Upgrade ranks: ' + total : 'Locked', 18, owned ? C.dim : '#ff7a8a'));
    const cost = UNLOCK_COST[d.id] ?? 0;
    if (owned) {
      const sel = save().selected === d.id;
      const b = button(this, 330, 590, 240, 52, sel ? 'Selected' : 'Select', () => { save().selected = d.id; persist(); svc.audio.sfx('confirm'); this.render(); }, sel ? C.green : C.cyan); b.setEnabled(!sel); add(b.box);
    } else {
      const b = button(this, 330, 590, 280, 52, 'Unlock · ' + cost + ' coins', () => { if (unlockWarrior(save(), d.id, cost)) { persist(); svc.audio.sfx('pickup'); this.render(); } }, C.gold); b.setEnabled(save().coins >= cost); add(b.box);
    }
    add(txt(this, 1060, 90, save().coins + ' coins', 22, '#ffc94d', true).setOrigin(1, 0));
  }
}

export class UpgradeScene extends Phaser.Scene {
  ui: Phaser.GameObjects.GameObject[] = [];
  constructor() { super('Upgrades'); }
  create(): void { backdrop(this); title(this, 'Upgrades', 'Spend skill points earned from levelling up.'); onBack(this, () => this.scene.start('Menu')); button(this, 150, 650, 200, 50, 'Back', () => this.scene.start('Menu')); this.render(); }
  private render(): void {
    this.ui.forEach((o) => o.destroy()); this.ui = []; const s = save(); const w = WARRIOR_BY_ID[s.selected];
    this.ui.push(txt(this, 1230, 40, w.name, 30, '#ffffff', true).setOrigin(1, 0));
    this.ui.push(txt(this, 1230, 80, 'Level ' + s.level + '  ·  ' + s.skillPoints + ' skill points', 20, '#ffc94d').setOrigin(1, 0));
    const xg = this.add.graphics(); this.ui.push(xg); bar(xg, 930, 118, 300, 12, s.xp / xpForLevel(s.level), C.violet);
    UPGRADES.forEach((u, i) => {
      const x = 60 + (i % 2) * 590, y = 150 + Math.floor(i / 2) * 118; const rank = s.upgrades[w.id]?.[u.id] ?? 0; const cost = upgradeCost(rank);
      this.ui.push(panel(this, x, y, 570, 100));
      this.ui.push(txt(this, x + 18, y + 14, u.name, 24, '#ffffff', true)); this.ui.push(txt(this, x + 18, y + 48, u.desc, 16, C.dim));
      const pg = this.add.graphics(); this.ui.push(pg); for (let k = 0; k < u.max; k++) { pg.fillStyle(k < rank ? C.cyan : 0x2a2e48, 1); pg.fillRoundedRect(x + 18 + k * 22, y + 76, 18, 10, 3); }
      const b = button(this, x + 480, y + 50, 150, 52, rank >= u.max ? 'Max' : 'Buy · ' + cost, () => { if (buyUpgrade(s, w.id, u.id)) { persist(); svc.audio.sfx('pickup'); this.render(); } }, C.gold);
      b.setEnabled(rank < u.max && s.skillPoints >= cost); this.ui.push(b.box);
    });
  }
}

export class CreditsScene extends Phaser.Scene {
  constructor() { super('Credits'); }
  create(): void {
    backdrop(this); title(this, 'Credits'); onBack(this, () => this.scene.start('Menu'));
    const lines = ['Nexus Stickforce: Rift Arena', '', 'Developer: D-Tech Nexus Group', 'Founder: David Mutemwa', '', 'Engine: Phaser 3 · TypeScript · Vite', 'Desktop: Electron   ·   Android: Capacitor', '', 'All characters, effects, sounds and music are original and generated procedurally.'];
    lines.forEach((l, i) => txt(this, 640, 190 + i * 40, l, i === 0 ? 38 : 22, i === 0 ? '#ffffff' : C.dim, i === 0).setOrigin(0.5));
    button(this, 150, 650, 200, 50, 'Back', () => this.scene.start('Menu'));
  }
}

export class SettingsScene extends Phaser.Scene {
  ui: Phaser.GameObjects.GameObject[] = []; tab = 0; confirmReset = false;
  constructor() { super('Settings'); }
  create(): void {
    backdrop(this); title(this, 'Settings'); onBack(this, () => { void svc.store.save(); this.scene.start('Menu'); });
    ['Audio & display', 'Controls', 'Touch', 'Save data'].forEach((t, i) => button(this, 150 + i * 200, 120, 190, 44, t, () => { this.tab = i; this.render(); }, i === this.tab ? C.cyan : C.line));
    button(this, 150, 665, 200, 48, 'Back', () => { void svc.store.save(); this.scene.start('Menu'); });
    this.render();
  }
  private stepper(y: number, label: string, get: () => string, dec: () => void, inc: () => void): void {
    this.ui.push(txt(this, 100, y, label, 24, C.text));
    const v = txt(this, 760, y, get(), 24, '#ffffff', true).setOrigin(0.5, 0); this.ui.push(v);
    const ch = (fn: () => void) => () => { fn(); persist(); applySettings(save().settings); v.setText(get()); };
    this.ui.push(button(this, 640, y + 15, 56, 44, '−', ch(dec)).box); this.ui.push(button(this, 880, y + 15, 56, 44, '+', ch(inc)).box);
  }
  private render(): void {
    this.ui.forEach((o) => o.destroy()); this.ui = []; const s = save().settings;
    const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, Math.round(v * 100) / 100));
    if (this.tab === 0) {
      this.stepper(190, 'Master volume', () => Math.round(s.master * 100) + '%', () => (s.master = clamp(s.master - 0.1)), () => (s.master = clamp(s.master + 0.1)));
      this.stepper(250, 'Music volume', () => Math.round(s.music * 100) + '%', () => (s.music = clamp(s.music - 0.1)), () => (s.music = clamp(s.music + 0.1)));
      this.stepper(310, 'Effects volume', () => Math.round(s.sfx * 100) + '%', () => (s.sfx = clamp(s.sfx - 0.1)), () => (s.sfx = clamp(s.sfx + 0.1)));
      const q = ['low', 'medium', 'high'] as const;
      this.stepper(370, 'Graphics quality', () => s.quality, () => (s.quality = q[Math.max(0, q.indexOf(s.quality) - 1)]), () => (s.quality = q[Math.min(2, q.indexOf(s.quality) + 1)]));
      this.stepper(430, 'Vibration', () => (s.vibration ? 'On' : 'Off'), () => (s.vibration = !s.vibration), () => (s.vibration = !s.vibration));
      this.stepper(490, 'Pause when window loses focus', () => (s.pauseOnBlur ? 'On' : 'Off'), () => (s.pauseOnBlur = !s.pauseOnBlur), () => (s.pauseOnBlur = !s.pauseOnBlur));
      this.stepper(550, 'Damage numbers', () => (s.showDamage ? 'On' : 'Off'), () => (s.showDamage = !s.showDamage), () => (s.showDamage = !s.showDamage));
      if (svc.isDesktop) {
        this.stepper(610, 'Fullscreen', () => (s.fullscreen ? 'On' : 'Off'), () => (s.fullscreen = !s.fullscreen), () => (s.fullscreen = !s.fullscreen));
        const sizes: [number, number][] = [[1280, 720], [1600, 900], [1920, 1080]];
        this.ui.push(txt(this, 1020, 480, 'Window size', 18, C.dim));
        sizes.forEach(([w, h], i) => this.ui.push(button(this, 1100, 530 + i * 52, 160, 44, w + '×' + h, () => window.nexusDesktop?.setSize(w, h)).box));
      }
    } else if (this.tab === 1) {
      this.ui.push(txt(this, 100, 170, 'Click an action, then press a key. Gamepad: A jump · X quick · Y heavy · B dash · LB block · RT special 1 · Start pause.', 17, C.dim).setWordWrapWidth(1080));
      ACTIONS.forEach((a, i) => {
        const x = 100 + (i % 2) * 570, y = 220 + Math.floor(i / 2) * 62;
        this.ui.push(txt(this, x, y + 8, a.label, 20, C.text));
        const b = button(this, x + 400, y + 22, 240, 44, svc.input.bindings[a.id].map((c) => c.replace('Key', '').replace('Arrow', '↔')).join(' / '), () => {
          b.setLabel('Press a key…'); svc.input.rebinding = (code) => { if (code !== 'Escape') { svc.input.bindings[a.id as Action] = [code]; save().bindings[a.id] = [code]; persist(); } this.render(); };
        });
        this.ui.push(b.box);
      });
      this.ui.push(button(this, 640, 640, 300, 46, 'Reset to defaults', () => { save().bindings = {}; persist(); applySettings(save().settings); this.render(); }, C.red).box);
    } else if (this.tab === 2) {
      this.stepper(200, 'Button size', () => Math.round(s.touchScale * 100) + '%', () => (s.touchScale = clamp(s.touchScale - 0.1, 0.6, 1.6)), () => (s.touchScale = clamp(s.touchScale + 0.1, 0.6, 1.6)));
      this.stepper(270, 'Control opacity', () => Math.round(s.touchOpacity * 100) + '%', () => (s.touchOpacity = clamp(s.touchOpacity - 0.1, 0.2, 1)), () => (s.touchOpacity = clamp(s.touchOpacity + 0.1, 0.2, 1)));
      this.stepper(340, 'Joystick sensitivity', () => Math.round(s.touchSensitivity * 100) + '%', () => (s.touchSensitivity = clamp(s.touchSensitivity - 0.1, 0.5, 2)), () => (s.touchSensitivity = clamp(s.touchSensitivity + 0.1, 0.5, 2)));
      this.ui.push(txt(this, 100, 430, 'Touch controls appear automatically on touch devices.\nSwipe the joystick upward to jump.', 20, C.dim));
    } else {
      this.ui.push(button(this, 300, 220, 400, 56, 'Export save (download file)', () => {
        const json = svc.store.exportJson(); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' })); a.download = 'nexus-stickforce-save.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); navigator.clipboard?.writeText(json).catch(() => {});
      }).box);
      this.ui.push(button(this, 300, 300, 400, 56, 'Import save (choose file)', () => {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json,.json';
        inp.onchange = async () => { const f = inp.files?.[0]; if (!f) return; const ok = await svc.store.importJson(await f.text()); applySettings(save().settings); msg.setText(ok ? 'Save imported.' : 'That file is not a valid save.'); };
        inp.click();
      }).box);
      const msg = txt(this, 100, 360, '', 20, '#ffc94d'); this.ui.push(msg);
      const rb = button(this, 300, 460, 400, 56, this.confirmReset ? 'Tap again to erase ALL progress' : 'Reset progress', async () => {
        if (!this.confirmReset) { this.confirmReset = true; this.render(); this.time.delayedCall(4000, () => { this.confirmReset = false; if (this.scene.isActive()) this.render(); }); return; }
        this.confirmReset = false; await svc.store.reset(); applySettings(save().settings); msg.setText('Progress reset.'); this.render();
      }, C.red); this.ui.push(rb.box);
      this.ui.push(txt(this, 100, 530, 'Saves are stored on this device only. The game never needs an account or internet connection.', 18, C.dim).setWordWrapWidth(1000));
    }
  }
}

export interface ResultData { mode: ModeId; stage: number; won: boolean; xp: number; coins: number; crystals: number; kills: number; combo: number; time: number; wave: number }
export class ResultsScene extends Phaser.Scene {
  constructor() { super('Results'); }
  create(d: ResultData): void {
    backdrop(this, d.won ? 0x08140f : 0x1a0810, d.won ? 0x103a2a : 0x3a1020); svc.touch?.show(false); audio.stopMusic(); audio.sfx(d.won ? 'victory' : 'defeat');
    const s = save(); const lv = addXp(s, d.xp); s.coins += d.coins; s.crystals += d.crystals;
    let unlockMsg = '';
    if (d.mode === 'campaign' && d.won) { s.stagesCompleted = Math.max(s.stagesCompleted, d.stage); const u = STAGES[d.stage - 1].reward.unlock; if (u && !s.unlocked.includes(u)) { s.unlocked.push(u); unlockMsg = 'Unlocked warrior: ' + WARRIOR_BY_ID[u].name + '!'; } }
    if (d.mode === 'survival') s.bestSurvival = Math.max(s.bestSurvival, d.wave);
    if (d.mode === 'bossrush') s.bossRushBest = Math.max(s.bossRushBest, d.wave);
    if (d.mode === 'tournament') s.tournamentBest = Math.max(s.tournamentBest, d.wave);
    persist();
    txt(this, 640, 90, d.won ? 'VICTORY' : d.mode === 'survival' ? 'RUN OVER' : 'DEFEAT', 86, d.won ? '#58e08a' : '#ff4d6a', true).setOrigin(0.5);
    panel(this, 390, 190, 500, 330, d.won ? C.green : C.red);
    const mm = Math.floor(d.time / 60), ss = Math.floor(d.time % 60);
    const rows: [string, string][] = [['XP earned', '+' + d.xp], ['Coins earned', '+' + d.coins], ['Crystals', '+' + d.crystals], ['Enemies defeated', String(d.kills)], ['Highest combo', String(d.combo)], ['Time', mm + ':' + String(ss).padStart(2, '0')]];
    if (d.mode === 'survival') rows.push(['Waves survived', String(d.wave)]);
    rows.forEach(([a, b], i) => { txt(this, 420, 210 + i * 42, a, 24, C.dim); txt(this, 860, 210 + i * 42, b, 26, '#ffffff', true).setOrigin(1, 0); });
    if (lv > 0) txt(this, 640, 545, 'LEVEL UP!  Now level ' + s.level + ' · ' + s.skillPoints + ' skill points', 24, '#ffc94d', true).setOrigin(0.5);
    if (unlockMsg) txt(this, 640, 580, unlockMsg, 24, '#4fd8ff', true).setOrigin(0.5);
    const next = d.mode === 'campaign' && d.won && d.stage < 5;
    const bs: [string, () => void, number][] = [];
    if (next) bs.push(['Next stage', () => this.scene.start('Game', { mode: d.mode, stage: d.stage + 1 }), C.green]);
    bs.push(['Retry', () => this.scene.start('Game', { mode: d.mode, stage: d.stage }), C.cyan], ['Upgrades', () => this.scene.start('Upgrades'), C.gold], ['Menu', () => this.scene.start('Menu'), C.line]);
    bs.forEach(([l, cb, c], i) => button(this, 640 + (i - (bs.length - 1) / 2) * 220, 650, 200, 54, l, cb, c));
    onBack(this, () => this.scene.start('Menu'));
  }
}

export class PauseScene extends Phaser.Scene {
  constructor() { super('Pause'); }
  create(d: { mode: ModeId; stage: number }): void {
    this.add.rectangle(640, 360, 1280, 720, 0x000000, 0.72);
    txt(this, 640, 150, 'PAUSED', 72, '#ffffff', true).setOrigin(0.5);
    const gs = () => this.scene.get('Game') as unknown as { resumeGame(): void };
    const resume = () => { this.scene.stop(); gs().resumeGame(); };
    button(this, 640, 290, 320, 60, 'Resume', resume, C.green);
    button(this, 640, 370, 320, 60, 'Restart', () => { this.scene.stop(); this.scene.stop('Game'); this.scene.start('Game', d); }, C.cyan);
    button(this, 640, 450, 320, 60, 'Settings', () => { void svc.store.save(); this.scene.stop(); this.scene.stop('Game'); this.scene.start('Settings'); }, C.line);
    button(this, 640, 530, 320, 60, 'Quit to menu', () => { this.scene.stop(); this.scene.stop('Game'); this.scene.start('Menu'); }, C.red);
    svc.input.onPause = resume; svc.onBack = resume; this.input.keyboard?.on('keydown-ESC', () => {});
    txt(this, 640, 640, 'Escape / Back resumes', 18, C.dim).setOrigin(0.5);
  }
}
