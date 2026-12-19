import type { Intent } from './types.ts';
import { emptyIntent } from './types.ts';
import type { Fighter } from './fighter.ts';
import type { World } from './world.ts';

/**
 * Enemy brain. Modes: idle, patrol, approach, attack, block, dodge, retreat, strafe.
 * Casting / staggered / recovering / defeated come from the shared fighter states.
 * The brain reads distance, the player's attack telegraphs, blocking and its own health.
 */
export function think(f: Fighter, w: World, dt: number): Intent {
  const I = emptyIntent();
  const a = f.ai; const p = f.def.ai;
  if (!a || !p) return I;
  const target = w.nearestFoe(f);
  a.t += dt; a.cd -= dt;
  if (!target) { a.mode = 'idle'; return I; }

  const dx = target.x - f.x; const dist = Math.abs(dx); const dir = dx >= 0 ? 1 : -1;
  const busy = f.state === 'attack' || f.state === 'hit' || f.state === 'down' || f.state === 'getup' || f.state === 'dash';
  if (busy) {
    if (f.state !== 'attack') a.mode = 'recover';
    return I;
  }
  if (a.mode === 'recover') { a.mode = 'approach'; a.t = 0; }

  // react to a telegraphed player attack
  const tm = target.move;
  if (target.state === 'attack' && tm && target.serial !== a.seen) {
    const reachZone = tm.kind === 'projectile' ? 900 : tm.reach * target.def.scale + tm.offsetX + 90;
    if (dist < reachZone && tm.kind !== 'rain') {
      a.seen = target.serial;
      const roll = w.rng();
      if (roll < p.block) { a.mode = 'block'; a.t = 0; a.hold = 0.35 + w.rng() * 0.35; }
      else if (roll < p.block + p.dodge) { a.mode = 'dodge'; a.t = 0; }
    }
  }

  const hpRatio = f.hp / f.maxHp;
  if (a.mode !== 'retreat' && hpRatio < p.retreatHp && w.rng() < 0.01) { a.mode = 'retreat'; a.t = 0; }
  const [rMin, rMax] = p.range;
  I.face = dir;

  switch (a.mode) {
    case 'block':
      I.block = true;
      if (a.t > a.hold) { a.mode = 'approach'; a.t = 0; a.cd = Math.min(a.cd, 0.2); }
      break;
    case 'dodge':
      I.dash = true; I.move = -dir; a.mode = 'strafe'; a.t = 0; a.hold = 0.35;
      break;
    case 'retreat':
      I.move = -dir; if (a.t > 1.4 || dist > rMax + 250) { a.mode = 'approach'; a.t = 0; }
      break;
    case 'strafe':
      I.move = a.strafe * 0.7; if (a.t > a.hold) { a.mode = 'approach'; a.t = 0; a.strafe = -a.strafe; }
      break;
    case 'idle': case 'patrol':
      if (dist < 900 || !p.patrol) { a.mode = 'approach'; a.t = 0; }
      else { I.move = Math.sin(w.time * 0.5 + f.id) * 0.3; I.face = 0; a.mode = 'patrol'; }
      break;
    default: { // approach / attack decision
      if (p.turtle && dist < rMax + 200 && a.cd > 0) { I.block = true; break; }
      if (p.ranged && dist < rMin) { I.move = -dir; if (dist < rMin * 0.55 && f.dashCd <= 0 && w.rng() < 0.03) I.dash = true; break; }
      if (dist > rMax) { I.move = dir * p.aggression; break; }
      if (dist < rMin && !p.ranged) { I.move = -dir * 0.3; }
      if (a.cd <= 0) {
        const r = w.rng();
        const s = f.def.s1;
        if (s && r < p.specialChance && !(f.cd[s.id] > 0)) I.s1 = true;
        else if (f.def.s2 && r < p.specialChance + 0.15 && !(f.cd[f.def.s2.id] > 0)) I.s2 = true;
        else if (r > 1 - p.heavyChance) I.heavy = true;
        else I.light = true;
        const scale = f.def.kind === 'boss' ? (f.phase === 3 ? 0.6 : f.phase === 2 ? 0.8 : 1) : 1;
        a.cd = (p.cdMin + w.rng() * (p.cdMax - p.cdMin)) * scale;
        a.mode = 'approach';
        // sometimes weave afterwards
        if (w.rng() < 0.3) { a.mode = 'strafe'; a.hold = 0.3 + w.rng() * 0.4; a.t = 0; }
      } else if (!p.ranged && w.rng() < 0.02) { a.mode = 'strafe'; a.hold = 0.3; a.t = 0; }
    }
  }
  return I;
}
