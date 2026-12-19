// Pure simulation types. No Phaser / DOM imports here so the same logic runs
// in the browser, Electron, Capacitor and the Node test-runner.

export interface Intent {
  move: number; // -1..1, analogue
  face: number; // -1, 0, 1 optional facing hint (AI / aim)
  jump: boolean;
  light: boolean;
  heavy: boolean;
  block: boolean;
  dash: boolean;
  s1: boolean;
  s2: boolean;
  ult: boolean;
}

export const emptyIntent = (): Intent => ({
  move: 0, face: 0, jump: false, light: false, heavy: false,
  block: false, dash: false, s1: false, s2: false, ult: false,
});

export type FState =
  | 'idle' | 'run' | 'jump' | 'fall' | 'dash' | 'attack' | 'block'
  | 'hit' | 'down' | 'getup' | 'dead';

export type MoveKind = 'melee' | 'projectile' | 'rush' | 'area' | 'blink' | 'field' | 'rain';
export type AnimKey = 'slash' | 'slash2' | 'stab' | 'slam' | 'cast' | 'shoot' | 'kick' | 'flurry' | 'rush' | 'dive';
export type FxStyle =
  | 'slash' | 'fire' | 'ice' | 'lightning' | 'shadow' | 'earth' | 'arrow' | 'shield' | 'arcane' | 'void';

export interface MoveDef {
  id: string;
  label: string;
  kind: MoveKind;
  anim: AnimKey;
  style: FxStyle;
  sfx: string;
  startup: number;   // wind-up seconds
  active: number;    // active seconds
  recovery: number;  // recovery seconds
  damage: number;
  reach: number;     // forward extent (melee) or radius (area)
  height: number;
  offsetX: number;
  yOff: number;
  knock: number;
  launch: number;    // upward velocity applied to target
  stun: number;      // 1 light, 2 heavy, 3 special, 4 ultimate (vs target poise)
  cost: number;      // energy
  cooldown: number;
  hits: number;      // multi-hit count during the active window
  speed: number;     // projectile / rush speed
  pierce: boolean;
  air: boolean;
  count: number;     // rain strikes
  radius: number;    // rain strike radius / field radius
  duration: number;  // field duration
  slow: number;      // seconds of slow applied
  freeze: number;    // seconds of stun applied
  ultimate: boolean;
}

export type WeaponKind = 'swordshield' | 'staff' | 'daggers' | 'bow' | 'club' | 'blade' | 'spear' | 'orb';

export interface AIProfile {
  range: [number, number];
  aggression: number;   // 0..1 how eagerly it closes distance
  block: number;        // chance to block a telegraphed attack
  dodge: number;        // chance to dash away from a telegraphed attack
  cdMin: number;
  cdMax: number;
  heavyChance: number;
  specialChance: number;
  retreatHp: number;    // retreat below this hp ratio
  ranged: boolean;
  turtle: boolean;      // shield-type: holds block when player is near
  patrol: boolean;
}

export interface Def {
  id: string;
  name: string;
  title: string;
  kind: 'warrior' | 'enemy' | 'boss';
  color: number;
  accent: number;
  weapon: WeaponKind;
  hp: number;
  armor: number;
  speed: number;
  energy: number;
  energyRegen: number;
  dmg: number;
  crit: number;
  atkSpeed: number;
  jumpV: number;
  doubleJump: boolean;
  poise: number;
  scale: number;
  light: MoveDef[];
  heavy: MoveDef;
  air: MoveDef;
  s1?: MoveDef;
  s2?: MoveDef;
  ult?: MoveDef;
  ai?: AIProfile;
  xp: number;
  coins: number;
  blurb: string;
  fightingStyle: string;
}

export interface Rect { l: number; r: number; b: number; t: number }
export const overlap = (a: Rect, b: Rect): boolean => a.l < b.r && a.r > b.l && a.b < b.t && a.t > b.b;

export interface GameEvent {
  type:
    | 'swing' | 'hit' | 'block' | 'parry' | 'dodge' | 'kill' | 'jump' | 'land' | 'dash'
    | 'impact' | 'blink' | 'field' | 'deny' | 'pickup' | 'summon' | 'phase' | 'ultimate'
    | 'down' | 'spawn' | 'projectile';
  x: number; y: number;
  style?: FxStyle;
  sfx?: string;
  dmg?: number;
  crit?: boolean;
  team?: number;
  id?: number;
  text?: string;
  radius?: number;
  big?: boolean;
}
