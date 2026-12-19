import Phaser from 'phaser';

export interface ArenaTheme { id: string; name: string; sky: [number, number]; far: number; mid: number; ground: number; accent: number; fog: number; particles: 'embers' | 'snow' | 'spores' | 'dust' | 'stars' }
export const ARENAS: Record<string, ArenaTheme> = {
  battlefield: { id: 'battlefield', name: 'Ancient Battlefield', sky: [0x1b1030, 0x7a3a4a], far: 0x2a1c3a, mid: 0x1f1830, ground: 0x2c2430, accent: 0xff8a5a, fog: 0xc08090, particles: 'dust' },
  forest: { id: 'forest', name: 'Dark Forest', sky: [0x04120f, 0x14384a], far: 0x0b2a24, mid: 0x07201c, ground: 0x10241c, accent: 0x6affb0, fog: 0x3a8a7a, particles: 'spores' },
  volcano: { id: 'volcano', name: 'Volcanic Arena', sky: [0x2a0a05, 0xc4421a], far: 0x3a1208, mid: 0x2a0d06, ground: 0x2e1610, accent: 0xff7a2a, fog: 0xff9a4a, particles: 'embers' },
  frozen: { id: 'frozen', name: 'Frozen Fortress', sky: [0x0a1a30, 0x5a8ab5], far: 0x1c3550, mid: 0x142840, ground: 0x2a4560, accent: 0x9fe8ff, fog: 0xbfe6ff, particles: 'snow' },
  celestial: { id: 'celestial', name: 'Celestial Temple', sky: [0x0b0830, 0x6a3a9a], far: 0x261a5a, mid: 0x1a1445, ground: 0x2a2060, accent: 0xffe27a, fog: 0xc9a6ff, particles: 'stars' },
};

export const GROUND_Y = 600;
export const WORLD_W = 1600;

/** Builds a layered parallax backdrop (static shapes, so it costs one draw per layer). */
export class Arena {
  scene: Phaser.Scene; theme: ArenaTheme;
  layers: { g: Phaser.GameObjects.Graphics; f: number }[] = [];
  amb: Phaser.GameObjects.Graphics;
  parts: { x: number; y: number; vx: number; vy: number; s: number; p: number }[] = [];
  light: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, id: string, quality: 'low' | 'medium' | 'high') {
    this.scene = scene; this.theme = ARENAS[id] ?? ARENAS.battlefield; const t = this.theme;
    const sky = scene.add.graphics().setDepth(-100).setScrollFactor(0);
    const bands = 24; for (let i = 0; i < bands; i++) { const c = Phaser.Display.Color.Interpolate.ColorWithColor(Phaser.Display.Color.ValueToColor(t.sky[0]), Phaser.Display.Color.ValueToColor(t.sky[1]), bands, i); sky.fillStyle(Phaser.Display.Color.GetColor(c.r, c.g, c.b), 1); sky.fillRect(0, i * (720 / bands), 1280, 720 / bands + 1); }
    // layers: far (0.25), mid (0.55), near silhouettes (0.85)
    this.layers.push({ g: this.makeLayer(-90, 0.25, t.far, 0.9, 150, 340, id), f: 0.25 });
    this.layers.push({ g: this.makeLayer(-80, 0.55, t.mid, 1, 90, 230, id), f: 0.55 });
    const ground = scene.add.graphics().setDepth(-50);
    ground.fillStyle(t.ground, 1); ground.fillRect(-200, GROUND_Y, WORLD_W + 400, 400);
    ground.lineStyle(3, t.accent, 0.8); ground.lineBetween(-200, GROUND_Y, WORLD_W + 200, GROUND_Y);
    ground.lineStyle(1, t.accent, 0.18); for (let x = -200; x < WORLD_W + 200; x += 80) ground.lineBetween(x, GROUND_Y + 2, x - 60, GROUND_Y + 120);
    for (let i = 0; i < 18; i++) { ground.fillStyle(t.accent, 0.1); ground.fillCircle(Math.random() * WORLD_W, GROUND_Y + 20 + Math.random() * 80, 2 + Math.random() * 4); }
    // arena boundary pillars
    for (const x of [0, WORLD_W]) { ground.fillStyle(t.mid, 1); ground.fillRect(x - 14, GROUND_Y - 220, 28, 220); ground.lineStyle(2, t.accent, 0.7); ground.strokeRect(x - 14, GROUND_Y - 220, 28, 220); ground.fillStyle(t.accent, 0.9); ground.fillCircle(x, GROUND_Y - 230, 9); }
    this.amb = scene.add.graphics().setDepth(40);
    this.light = scene.add.graphics().setDepth(-49).setBlendMode(Phaser.BlendModes.ADD);
    const n = quality === 'low' ? 15 : quality === 'medium' ? 40 : 80;
    for (let i = 0; i < n; i++) this.parts.push({ x: Math.random() * WORLD_W, y: Math.random() * 720, vx: (Math.random() - 0.5) * 20, vy: 10 + Math.random() * 40, s: 1 + Math.random() * 2.5, p: Math.random() * 6 });
    // glow pool beneath the arena
    this.light.fillStyle(t.accent, 0.08); this.light.fillEllipse(WORLD_W / 2, GROUND_Y + 4, WORLD_W, 60);
  }

  private makeLayer(depth: number, scroll: number, color: number, alpha: number, minH: number, maxH: number, id: string): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics().setDepth(depth).setScrollFactor(scroll, 1);
    g.fillStyle(color, alpha);
    const w = 1280 + (WORLD_W - 1280) * scroll + 400; let x = -100;
    while (x < w) {
      const bw = 70 + Math.random() * 130, bh = minH + Math.random() * (maxH - minH);
      if (id === 'forest') { g.fillTriangle(x, GROUND_Y, x + bw, GROUND_Y, x + bw / 2, GROUND_Y - bh); g.fillTriangle(x + 10, GROUND_Y - bh * 0.4, x + bw - 10, GROUND_Y - bh * 0.4, x + bw / 2, GROUND_Y - bh * 1.15); }
      else if (id === 'volcano') { g.fillTriangle(x, GROUND_Y, x + bw * 1.6, GROUND_Y, x + bw * 0.8, GROUND_Y - bh); }
      else if (id === 'frozen') { g.fillRect(x, GROUND_Y - bh, bw * 0.7, bh); g.fillRect(x - 6, GROUND_Y - bh - 14, bw * 0.7 + 12, 14); for (let k = 0; k < 3; k++) g.fillRect(x + k * bw * 0.28, GROUND_Y - bh - 28, bw * 0.14, 14); }
      else if (id === 'celestial') { g.fillRect(x, GROUND_Y - bh, 16, bh); g.fillRect(x + bw * 0.5, GROUND_Y - bh, 16, bh); g.fillTriangle(x - 8, GROUND_Y - bh, x + bw * 0.5 + 24, GROUND_Y - bh, x + bw * 0.25 + 8, GROUND_Y - bh - 40); }
      else { g.fillRect(x, GROUND_Y - bh, bw * 0.5, bh); g.fillTriangle(x, GROUND_Y - bh, x + bw * 0.5, GROUND_Y - bh, x + bw * 0.25, GROUND_Y - bh - 30); }
      x += bw * (id === 'volcano' ? 1.3 : 0.9);
    }
    return g;
  }

  update(dt: number, camX: number): void {
    const t = this.theme; const g = this.amb; g.clear();
    for (const p of this.parts) {
      p.p += dt; p.x += (p.vx + Math.sin(p.p) * 10) * dt;
      p.y += (t.particles === 'embers' || t.particles === 'stars' ? -p.vy * (t.particles === 'stars' ? 0.2 : 1.2) : p.vy) * dt;
      if (p.y > 720) p.y = -10; if (p.y < -10) p.y = 720; if (p.x > WORLD_W + 40) p.x = -40; if (p.x < -40) p.x = WORLD_W + 40;
      const c = t.particles === 'embers' ? 0xff8a2a : t.particles === 'snow' ? 0xffffff : t.particles === 'spores' ? 0x9affc8 : t.particles === 'stars' ? 0xffe9a0 : 0xd8b0a0;
      g.fillStyle(c, t.particles === 'stars' ? 0.4 + Math.sin(p.p * 3) * 0.3 : 0.55); g.fillCircle(p.x, p.y, p.s);
    }
    void camX;
  }
}
