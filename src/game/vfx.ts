import Phaser from 'phaser';
import type { FxStyle, GameEvent } from '../sim/types.ts';

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: number; kind: 'dot' | 'line' | 'ring' | 'spark'; grav: number; add: boolean }

const COLORS: Record<FxStyle, number[]> = {
  slash: [0xffffff, 0xcfe3ff], fire: [0xff5a1f, 0xffa630, 0xffe27a], ice: [0xbff4ff, 0x7fd6ff, 0xffffff],
  lightning: [0xfff7a8, 0xffe14d, 0xffffff], shadow: [0x7a5aff, 0xb39bff, 0x2a1a5a], earth: [0xc9a46a, 0x8a6a3a, 0xe6d0a0],
  arrow: [0xdfffe9, 0x7de3c4], shield: [0x6fb8ff, 0xbfe0ff], arcane: [0xd9a6ff, 0xa66bff], void: [0xc7a6ff, 0x7a5ad9, 0xff6bd6],
};

/** Lightweight CPU particle layer drawn into one Graphics object. Cap scales with the quality setting. */
export class Vfx {
  g: Phaser.GameObjects.Graphics;
  gAdd: Phaser.GameObjects.Graphics;
  parts: Particle[] = [];
  cap = 600;
  flashes: { x: number; y: number; r: number; life: number; color: number }[] = [];
  constructor(scene: Phaser.Scene, depth: number) {
    this.g = scene.add.graphics().setDepth(depth);
    this.gAdd = scene.add.graphics().setDepth(depth + 1).setBlendMode(Phaser.BlendModes.ADD);
  }
  setQuality(q: 'low' | 'medium' | 'high'): void { this.cap = q === 'low' ? 120 : q === 'medium' ? 320 : 700; }
  private add(p: Particle): void { if (this.parts.length < this.cap) this.parts.push(p); }
  private pick(style: FxStyle): number { const c = COLORS[style] ?? COLORS.slash; return c[Math.floor(Math.random() * c.length)]; }

  burst(x: number, y: number, style: FxStyle, n: number, speed = 300, kind: Particle['kind'] = 'dot'): void {
    const q = this.cap / 700; n = Math.max(2, Math.round(n * Math.max(0.3, q)));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.9);
      this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.35 + Math.random() * 0.35, max: 0.7, size: 2 + Math.random() * 4, color: this.pick(style), kind, grav: style === 'fire' ? -200 : style === 'earth' ? 900 : 300, add: style !== 'earth' });
    }
  }
  ring(x: number, y: number, r: number, style: FxStyle): void { this.add({ x, y, vx: 0, vy: 0, life: 0.45, max: 0.45, size: r, color: this.pick(style), kind: 'ring', grav: 0, add: true }); }
  trail(x: number, y: number, style: FxStyle): void { this.add({ x, y, vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40, life: 0.3, max: 0.3, size: 3 + Math.random() * 3, color: this.pick(style), kind: 'dot', grav: 0, add: true }); }
  bolt(x: number, top: number, bottom: number, style: FxStyle): void {
    let cx = x, cy = top; const segs = 8;
    for (let i = 0; i < segs; i++) { const nx = x + (Math.random() - 0.5) * 50, ny = top + (bottom - top) * ((i + 1) / segs); this.add({ x: cx, y: cy, vx: nx - cx, vy: ny - cy, life: 0.18, max: 0.18, size: 3, color: this.pick(style), kind: 'line', grav: 0, add: true }); cx = nx; cy = ny; }
  }

  /** Convert a sim event to visual effects. groundY maps sim y (up) to screen y. */
  handle(e: GameEvent, groundY: number): void {
    const sx = e.x, sy = groundY - e.y; const st = e.style ?? 'slash';
    switch (e.type) {
      case 'hit': this.burst(sx, sy, st, e.big ? 18 : 9, e.big ? 420 : 260, 'spark'); this.burst(sx, sy, 'slash', 4, 200); break;
      case 'block': this.burst(sx, sy, 'shield', 8, 260, 'spark'); this.ring(sx, sy, 40, 'shield'); break;
      case 'parry': this.burst(sx, sy, 'lightning', 14, 380, 'spark'); this.ring(sx, sy, 60, 'lightning'); break;
      case 'impact': this.ring(sx, sy, e.radius ?? 100, st); this.burst(sx, sy, st, e.big ? 36 : 16, 420); if (st === 'lightning') this.bolt(sx, sy - 260, sy, st); if (e.big) this.flashes.push({ x: sx, y: sy, r: (e.radius ?? 100) * 1.1, life: 0.2, color: this.pick(st) }); break;
      case 'blink': this.burst(sx, sy - 50, st, 16, 220); break;
      case 'dash': this.burst(sx, sy - 10, 'slash', 6, 160); break;
      case 'jump': this.burst(sx, sy, 'earth', e.big ? 10 : 5, 140); break;
      case 'land': this.burst(sx, sy, 'earth', 5, 120); break;
      case 'down': this.burst(sx, sy, 'earth', 10, 200); break;
      case 'kill': this.burst(sx, sy, 'void', 22, 380); this.ring(sx, sy, 80, 'void'); break;
      case 'spawn': this.burst(sx, sy - 40, 'void', 14, 220); this.ring(sx, sy - 40, 60, 'void'); break;
      case 'pickup': this.burst(sx, sy, 'lightning', 12, 220); break;
      case 'projectile': this.burst(sx, sy, st, 4, 120); break;
      case 'ultimate': this.burst(sx, sy - 40, st, 30, 500); this.ring(sx, sy - 40, 160, st); break;
      case 'field': this.ring(sx, sy - 30, e.radius ?? 200, st); break;
      case 'phase': this.burst(sx, sy, 'fire', 40, 500); break;
      default: break;
    }
  }

  update(dt: number): void {
    const g = this.g, ga = this.gAdd; g.clear(); ga.clear();
    for (const f of this.flashes) { f.life -= dt; ga.fillStyle(f.color, Math.max(0, f.life / 0.2) * 0.35); ga.fillCircle(f.x, f.y, f.r); }
    this.flashes = this.flashes.filter((f) => f.life > 0);
    for (const p of this.parts) {
      p.life -= dt; p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.kind === 'line' && p.life > 0) continue;
    }
    for (const p of this.parts) {
      const a = Math.max(0, p.life / p.max); const gg = p.add ? ga : g;
      if (p.kind === 'ring') { const r = p.size * (1 - a * a * 0.9 + 0.1); gg.lineStyle(4 * a + 1, p.color, a * 0.9); gg.strokeCircle(p.x, p.y, r); }
      else if (p.kind === 'line') { gg.lineStyle(3, p.color, a); gg.lineBetween(p.x, p.y, p.x + p.vx, p.y + p.vy); }
      else if (p.kind === 'spark') { gg.lineStyle(2, p.color, a); gg.lineBetween(p.x, p.y, p.x - p.vx * 0.04, p.y - p.vy * 0.04); }
      else { gg.fillStyle(p.color, a * 0.9); gg.fillCircle(p.x, p.y, p.size * (0.4 + a * 0.6)); }
    }
    this.parts = this.parts.filter((p) => p.life > 0);
  }
}
