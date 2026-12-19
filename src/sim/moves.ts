import type { MoveDef } from './types.ts';

const base: MoveDef = {
  id: 'x', label: 'x', kind: 'melee', anim: 'slash', style: 'slash', sfx: 'sword',
  startup: 0.12, active: 0.08, recovery: 0.2, damage: 8, reach: 80, height: 90,
  offsetX: 10, yOff: 5, knock: 180, launch: 0, stun: 1, cost: 0, cooldown: 0,
  hits: 1, speed: 0, pierce: false, air: false, count: 0, radius: 0, duration: 0,
  slow: 0, freeze: 0, ultimate: false,
};

export const mv = (o: Partial<MoveDef> & { id: string }): MoveDef =>
  ({ ...base, label: o.id, ...o });
