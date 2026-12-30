class AudioEngine {
  private ctx: AudioContext | null = null;
  private rainGain: GainNode | null = null;
  private buzzGain: GainNode | null = null;
  private enabled = true;
  private started = false;

  public unlock() {
    if (this.started || typeof window === 'undefined') return;
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.setupAmbience();
      this.started = true;
    } catch {
      // Ignore blocked audio context
    }
  }

  private setupAmbience() {
    if (!this.ctx) return;
    // Soft filtered pink-noise rain bed
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (last + 0.04 * white) / 1.04;
      last = data[i];
      data[i] *= 2.4;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 850;
    filter.Q.value = 0.65;

    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = this.enabled ? 0.055 : 0;
    noise.connect(filter);
    filter.connect(this.rainGain);
    this.rainGain.connect(this.ctx.destination);
    noise.start();

    // Very subtle 60Hz motel transformer/neon hum
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 60;
    const humFilter = this.ctx.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 140;
    this.buzzGain = this.ctx.createGain();
    this.buzzGain.gain.value = this.enabled ? 0.008 : 0;
    osc.connect(humFilter);
    humFilter.connect(this.buzzGain);
    this.buzzGain.connect(this.ctx.destination);
    osc.start();
  }

  public setEnabled(val: boolean) {
    this.enabled = val;
    if (!this.ctx) return;
    if (this.rainGain) this.rainGain.gain.setTargetAtTime(val ? 0.055 : 0, this.ctx.currentTime, 0.15);
    if (this.buzzGain) this.buzzGain.gain.setTargetAtTime(val ? 0.008 : 0, this.ctx.currentTime, 0.15);
  }

  public setWeatherLevel(weather: 'rain' | 'drizzle' | 'clear') {
    if (!this.ctx || !this.rainGain) return;
    const target = !this.enabled ? 0 : weather === 'rain' ? 0.06 : weather === 'drizzle' ? 0.025 : 0;
    this.rainGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
  }

  public playTone(freq: number, dur = 0.12, type: OscillatorType = 'triangle', gainVal = 0.05) {
    if (!this.enabled || !this.ctx) return;
    try {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      g.gain.setValueAtTime(gainVal, this.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + dur);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + dur + 0.02);
    } catch {
      // Safe fallback
    }
  }

  public playCash() {
    this.playTone(880, 0.09, 'sine', 0.05);
    setTimeout(() => this.playTone(1174, 0.18, 'triangle', 0.045), 65);
  }

  public playClean() {
    this.playTone(220, 0.09, 'triangle', 0.055);
    setTimeout(() => this.playTone(340, 0.08, 'sine', 0.03), 50);
  }

  public playClick() {
    this.playTone(540, 0.05, 'sine', 0.028);
  }

  public playPlace() {
    this.playTone(165, 0.11, 'triangle', 0.06);
  }
}

export const audioEngine = new AudioEngine();
