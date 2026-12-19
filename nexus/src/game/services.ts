import { SaveStore, BrowserKV } from '../core/save.ts';
import { InputManager, TouchControls } from '../core/input.ts';
import { audio } from '../core/audio.ts';
import { mergeBindings } from '../core/bindings.ts';
import type { Settings } from '../sim/progress.ts';

declare global { interface Window { nexusDesktop?: { setFullscreen(v: boolean): void; setSize(w: number, h: number): void; onBeforeQuit(cb: () => void): void; flushed(): void }; Capacitor?: any } }

export const svc = {
  store: new SaveStore(new BrowserKV()),
  input: new InputManager(),
  audio,
  touch: null as TouchControls | null,
  onBack: null as (() => void) | null,
  isDesktop: typeof window !== 'undefined' && !!window.nexusDesktop,
  isNative: typeof window !== 'undefined' && !!window.Capacitor?.isNativePlatform?.(),
};

export function applySettings(s: Settings): void {
  svc.audio.setVolumes(s.master, s.music, s.sfx);
  if (svc.touch) { svc.touch.settings = { scale: s.touchScale, opacity: s.touchOpacity, sensitivity: s.touchSensitivity }; svc.touch.vibrate = s.vibration; svc.touch.apply(); }
  if (window.nexusDesktop) window.nexusDesktop.setFullscreen(s.fullscreen);
  svc.input.bindings = mergeBindings(svc.store.data.bindings);
}

export function vibrate(ms: number): void {
  if (svc.store.data.settings.vibration) navigator.vibrate?.(ms);
}
