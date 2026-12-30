/**
 * Cinema-Grade Procedural Web Audio Soundscape for ROUTE 66: DUSK MOTEL.
 * Features:
 *   - Stereo soft pink-noise rain bed (zero harsh 60Hz sawtooth buzz!)
 *   - Organic randomized rain droplet micro-pings
 *   - Distant warm evening desert breeze + faint dusk cricket shimmer
 *   - Subtle warm atmospheric Rhodes/guitar dusk chord pad
 *   - Periodic stereo-panned distant Route 66 highway car whoosh
 *   - Velocity-matched wet asphalt / wooden porch footstep Foley
 *   - Crisp tactile UI, cash register, cleaning & placement Foley
 */
class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private breezeGain: GainNode | null = null;
  private padGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private enabled = true;
  private started = false;
  private ambientTimers: number[] = [];
  private weather: 'rain' | 'drizzle' | 'clear' = 'rain';

  public unlock() {
    if (this.started || typeof window === 'undefined') return;
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.enabled ? 0.9 : 0;
      this.masterGain.connect(this.ctx.destination);

      this.createSharedNoiseBuffer();
      this.setupRainBed();
      this.setupDesertBreeze();
      this.setupWarmDuskPad();
      this.scheduleAmbientEvents();
      this.started = true;
    } catch {
      // Ignore blocked autoplay
    }
  }

  private createSharedNoiseBuffer() {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 3;
    const buf = this.ctx.createBuffer(2, len, this.ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      // True Paul Kellet pink-noise filter (silky natural rainfall spectrum)
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.045;
        b6 = w * 0.115926;
      }
    }
    this.noiseBuf = buf;
  }

  private setupRainBed() {
    if (!this.ctx || !this.masterGain || !this.noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 260;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;

    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = this.weather === 'clear' ? 0 : this.weather === 'drizzle' ? 0.09 : 0.2;

    src.connect(hp);
    hp.connect(lp);
    lp.connect(this.rainGain);
    this.rainGain.connect(this.masterGain);
    src.start();
  }

  private setupDesertBreeze() {
    if (!this.ctx || !this.masterGain || !this.noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 340;
    bp.Q.value = 0.9;

    // Slow wind swell LFO
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 0.11;
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain);
    lfoGain.connect(bp.frequency);
    lfo.start();

    this.breezeGain = this.ctx.createGain();
    this.breezeGain.gain.value = 0.14;
    src.connect(bp);
    bp.connect(this.breezeGain);
    this.breezeGain.connect(this.masterGain);
    src.start();
  }

  private setupWarmDuskPad() {
    if (!this.ctx || !this.masterGain) return;
    // Soft warm Americana dusk chord (Fmaj9: F2, C3, E3, G3, A3) gently low-pass filtered
    const freqs = [87.31, 130.81, 164.81, 196.0, 220.0];
    this.padGain = this.ctx.createGain();
    this.padGain.gain.value = 0.018;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    lp.connect(this.padGain);
    this.padGain.connect(this.masterGain);

    freqs.forEach((f, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.value = f;
      osc.detune.value = (idx - 2) * 3.5;

      const g = this.ctx.createGain();
      g.gain.value = idx === 0 ? 0.55 : 0.28;
      osc.connect(g);
      g.connect(lp);
      osc.start();
    });
  }

  private scheduleAmbientEvents() {
    if (typeof window === 'undefined') return;
    // Subtle random raindrop plinks
    const dropLoop = () => {
      if (this.enabled && this.weather !== 'clear') {
        this.playRainDrop();
      }
      const id = window.setTimeout(dropLoop, 220 + Math.random() * 520);
      this.ambientTimers.push(id);
    };
    this.ambientTimers.push(window.setTimeout(dropLoop, 600));

    // Periodic stereo-panned distant Route 66 highway car pass whoosh
    const carLoop = () => {
      if (this.enabled) {
        this.playHighwayPass();
      }
      const id = window.setTimeout(carLoop, 9000 + Math.random() * 11000);
      this.ambientTimers.push(id);
    };
    this.ambientTimers.push(window.setTimeout(carLoop, 5500));
  }

  private playRainDrop() {
    if (!this.ctx || !this.masterGain) return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const pan = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
      const f = 1400 + Math.random() * 1600;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.52, t + 0.045);

      const amp = this.weather === 'drizzle' ? 0.008 : 0.015;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);

      osc.connect(g);
      if (pan) {
        pan.pan.value = Math.random() * 1.8 - 0.9;
        g.connect(pan);
        pan.connect(this.masterGain);
      } else {
        g.connect(this.masterGain);
      }
      osc.start(t);
      osc.stop(t + 0.07);
    } catch {
      // Safe fallback
    }
  }

  private playHighwayPass() {
    if (!this.ctx || !this.masterGain || !this.noiseBuf) return;
    try {
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 0.8;
      bp.frequency.setValueAtTime(340, t);
      bp.frequency.exponentialRampToValueAtTime(620, t + 1.4);
      bp.frequency.exponentialRampToValueAtTime(190, t + 3.2);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.075, t + 1.35);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);

      const dir = Math.random() < 0.5 ? -1 : 1;
      const pan = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
      src.connect(bp);
      bp.connect(g);
      if (pan) {
        pan.pan.setValueAtTime(-dir * 0.85, t);
        pan.pan.linearRampToValueAtTime(dir * 0.85, t + 3.2);
        g.connect(pan);
        pan.connect(this.masterGain);
      } else {
        g.connect(this.masterGain);
      }
      src.start(t);
      src.stop(t + 3.3);
    } catch {
      // Safe fallback
    }
  }

  public setEnabled(val: boolean) {
    this.enabled = val;
    if (!this.ctx || !this.masterGain) return;
    this.masterGain.gain.setTargetAtTime(val ? 0.9 : 0, this.ctx.currentTime, 0.15);
  }

  public setWeatherLevel(weather: 'rain' | 'drizzle' | 'clear') {
    this.weather = weather;
    if (!this.ctx || !this.rainGain) return;
    const target = weather === 'rain' ? 0.2 : weather === 'drizzle' ? 0.09 : 0;
    this.rainGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.28);
  }

  public playFootstep(sprinting: boolean, indoors: boolean) {
    if (!this.enabled || !this.ctx || !this.masterGain || !this.noiseBuf) return;
    try {
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;

      // Wet asphalt crisp splash outdoors vs warm hollow wood tap indoors
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.value = indoors ? 280 + Math.random() * 80 : 1050 + Math.random() * 450;
      filt.Q.value = indoors ? 1.8 : 0.9;

      const g = this.ctx.createGain();
      const vol = (sprinting ? 0.16 : 0.095) * (indoors ? 1.15 : 0.9);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (sprinting ? 0.11 : 0.09));

      src.connect(filt);
      filt.connect(g);
      g.connect(this.masterGain);
      src.start(t, Math.random() * 1.5, 0.14);
    } catch {
      // Safe fallback
    }
  }

  public playTone(freq: number, dur = 0.12, type: OscillatorType = 'triangle', gainVal = 0.04) {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gainVal, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch {
      // Safe fallback
    }
  }

  public playCash() {
    this.playTone(1046, 0.08, 'triangle', 0.045);
    setTimeout(() => this.playTone(1396, 0.16, 'sine', 0.042), 55);
    setTimeout(() => this.playTone(2093, 0.24, 'sine', 0.025), 110);
  }

  public playClean() {
    if (!this.enabled || !this.ctx || !this.masterGain || !this.noiseBuf) return;
    try {
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(600, t);
      bp.frequency.exponentialRampToValueAtTime(1400, t + 0.14);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(t, 0, 0.2);
    } catch {
      this.playTone(340, 0.09, 'sine', 0.035);
    }
  }

  public playClick() {
    this.playTone(620, 0.04, 'sine', 0.024);
  }

  public playPlace() {
    this.playTone(145, 0.12, 'triangle', 0.055);
    setTimeout(() => this.playTone(98, 0.09, 'sine', 0.04), 30);
  }
}

export const audioEngine = new AudioEngine();
