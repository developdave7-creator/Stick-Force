// Fully procedural audio (Web Audio). Every sound and music loop is synthesised at runtime,
// so there are no third-party audio assets and no licensing concerns.

type Wave = OscillatorType;
const SCALES: Record<string, number[]> = {
  battlefield: [0, 3, 5, 7, 10], forest: [0, 2, 3, 7, 8], volcano: [0, 1, 4, 5, 8], frozen: [0, 2, 3, 5, 7], celestial: [0, 2, 4, 7, 9],
};

export class AudioEngine {
  ctx: AudioContext | null = null;
  master: GainNode | null = null; musicGain: GainNode | null = null; sfxGain: GainNode | null = null;
  vol = { master: 0.8, music: 0.5, sfx: 0.9 };
  private timer: number | null = null;
  private step = 0;
  private arena = 'battlefield';
  private noiseBuf: AudioBuffer | null = null;
  private lastPlay: Record<string, number> = {};

  /** Must be called from a user gesture (first key / touch). Safe to call repeatedly. */
  unlock(): void {
    if (!this.ctx) {
      const AC = (window as any).AudioContext || (window as any).webkitAudioContext; if (!AC) return;
      this.ctx = new AC();
      const c = this.ctx!;
      this.master = c.createGain(); this.musicGain = c.createGain(); this.sfxGain = c.createGain();
      this.musicGain.connect(this.master); this.sfxGain.connect(this.master); this.master.connect(c.destination);
      const len = c.sampleRate; this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.applyVolumes();
    }
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
  }
  setVolumes(master: number, music: number, sfx: number): void { this.vol = { master, music, sfx }; this.applyVolumes(); }
  private applyVolumes(): void {
    if (!this.master) return;
    this.master.gain.value = this.vol.master; this.musicGain!.gain.value = this.vol.music * 0.5; this.sfxGain!.gain.value = this.vol.sfx;
  }
  suspend(): void { void this.ctx?.suspend(); }
  resume(): void { void this.ctx?.resume(); }

  private tone(freq: number, dur: number, type: Wave, gain: number, when = 0, slideTo?: number, dest?: AudioNode): void {
    const c = this.ctx; if (!c) return;
    const o = c.createOscillator(); const g = c.createGain(); const t = c.currentTime + when;
    o.type = type; o.frequency.setValueAtTime(freq, t); if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest ?? this.sfxGain!); o.start(t); o.stop(t + dur + 0.02);
  }
  private noise(dur: number, gain: number, lp: number, hp = 0, when = 0, dest?: AudioNode): void {
    const c = this.ctx; if (!c || !this.noiseBuf) return;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp;
    const h = c.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = hp;
    const g = c.createGain(); const t = c.currentTime + when;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(h); h.connect(g); g.connect(dest ?? this.sfxGain!); s.start(t); s.stop(t + dur + 0.02);
  }

  sfx(name: string): void {
    if (!this.ctx || this.vol.sfx <= 0) return;
    const now = performance.now(); if (now - (this.lastPlay[name] ?? 0) < 35) return; this.lastPlay[name] = now;
    switch (name) {
      case 'sword': this.noise(0.14, 0.35, 6000, 1500); this.tone(900, 0.1, 'sawtooth', 0.05, 0, 300); break;
      case 'hit': this.noise(0.09, 0.5, 2500); this.tone(160, 0.1, 'square', 0.18, 0, 70); break;
      case 'heavy': this.noise(0.28, 0.7, 1200); this.tone(90, 0.35, 'sine', 0.55, 0, 35); break;
      case 'block': this.tone(1400, 0.12, 'square', 0.12, 0, 900); this.noise(0.06, 0.3, 8000, 3000); break;
      case 'parry': this.tone(1800, 0.18, 'triangle', 0.25, 0, 2600); this.tone(2400, 0.2, 'sine', 0.15, 0.03); break;
      case 'jump': this.tone(280, 0.14, 'sine', 0.18, 0, 560); break;
      case 'dash': this.noise(0.18, 0.3, 3000, 500); break;
      case 'magic': this.tone(520, 0.4, 'sine', 0.2, 0, 1040); this.tone(780, 0.4, 'triangle', 0.1, 0.05, 1500); break;
      case 'fire': this.noise(0.3, 0.4, 1800, 300); this.tone(200, 0.3, 'sawtooth', 0.1, 0, 120); break;
      case 'ice': this.tone(1500, 0.4, 'triangle', 0.15, 0, 700); this.noise(0.25, 0.2, 9000, 4000); break;
      case 'lightning': this.noise(0.22, 0.6, 9000, 2000); this.tone(110, 0.2, 'sawtooth', 0.3, 0, 900); break;
      case 'arrow': this.noise(0.1, 0.25, 7000, 2500); this.tone(700, 0.1, 'triangle', 0.08, 0, 300); break;
      case 'blink': this.tone(1200, 0.18, 'sine', 0.2, 0, 200); break;
      case 'explosion': this.noise(0.7, 0.9, 900); this.tone(70, 0.6, 'sine', 0.7, 0, 25); break;
      case 'thud': this.tone(80, 0.2, 'sine', 0.4, 0, 40); break;
      case 'death': this.tone(300, 0.5, 'sawtooth', 0.18, 0, 60); this.noise(0.3, 0.3, 1500); break;
      case 'pickup': this.tone(660, 0.12, 'sine', 0.2); this.tone(990, 0.18, 'sine', 0.2, 0.08); break;
      case 'deny': this.tone(140, 0.12, 'square', 0.12); break;
      case 'ui': this.tone(520, 0.06, 'square', 0.08); break;
      case 'confirm': this.tone(520, 0.08, 'square', 0.1); this.tone(780, 0.12, 'square', 0.1, 0.07); break;
      case 'victory': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.25, i * 0.14)); break;
      case 'defeat': [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.45, 'sawtooth', 0.15, i * 0.2)); break;
      case 'boss': this.tone(60, 0.9, 'sawtooth', 0.4, 0, 40); this.noise(0.6, 0.5, 600); break;
      default: break;
    }
  }

  playMusic(arena: string): void {
    this.stopMusic(); this.arena = arena; this.step = 0;
    if (!this.ctx) return;
    this.timer = window.setInterval(() => this.tick(), 230);
  }
  stopMusic(): void { if (this.timer !== null) { clearInterval(this.timer); this.timer = null; } }
  private tick(): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.vol.music <= 0) return;
    const sc = SCALES[this.arena] ?? SCALES.battlefield; const root = 55 * Math.pow(2, (this.arena.length % 5) / 12);
    const s = this.step++;
    const note = (deg: number, oct: number) => root * Math.pow(2, (sc[deg % sc.length] + 12 * (oct + Math.floor(deg / sc.length))) / 12);
    if (s % 4 === 0) this.tone(note([0, 0, 3, 2][(s >> 2) % 4], 0), 0.9, 'sawtooth', 0.22, 0, undefined, this.musicGain!);
    if (s % 2 === 0) this.tone(note([0, 2, 4, 3, 1, 4][(s >> 1) % 6], 2), 0.35, 'triangle', 0.12, 0, undefined, this.musicGain!);
    if (s % 8 === 0) this.noise(0.25, 0.2, 400, 0, 0, this.musicGain!);
    if (s % 4 === 2) this.noise(0.05, 0.08, 9000, 5000, 0, this.musicGain!);
  }
}
export const audio = new AudioEngine();
