import Phaser from 'phaser';
import type { Fighter } from '../sim/fighter.ts';
import type { MoveDef } from '../sim/types.ts';

// Procedural skeletal rig. Angles are measured from "straight down", positive = toward the facing direction.
// Every pose value eases toward its target, so states blend instead of snapping.
type V = number;
interface Pose {
  lean: V; crouch: V; lie: V;
  aWu: V; aWl: V; aOu: V; aOl: V;      // weapon arm / off arm (upper, lower)
  lFu: V; lFl: V; lBu: V; lBl: V;      // front / back leg
}
const KEYS: (keyof Pose)[] = ['lean', 'crouch', 'lie', 'aWu', 'aWl', 'aOu', 'aOl', 'lFu', 'lFl', 'lBu', 'lBl'];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (t: number) => t * t * (3 - 2 * t);
const UA = 18, LA = 17, UL = 26, LL = 26, TORSO = 34;

function attackPose(m: MoveDef, t: number, p: Pose): void {
  const w = clamp01(t / m.startup), a = clamp01((t - m.startup) / Math.max(0.001, m.active));
  const r = clamp01((t - m.startup - m.active) / Math.max(0.001, m.recovery));
  const phase = t < m.startup ? 0 : t < m.startup + m.active ? 1 : 2;
  const kf = (wind: number, act: number, rec: number) => phase === 0 ? lerp(0.4, wind, ease(w)) : phase === 1 ? lerp(wind, act, ease(a)) : lerp(act, rec, ease(r));
  p.lFu = 0.55; p.lFl = 0.25; p.lBu = -0.5; p.lBl = -0.35; p.crouch = 3;
  switch (m.anim) {
    case 'slash':
      p.aWu = kf(-2.3, 1.5, 0.3); p.aWl = p.aWu + 0.5; p.lean = kf(-0.25, 0.4, 0.1); p.aOu = -0.4; p.aOl = 0.3; break;
    case 'slash2':
      p.aWu = kf(1.4, -1.6, 0.2); p.aWl = p.aWu + 0.4; p.lean = kf(0.3, -0.2, 0.05); p.aOu = 0.6; p.aOl = 1.0; break;
    case 'stab':
      p.aWu = kf(-0.9, 1.45, 0.5); p.aWl = kf(-1.7, 1.5, 0.9); p.lean = kf(-0.2, 0.5, 0.1); p.lFu = kf(0.3, 0.9, 0.5); p.lBu = kf(-0.2, -0.8, -0.5); break;
    case 'slam':
      p.aWu = kf(-3.0, 0.5, 0.2); p.aWl = p.aWu + 0.3; p.aOu = p.aWu; p.aOl = p.aWl; p.lean = kf(-0.4, 0.7, 0.2); p.crouch = kf(-2, 12, 5); break;
    case 'cast':
      p.aWu = kf(-0.8, 1.55, 1.2); p.aWl = p.aWu + 0.1; p.aOu = kf(-0.6, 1.5, 1.0); p.aOl = p.aOu; p.lean = kf(-0.2, 0.2, 0.05); break;
    case 'shoot':
      p.aOu = 1.55; p.aOl = 1.55; p.aWu = kf(1.2, 1.55, 1.0); p.aWl = kf(-0.4, 1.55, 1.0); p.lean = kf(-0.12, 0.1, 0.05); p.lFu = 0.7; p.lBu = -0.7; break;
    case 'flurry': {
      const s = Math.sin(t * 38);
      p.aWu = 0.9 + s * 1.6; p.aWl = p.aWu + 0.3; p.aOu = 0.9 - s * 1.6; p.aOl = p.aOu + 0.3; p.lean = 0.35; break; }
    case 'rush':
      p.lean = 0.65; p.aOu = 1.5; p.aOl = 1.5; p.aWu = -1.0; p.aWl = -0.5; p.lFu = Math.sin(t * 28) * 1.0; p.lBu = -p.lFu; p.lFl = p.lFu - 0.5; p.lBl = p.lBu - 0.5; break;
    case 'dive':
      p.lean = 0.5; p.aWu = kf(-2.0, 2.4, 1.6); p.aWl = p.aWu + 0.2; p.lFu = 0.9; p.lFl = 0.4; p.lBu = 0.2; p.lBl = -0.6; break;
    default:
      p.aWu = kf(-2.0, 1.4, 0.3); p.aWl = p.aWu + 0.4; break;
  }
  if (m.kind === 'blink' && phase === 0) p.lean = -0.3;
}

export interface TrailPt { x: number; y: number; x2: number; y2: number; age: number }

export class Rig {
  p: Pose = { lean: 0, crouch: 0, lie: 0, aWu: 0.3, aWl: 0.9, aOu: -0.2, aOl: 0.5, lFu: 0.25, lFl: 0.1, lBu: -0.25, lBl: -0.1 };
  phase = 0;
  faceVis = 1;
  flash = 0;
  private lastHp = -1;
  trail: TrailPt[] = [];
  private clock = Math.random() * 10;
  private lastX = 0;

  update(f: Fighter, dt: number): void {
    this.clock += dt;
    if (this.lastHp < 0) this.lastHp = f.hp;
    if (f.hp < this.lastHp) this.flash = 0.1;
    this.lastHp = f.hp; this.flash = Math.max(0, this.flash - dt);
    const run = Math.abs(f.x - this.lastX) / Math.max(dt, 0.001); this.lastX = f.x;
    this.phase += dt * (6 + Math.min(run, 400) / 28) * (f.state === 'run' ? 1 : 0);
    const T: Pose = { lean: 0, crouch: 0, lie: 0, aWu: 0.3, aWl: 0.9, aOu: -0.2, aOl: 0.5, lFu: 0.25, lFl: 0.1, lBu: -0.25, lBl: -0.1 };
    const br = Math.sin(this.clock * 2.4);
    let speed = 20;
    switch (f.state) {
      case 'idle': T.lean = 0.06 + br * 0.015; T.crouch = 2 + br * 0.8; T.aWu = 0.35 + br * 0.04; T.aOu = -0.25 - br * 0.04; break;
      case 'run': {
        const s = Math.sin(this.phase), c = Math.cos(this.phase); T.lean = 0.22; T.crouch = 1 + Math.abs(c) * 2;
        T.lFu = s * 0.95; T.lFl = T.lFu - 0.7 * (1 - c) * 0.5 - 0.15; T.lBu = -s * 0.95; T.lBl = T.lBu - 0.7 * (1 + c) * 0.5 - 0.15;
        T.aWu = -s * 0.8 + 0.3; T.aWl = T.aWu + 1.0; T.aOu = s * 0.8; T.aOl = T.aOu + 1.0; speed = 26; break; }
      case 'jump': T.lean = 0.1; T.lFu = 0.8; T.lFl = -0.3; T.lBu = -0.3; T.lBl = -0.9; T.aWu = -1.2; T.aWl = -0.8; T.aOu = -0.8; T.aOl = -0.5; T.crouch = -3; break;
      case 'fall': T.lean = 0.05; T.lFu = 0.5; T.lFl = 0.5; T.lBu = -0.5; T.lBl = -0.2; T.aWu = -1.8; T.aWl = -1.8; T.aOu = -1.5; T.aOl = -1.4; break;
      case 'dash': T.lean = 0.75; T.lFu = 1.1; T.lFl = 1.0; T.lBu = -1.0; T.lBl = -1.3; T.aWu = -0.9; T.aWl = -0.7; T.aOu = -0.7; T.aOl = -0.5; speed = 40; break;
      case 'block': T.lean = -0.05; T.crouch = 7; T.aOu = 1.35; T.aOl = 1.5; T.aWu = 0.9; T.aWl = 1.4; T.lFu = 0.5; T.lFl = 0.2; T.lBu = -0.6; T.lBl = -0.3; speed = 30; break;
      case 'hit': T.lean = -0.5; T.crouch = 2; T.aWu = -0.9 + Math.sin(this.clock * 30) * 0.15; T.aWl = -0.3; T.aOu = -1.0; T.aOl = -0.5; T.lFu = 0.4; T.lBu = -0.6; speed = 40; break;
      case 'down': T.lie = 1; T.aWu = 0.8; T.aWl = 1.0; T.aOu = -0.8; T.aOl = -0.6; speed = 24; break;
      case 'getup': T.lie = 1 - clamp01(f.t / 0.3); T.crouch = 6 * (1 - T.lie); T.aWu = 0.5; speed = 18; break;
      case 'dead': T.lie = 1; T.aWu = 1.0; T.aWl = 1.2; T.aOu = -0.9; T.aOl = -0.8; speed = 14; break;
      case 'attack': if (f.move) { attackPose(f.move, f.moveT, T); speed = 45; } break;
    }
    if (f.landT > 0 && f.state !== 'attack') T.crouch += 10 * (f.landT / 0.12);
    const k = 1 - Math.exp(-dt * speed);
    for (const key of KEYS) this.p[key] = lerp(this.p[key], T[key], k);
    this.faceVis = lerp(this.faceVis, f.facing, 1 - Math.exp(-dt * 22));
    for (const t of this.trail) t.age += dt;
    this.trail = this.trail.filter((t) => t.age < 0.16);
  }

  /** Draw the whole fighter. groundY = screen y of ground; returns nothing. */
  draw(g: Phaser.GameObjects.Graphics, f: Fighter, groundY: number, alpha = 1): void {
    const s = f.def.scale; const p = this.p; const face = this.faceVis;
    const col = this.flash > 0 ? 0xffffff : f.def.color; const acc = f.def.accent;
    const hipLocal = { x: 0, y: 52 - p.crouch };
    // rotation (lie) around the hip: rotate CCW so head goes backwards
    const th = p.lie * Math.PI / 2;
    const rot = (x: number, y: number) => {
      if (p.lie < 0.001) return [x, y] as const;
      const dx = x - hipLocal.x, dy = y - hipLocal.y;
      const hy = lerp(hipLocal.y, 12, p.lie);
      return [hipLocal.x + dx * Math.cos(th) - dy * Math.sin(th), hy + dx * Math.sin(th) + dy * Math.cos(th)] as const;
    };
    const P = (x: number, y: number) => { const [rx, ry] = rot(x, y); return [f.x + face * rx * s, groundY - f.y - ry * s] as const; };
    const ang = (x: number, y: number, a: number, L: number) => [x + Math.sin(a) * L, y - Math.cos(a) * L] as const;
    const hip = [hipLocal.x, hipLocal.y] as const;
    const sh = [hip[0] + Math.sin(p.lean) * TORSO, hip[1] + Math.cos(p.lean) * TORSO] as const;
    const head = [sh[0] + Math.sin(p.lean * 1.3) * 13, sh[1] + Math.cos(p.lean) * 13] as const;
    const lw = 4.2 * s; const glow = lw * 2.4;
    const seg = (a: readonly number[], b: readonly number[], c = col, w = lw) => {
      const [x1, y1] = P(a[0], a[1]); const [x2, y2] = P(b[0], b[1]);
      g.lineStyle(glow * (w / lw), c, 0.16 * alpha); g.lineBetween(x1, y1, x2, y2);
      g.lineStyle(w, c, alpha); g.lineBetween(x1, y1, x2, y2);
    };
    // limbs
    const fk = ang(hip[0], hip[1], p.lFu, UL), ff = ang(fk[0], fk[1], p.lFl, LL);
    const bk = ang(hip[0], hip[1], p.lBu, UL), bf = ang(bk[0], bk[1], p.lBl, LL);
    const ouE = ang(sh[0], sh[1], p.aOu, UA), ouH = ang(ouE[0], ouE[1], p.aOl, LA);
    const wuE = ang(sh[0], sh[1], p.aWu, UA), wuH = ang(wuE[0], wuE[1], p.aWl, LA);
    const dark = Phaser.Display.Color.ValueToColor(col).darken(35).color;
    // back limbs
    seg(hip, bk, dark); seg(bk, bf, dark); seg(sh, ouE, dark); seg(ouE, ouH, dark);
    this.offHandItem(g, f, P, ouH, p.aOl, acc, s, alpha);
    // torso
    seg(hip, sh, col, lw * 1.25);
    this.torsoDetail(g, f, P, hip, sh, acc, s, alpha);
    // front leg, head
    seg(hip, fk); seg(fk, ff);
    const [hx, hy] = P(head[0], head[1]);
    g.fillStyle(0x0b0d14, alpha); g.fillCircle(hx, hy, 10.5 * s);
    g.lineStyle(lw * 0.8, col, alpha); g.strokeCircle(hx, hy, 10 * s);
    this.headDetail(g, f, hx, hy, face, acc, s, alpha);
    // front arm + weapon
    seg(sh, wuE); seg(wuE, wuH);
    this.weapon(g, f, P, wuH, p.aWl, acc, s, alpha);
    // weapon trail
    if (f.isActive && f.move) {
      const [tx, ty] = this.tipOf(f, P, wuH, p.aWl, s);
      const [bx, by] = P(wuH[0], wuH[1]);
      this.trail.push({ x: bx, y: by, x2: tx, y2: ty, age: 0 });
    }
    if (this.trail.length > 1) {
      const style = f.move?.style ?? 'slash';
      const tc = style === 'fire' ? 0xff8a30 : style === 'ice' ? 0x9fe8ff : style === 'lightning' ? 0xfff27a : style === 'shadow' || style === 'void' ? 0xa78bff : 0xdfe9ff;
      for (let i = 1; i < this.trail.length; i++) {
        const a = this.trail[i - 1], b = this.trail[i]; const k = 1 - b.age / 0.16;
        g.fillStyle(tc, 0.5 * k * alpha); g.fillTriangle(a.x, a.y, a.x2, a.y2, b.x2, b.y2); g.fillTriangle(a.x, a.y, b.x2, b.y2, b.x, b.y);
      }
    }
  }

  private tipOf(f: Fighter, P: (x: number, y: number) => readonly [number, number], hand: readonly number[], lowerAngle: number, s: number): [number, number] {
    const L = this.weaponLen(f);
    const a = lowerAngle - 0.55; const t = [hand[0] + Math.sin(a) * L, hand[1] - Math.cos(a) * L] as const; const [x, y] = P(t[0], t[1]); return [x, y];
  }
  private weaponLen(f: Fighter): number {
    switch (f.def.weapon) { case 'club': return 54; case 'staff': return 60; case 'daggers': return 24; case 'bow': return 0; case 'swordshield': return 52; default: return 50; }
  }

  private weapon(g: Phaser.GameObjects.Graphics, f: Fighter, P: (x: number, y: number) => readonly [number, number], hand: readonly number[], la: number, acc: number, s: number, al: number): void {
    const [hx, hy] = P(hand[0], hand[1]); const L = this.weaponLen(f); const a = la - 0.55;
    const end = P(hand[0] + Math.sin(a) * L, hand[1] - Math.cos(a) * L);
    const line = (x1: number, y1: number, x2: number, y2: number, w: number, c: number, al2 = 1) => { g.lineStyle(w * 2.6, c, 0.18 * al * al2); g.lineBetween(x1, y1, x2, y2); g.lineStyle(w, c, al * al2); g.lineBetween(x1, y1, x2, y2); };
    switch (f.def.weapon) {
      case 'swordshield': case 'blade': case 'spear':
        line(hx, hy, end[0], end[1], 3.2 * s, 0xe8f0ff); line(hx, hy, hx + (end[0] - hx) * 0.14, hy + (end[1] - hy) * 0.14, 6 * s, acc); break;
      case 'club': line(hx, hy, end[0], end[1], 7 * s, 0x7a5a3a); g.fillStyle(0x4a3a2a, al); g.fillCircle(end[0], end[1], 8 * s); break;
      case 'staff': {
        const e2 = P(hand[0] + Math.sin(a) * L, hand[1] - Math.cos(a) * L); const b2 = P(hand[0] - Math.sin(a) * 22, hand[1] + Math.cos(a) * 22);
        line(b2[0], b2[1], e2[0], e2[1], 3 * s, 0x8a6a4a); g.fillStyle(acc, 0.35 * al); g.fillCircle(e2[0], e2[1], 13 * s); g.fillStyle(acc, al); g.fillCircle(e2[0], e2[1], 6 * s); break; }
      case 'daggers': { line(hx, hy, end[0], end[1], 3 * s, 0xd6c8ff); break; }
      case 'bow': break;
      default: line(hx, hy, end[0], end[1], 3 * s, 0xffffff);
    }
  }

  private offHandItem(g: Phaser.GameObjects.Graphics, f: Fighter, P: (x: number, y: number) => readonly [number, number], hand: readonly number[], la: number, acc: number, s: number, al: number): void {
    const [x, y] = P(hand[0], hand[1]);
    if (f.def.weapon === 'swordshield') {
      const fv = this.faceVis; g.fillStyle(0x2a3550, al); g.fillCircle(x + fv * 6 * s, y, 17 * s); g.lineStyle(3 * s, acc, al); g.strokeCircle(x + fv * 6 * s, y, 17 * s);
      g.fillStyle(acc, al); g.fillCircle(x + fv * 6 * s, y, 4 * s);
    } else if (f.def.weapon === 'bow') {
      const pts: [number, number][] = []; for (let i = -4; i <= 4; i++) { const t = i / 4; pts.push(P(hand[0] + (1 - t * t) * 10, hand[1] + t * 26) as unknown as [number, number]); }
      g.lineStyle(3.2 * s, 0x9a7a4a, al); g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (const q of pts) g.lineTo(q[0], q[1]); g.strokePath();
      g.lineStyle(1.2, 0xffffff, 0.8 * al); g.lineBetween(pts[0][0], pts[0][1], pts[8][0], pts[8][1]);
    } else if (f.def.weapon === 'daggers') {
      const a = la - 0.55; const e = P(hand[0] + Math.sin(a) * 24, hand[1] - Math.cos(a) * 24);
      g.lineStyle(3 * s, 0xd6c8ff, al); g.lineBetween(x, y, e[0], e[1]);
    }
  }
  private torsoDetail(g: Phaser.GameObjects.Graphics, f: Fighter, P: (x: number, y: number) => readonly [number, number], hip: readonly number[], sh: readonly number[], acc: number, s: number, al: number): void {
    const mid = P((hip[0] + sh[0]) / 2, (hip[1] + sh[1]) / 2); const top = P(sh[0], sh[1]);
    const w = f.def.weapon;
    if (w === 'swordshield') { g.fillStyle(acc, 0.9 * al); g.fillCircle(top[0], top[1], 7 * s); g.fillStyle(0x3a4560, al); g.fillRect(mid[0] - 6 * s, mid[1] - 8 * s, 12 * s, 16 * s); }
    else if (w === 'staff') { g.fillStyle(acc, 0.8 * al); g.fillTriangle(top[0] - 6 * s, top[1], top[0] + 6 * s, top[1], mid[0], mid[1] + 26 * s); }
    else if (w === 'daggers') { g.lineStyle(3 * s, acc, al); g.lineBetween(top[0], top[1], top[0] - this.faceVis * 22 * s, top[1] + 8 * s + Math.sin(this.phase * 2) * 4); }
    else if (w === 'bow') { g.fillStyle(0x6a4a2a, al); g.fillRect(top[0] - this.faceVis * 12 * s - 4 * s, top[1] - 8 * s, 8 * s, 24 * s); g.lineStyle(2, acc, al); g.lineBetween(mid[0] - 8 * s, mid[1], mid[0] + 8 * s, mid[1]); }
    else if (f.def.kind !== 'warrior') { g.fillStyle(acc, 0.7 * al); g.fillRect(mid[0] - 5 * s, mid[1] - 6 * s, 10 * s, 12 * s); }
  }
  private headDetail(g: Phaser.GameObjects.Graphics, f: Fighter, hx: number, hy: number, face: number, acc: number, s: number, al: number): void {
    const w = f.def.weapon;
    if (w === 'swordshield') { g.fillStyle(0xc9d4e6, al); g.fillRect(hx - 11 * s, hy - 12 * s, 22 * s, 9 * s); g.fillStyle(acc, al); g.fillTriangle(hx - 4 * s, hy - 12 * s, hx + 4 * s, hy - 12 * s, hx - face * 4 * s, hy - 26 * s); }
    else if (w === 'staff') { g.fillStyle(0x3a2a6a, al); g.fillTriangle(hx - 13 * s, hy - 6 * s, hx + 13 * s, hy - 6 * s, hx - face * 6 * s, hy - 34 * s); g.fillStyle(acc, al); g.fillRect(hx - 13 * s, hy - 8 * s, 26 * s, 3 * s); }
    else if (w === 'daggers') { g.fillStyle(0x1a1430, al); g.fillTriangle(hx - 12 * s, hy + 8 * s, hx + 12 * s, hy + 8 * s, hx - face * 16 * s, hy - 2 * s); g.fillStyle(acc, al); g.fillCircle(hx + face * 4 * s, hy - 1 * s, 2 * s); }
    else if (w === 'bow') { g.lineStyle(3 * s, acc, al); g.lineBetween(hx - 11 * s, hy - 3 * s, hx + 11 * s, hy - 3 * s); }
    else if (f.def.kind === 'boss') { g.fillStyle(acc, al); g.fillTriangle(hx - 10 * s, hy - 9 * s, hx - 5 * s, hy - 24 * s, hx, hy - 10 * s); g.fillTriangle(hx, hy - 10 * s, hx + 5 * s, hy - 24 * s, hx + 10 * s, hy - 9 * s); }
    else { g.fillStyle(acc, al); g.fillCircle(hx + face * 4 * s, hy - 1 * s, 2 * s); }
  }
}
