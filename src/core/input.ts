import type { Intent } from '../sim/types.ts';
import { emptyIntent } from '../sim/types.ts';
import type { Action, Bindings } from './bindings.ts';
import { DEFAULT_BINDINGS, intentFromKeys, joystickAxis, mergeIntents } from './bindings.ts';

/** Keyboard + gamepad + touch → a single Intent each frame. */
export class InputManager {
  bindings: Bindings = JSON.parse(JSON.stringify(DEFAULT_BINDINGS));
  down = new Set<string>();
  private latch = new Set<string>(); // keys pressed since the last simulation step (so very short taps are never lost)
  touch = emptyIntent();
  onPause: (() => void) | null = null;
  onBlur: (() => void) | null = null;
  rebinding: ((code: string) => void) | null = null;
  private edge = new Set<Action>();
  private pad = emptyIntent();
  private padPrev: Record<string, boolean> = {};

  constructor() {
    window.addEventListener('keydown', (e) => {
      if (this.rebinding) { e.preventDefault(); const cb = this.rebinding; this.rebinding = null; cb(e.code); return; }
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.down.add(e.code); this.latch.add(e.code);
      if (this.bindings.pause.includes(e.code)) this.onPause?.();
    });
    window.addEventListener('keyup', (e) => { this.down.delete(e.code); });
    // prevent stuck keys / buttons when focus is lost
    const clear = () => { this.down.clear(); this.latch.clear(); this.touch = emptyIntent(); this.onBlur?.(); };
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', () => { if (document.hidden) clear(); });
  }

  isActionDown(a: Action): boolean { return this.bindings[a].some((c) => this.down.has(c)); }

  pollGamepad(): void {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = Array.from(pads).find((p) => p && p.connected);
    const i = emptyIntent();
    if (gp) {
      const b = (n: number) => !!gp.buttons[n]?.pressed;
      const ax = gp.axes[0] ?? 0;
      i.move = Math.abs(ax) > 0.2 ? ax : (b(15) ? 1 : 0) - (b(14) ? 1 : 0);
      i.jump = b(0) || b(12); i.light = b(2); i.heavy = b(3); i.dash = b(1) || b(5);
      i.block = b(4) || (gp.buttons[6]?.value ?? 0) > 0.4; i.s1 = b(7) || (gp.buttons[7]?.value ?? 0) > 0.4; i.s2 = b(13) ? true : false; i.ult = b(8) || b(10);
      const start = b(9) || b(16);
      if (start && !this.padPrev.start) this.onPause?.();
      this.padPrev.start = start;
    }
    this.pad = i;
  }

  getIntent(): Intent {
    this.pollGamepad();
    const keys = this.latch.size ? new Set<string>([...this.down, ...this.latch]) : this.down;
    return mergeIntents(intentFromKeys(keys, this.bindings), this.pad, this.touch);
  }
  clearLatch(): void { this.latch.clear(); }
}

export interface TouchSettings { scale: number; opacity: number; sensitivity: number }

/**
 * DOM touch overlay using Pointer Events with per-pointer tracking, so the joystick and every
 * button work simultaneously (true multitouch). pointercancel / lostpointercapture / blur release inputs.
 */
export class TouchControls {
  root: HTMLDivElement;
  private stick: HTMLDivElement; private knob: HTMLDivElement;
  private stickPointer = -1; private stickOrigin = { x: 0, y: 0 };
  private btnPointers = new Map<number, string>();
  private held = new Set<string>();
  private buttons = new Map<string, HTMLDivElement>();
  settings: TouchSettings = { scale: 1, opacity: 0.75, sensitivity: 1 };
  intent = emptyIntent();
  vibrate = true;
  onIntent: (i: Intent) => void = () => {};

  static isTouchDevice(): boolean { return 'ontouchstart' in window || navigator.maxTouchPoints > 0; }

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div'); this.root.id = 'touch-root'; parent.appendChild(this.root);
    this.root.innerHTML = `<div id="stick"><div id="knob"></div></div>`;
    this.stick = this.root.querySelector('#stick') as HTMLDivElement; this.knob = this.root.querySelector('#knob') as HTMLDivElement;
    const defs: { id: string; label: string; cls: string }[] = [
      { id: 'light', label: '⚔', cls: 'b-light' }, { id: 'heavy', label: '🔨', cls: 'b-heavy' }, { id: 'jump', label: '⤒', cls: 'b-jump' },
      { id: 'block', label: '🛡', cls: 'b-block' }, { id: 'dash', label: '»', cls: 'b-dash' },
      { id: 's1', label: '✦', cls: 'b-s1' }, { id: 's2', label: '❖', cls: 'b-s2' }, { id: 'ult', label: '★', cls: 'b-ult' },
    ];
    for (const d of defs) {
      const el = document.createElement('div'); el.className = 'tbtn ' + d.cls; el.dataset.act = d.id;
      el.innerHTML = `<span>${d.label}</span><i class="cd"></i>`; this.root.appendChild(el); this.buttons.set(d.id, el);
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); this.btnPointers.set(e.pointerId, d.id); this.press(d.id, true); if (this.vibrate) navigator.vibrate?.(8); });
      const up = (e: PointerEvent) => { if (this.btnPointers.get(e.pointerId) === d.id) { this.btnPointers.delete(e.pointerId); this.press(d.id, false); } };
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
    }
    this.stick.addEventListener('pointerdown', (e) => {
      if (this.stickPointer !== -1) return; e.preventDefault(); this.stick.setPointerCapture(e.pointerId); this.stickPointer = e.pointerId;
      const r = this.stick.getBoundingClientRect(); this.stickOrigin = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; this.moveStick(e);
    });
    this.stick.addEventListener('pointermove', (e) => { if (e.pointerId === this.stickPointer) this.moveStick(e); });
    const end = (e: PointerEvent) => { if (e.pointerId === this.stickPointer) this.releaseStick(); };
    this.stick.addEventListener('pointerup', end); this.stick.addEventListener('pointercancel', end); this.stick.addEventListener('lostpointercapture', end);
    window.addEventListener('blur', () => this.releaseAll());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.releaseAll(); });
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    this.apply(); this.show(false);
  }

  private press(id: string, on: boolean): void {
    if (on) this.held.add(id); else this.held.delete(id);
    const el = this.buttons.get(id); el?.classList.toggle('down', on); this.rebuild();
  }
  private moveStick(e: PointerEvent): void {
    const radius = this.stick.getBoundingClientRect().width / 2;
    const dx = e.clientX - this.stickOrigin.x; const dy = e.clientY - this.stickOrigin.y;
    const len = Math.hypot(dx, dy) || 1; const k = Math.min(1, radius / len);
    this.knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    this.intent.move = joystickAxis(dx, radius * 0.8, 0.15, this.settings.sensitivity);
    // swipe up on the stick = jump
    this.held.delete('stickjump'); if (dy < -radius * 0.9) this.held.add('stickjump');
    this.rebuild();
  }
  private releaseStick(): void { this.stickPointer = -1; this.knob.style.transform = 'translate(0,0)'; this.intent.move = 0; this.held.delete('stickjump'); this.rebuild(); }
  releaseAll(): void {
    this.btnPointers.clear(); this.held.clear(); this.stickPointer = -1; this.knob.style.transform = 'translate(0,0)';
    this.buttons.forEach((b) => b.classList.remove('down')); this.intent = emptyIntent(); this.rebuild();
  }
  private rebuild(): void {
    const i = this.intent;
    i.jump = this.held.has('jump') || this.held.has('stickjump'); i.light = this.held.has('light'); i.heavy = this.held.has('heavy');
    i.block = this.held.has('block'); i.dash = this.held.has('dash'); i.s1 = this.held.has('s1'); i.s2 = this.held.has('s2'); i.ult = this.held.has('ult');
    this.onIntent(i);
  }
  /** cooldown: 0..1 remaining per action; enabled: whether usable now. */
  setCooldown(id: string, remaining: number, enabled: boolean): void {
    const b = this.buttons.get(id); if (!b) return;
    (b.querySelector('.cd') as HTMLElement).style.height = Math.round(remaining * 100) + '%'; b.classList.toggle('disabled', !enabled);
  }
  apply(): void {
    this.root.style.setProperty('--ts', String(this.settings.scale)); this.root.style.setProperty('--to', String(this.settings.opacity));
  }
  show(v: boolean): void { this.root.style.display = v ? 'block' : 'none'; if (!v) this.releaseAll(); }
}
