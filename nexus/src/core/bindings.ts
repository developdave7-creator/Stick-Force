import type { Intent } from '../sim/types.ts';
import { emptyIntent } from '../sim/types.ts';

export type Action = 'left' | 'right' | 'jump' | 'dash' | 'light' | 'heavy' | 'block' | 's1' | 's2' | 'ult' | 'interact' | 'pause';
export const ACTIONS: { id: Action; label: string }[] = [
  { id: 'left', label: 'Move left' }, { id: 'right', label: 'Move right' }, { id: 'jump', label: 'Jump' },
  { id: 'dash', label: 'Dash / dodge' }, { id: 'light', label: 'Quick attack' }, { id: 'heavy', label: 'Heavy attack' },
  { id: 'block', label: 'Block / parry' }, { id: 's1', label: 'Special 1' }, { id: 's2', label: 'Special 2' },
  { id: 'ult', label: 'Ultimate' }, { id: 'interact', label: 'Interact / collect' }, { id: 'pause', label: 'Pause' },
];
export type Bindings = Record<Action, string[]>;
export const DEFAULT_BINDINGS: Bindings = {
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], jump: ['KeyW', 'Space', 'ArrowUp'],
  dash: ['ShiftLeft', 'ShiftRight'], light: ['KeyJ'], heavy: ['KeyK'], block: ['KeyL'],
  s1: ['KeyQ'], s2: ['KeyE'], ult: ['KeyR'], interact: ['KeyF'], pause: ['Escape'],
};
export const mergeBindings = (saved: Record<string, string[]>): Bindings => {
  const b: Bindings = JSON.parse(JSON.stringify(DEFAULT_BINDINGS));
  for (const a of Object.keys(b) as Action[]) if (saved[a]?.length) b[a] = saved[a];
  return b;
};

export const isDown = (down: ReadonlySet<string>, b: Bindings, a: Action): boolean => b[a].some((c) => down.has(c));

export function intentFromKeys(down: ReadonlySet<string>, b: Bindings): Intent {
  const i = emptyIntent();
  i.move = (isDown(down, b, 'right') ? 1 : 0) - (isDown(down, b, 'left') ? 1 : 0);
  i.jump = isDown(down, b, 'jump'); i.dash = isDown(down, b, 'dash');
  i.light = isDown(down, b, 'light'); i.heavy = isDown(down, b, 'heavy'); i.block = isDown(down, b, 'block');
  i.s1 = isDown(down, b, 's1'); i.s2 = isDown(down, b, 's2'); i.ult = isDown(down, b, 'ult');
  return i;
}

/** Merge several intents (keyboard + pad + touch): analogue move takes the largest magnitude. */
export function mergeIntents(...list: Intent[]): Intent {
  const o = emptyIntent();
  for (const i of list) {
    if (Math.abs(i.move) > Math.abs(o.move)) o.move = i.move;
    o.jump ||= i.jump; o.dash ||= i.dash; o.light ||= i.light; o.heavy ||= i.heavy;
    o.block ||= i.block; o.s1 ||= i.s1; o.s2 ||= i.s2; o.ult ||= i.ult;
  }
  return o;
}

/** Joystick maths: returns -1..1 horizontal with dead-zone and sensitivity. */
export function joystickAxis(dx: number, radius: number, deadzone = 0.15, sensitivity = 1): number {
  const v = Math.max(-1, Math.min(1, dx / radius));
  if (Math.abs(v) < deadzone) return 0;
  const s = (Math.abs(v) - deadzone) / (1 - deadzone);
  return Math.sign(v) * Math.min(1, s * sensitivity);
}
