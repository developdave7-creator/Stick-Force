import Phaser from 'phaser';
import { svc } from './services.ts';

export const FONT = '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
export const C = { bg: 0x0a0b14, panel: 0x141728, panel2: 0x1c2038, line: 0x3a4170, gold: 0xffc94d, cyan: 0x4fd8ff, red: 0xff4d6a, green: 0x58e08a, violet: 0xa57bff, text: '#e8ecff', dim: '#8b93c4' };

export function txt(s: Phaser.Scene, x: number, y: number, t: string, size = 24, color = C.text, bold = false): Phaser.GameObjects.Text {
  return s.add.text(x, y, t, { fontFamily: FONT, fontSize: size + 'px', color, fontStyle: bold ? 'bold' : 'normal' });
}

export interface Btn { box: Phaser.GameObjects.Container; label: Phaser.GameObjects.Text; setLabel(t: string): void; setEnabled(v: boolean): void }

export function button(s: Phaser.Scene, x: number, y: number, w: number, h: number, label: string, cb: () => void, color: number = C.line): Btn {
  const c = s.add.container(x, y);
  const g = s.add.graphics();
  const draw = (hover: boolean, en: boolean) => { g.clear(); g.fillStyle(en ? (hover ? color : C.panel2) : 0x151726, 1); g.fillRoundedRect(-w / 2, -h / 2, w, h, 10); g.lineStyle(2, en ? color : 0x2a2e48, 1); g.strokeRoundedRect(-w / 2, -h / 2, w, h, 10); };
  let enabled = true; draw(false, true);
  const t = s.add.text(0, 0, label, { fontFamily: FONT, fontSize: Math.min(26, h * 0.42) + 'px', color: C.text, fontStyle: 'bold', align: 'center', wordWrap: { width: w - 16 } }).setOrigin(0.5);
  const z = s.add.zone(0, 0, w, h).setInteractive({ useHandCursor: true });
  z.on('pointerover', () => draw(true, enabled)); z.on('pointerout', () => draw(false, enabled));
  z.on('pointerup', () => { if (!enabled) { svc.audio.sfx('deny'); return; } svc.audio.unlock(); svc.audio.sfx('ui'); cb(); });
  z.on('pointerdown', () => svc.audio.unlock());
  c.add([g, t, z]);
  return { box: c, label: t, setLabel: (l) => t.setText(l), setEnabled: (v) => { enabled = v; draw(false, v); t.setAlpha(v ? 1 : 0.4); } };
}

export function panel(s: Phaser.Scene, x: number, y: number, w: number, h: number, accent: number = C.line): Phaser.GameObjects.Graphics {
  const g = s.add.graphics(); g.fillStyle(C.panel, 0.94); g.fillRoundedRect(x, y, w, h, 14); g.lineStyle(2, accent, 0.9); g.strokeRoundedRect(x, y, w, h, 14); return g;
}

export function backdrop(s: Phaser.Scene, a = 0x0a0b14, b = 0x1a1440): void {
  const g = s.add.graphics().setDepth(-10);
  for (let i = 0; i < 24; i++) { const c = Phaser.Display.Color.Interpolate.ColorWithColor(Phaser.Display.Color.ValueToColor(a), Phaser.Display.Color.ValueToColor(b), 24, i); g.fillStyle(Phaser.Display.Color.GetColor(c.r, c.g, c.b), 1); g.fillRect(0, i * 30, 1280, 31); }
  g.lineStyle(1, 0x4a3a9a, 0.12); for (let i = -8; i < 24; i++) g.lineBetween(i * 70, 720, i * 70 + 360, 0);
}

export function title(s: Phaser.Scene, t: string, sub?: string): void {
  txt(s, 48, 28, t, 44, '#ffffff', true); if (sub) txt(s, 50, 82, sub, 20, C.dim);
  const g = s.add.graphics(); g.fillStyle(C.cyan, 1); g.fillRect(48, 20, 90, 4);
}

export function bar(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, frac: number, color: number, back = 0x0d0f1a, border = 0x000000): void {
  g.fillStyle(back, 0.9); g.fillRoundedRect(x, y, w, h, h / 2);
  const fw = Math.max(0, Math.min(1, frac)) * w; if (fw > 1) { g.fillStyle(color, 1); g.fillRoundedRect(x, y, fw, h, h / 2); g.fillStyle(0xffffff, 0.18); g.fillRect(x + 2, y + 1, Math.max(0, fw - 4), h / 3); }
  g.lineStyle(1.5, border, 0.9); g.strokeRoundedRect(x, y, w, h, h / 2);
}

/** Escape / Android back → handler for the current menu scene. */
export function onBack(s: Phaser.Scene, fn: () => void): void {
  svc.onBack = fn; s.events.once('shutdown', () => { if (svc.onBack === fn) svc.onBack = null; });
  s.input.keyboard?.on('keydown-ESC', fn);
}
