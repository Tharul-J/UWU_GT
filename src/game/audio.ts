export class RaceAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxBus: GainNode | null = null;

  // Multi-oscillator engine synth
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  // Stereo-panned tire screech + road rumble
  private screechGain: GainNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private screechPanner: StereoPannerNode | null = null;
  private rumbleGain: GainNode | null = null;

  // Nitro boost turbine whoosh
  private boostGain: GainNode | null = null;
  private boostFilter: BiquadFilterNode | null = null;
  private boostTurbineOsc: OscillatorNode | null = null;
  private boostTurbineGain: GainNode | null = null;

  private muted: boolean;
  private masterVolume: number;
  private sfxVolume: number;
  private initialized = false;
  private lastCollisionAt = 0;
  private lastCrackleAt = 0;
  private wasBoosting = false;

  constructor(initialMuted = false, masterVolume = 0.85, sfxVolume = 0.85) {
    this.muted = initialMuted;
    this.masterVolume = Math.max(0, Math.min(1, masterVolume));
    this.sfxVolume = Math.max(0, Math.min(1, sfxVolume));
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getMasterVolume(): number {
    return this.masterVolume;
  }

  public getSfxVolume(): number {
    return this.sfxVolume;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : this.masterVolume * 0.52,
        this.ctx.currentTime,
        0.04,
      );
    }
  }

  public setMasterVolume(vol: number): void {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.masterVolume * 0.52,
        this.ctx.currentTime,
        0.04,
      );
    }
  }

  public setSfxVolume(vol: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
    if (this.sfxBus && this.ctx) {
      this.sfxBus.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.04);
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (!this.initialized && this.ctx) {
      this.setupNodes(this.ctx);
      this.initialized = true;
    }
  }

  private setupNodes(ctx: AudioContext): void {
    const rootMaster = ctx.createGain();
    rootMaster.gain.value = this.muted ? 0 : this.masterVolume * 0.52;
    rootMaster.connect(ctx.destination);
    this.masterGain = rootMaster;

    const master = ctx.createGain();
    master.gain.value = this.sfxVolume;
    master.connect(rootMaster);
    this.sfxBus = master;

    // 1. Multi-Oscillator Engine Roar + Dynamic Low-Pass Filter
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 340;
    engineFilter.Q.value = 2.8;

    const engineGain = ctx.createGain();
    engineGain.gain.value = 0.0;

    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 58;

    const osc2 = ctx.createOscillator();
    osc2.type = 'sawtooth';
    osc2.frequency.value = 116;

    const subOsc = ctx.createOscillator();
    subOsc.type = 'triangle';
    subOsc.frequency.value = 29;

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.42;

    const subGain = ctx.createGain();
    subGain.gain.value = 0.55;

    osc1.connect(engineFilter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(engineFilter);
    subOsc.connect(subGain);
    subGain.connect(engineFilter);

    engineFilter.connect(engineGain);
    engineGain.connect(master);

    osc1.start();
    osc2.start();
    subOsc.start();

    this.engineOsc1 = osc1;
    this.engineOsc2 = osc2;
    this.engineSubOsc = subOsc;
    this.engineFilter = engineFilter;
    this.engineGain = engineGain;

    // Shared 2-second white noise buffer
    const bufferSize = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    // 2. Stereo-Panned Tire Screech
    const screechSrc = ctx.createBufferSource();
    screechSrc.buffer = noiseBuffer;
    screechSrc.loop = true;

    const screechFilter = ctx.createBiquadFilter();
    screechFilter.type = 'bandpass';
    screechFilter.frequency.value = 1280;
    screechFilter.Q.value = 5.6;

    const screechGain = ctx.createGain();
    screechGain.gain.value = 0;

    const screechPanner =
      typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;

    screechSrc.connect(screechFilter);
    screechFilter.connect(screechGain);
    if (screechPanner) {
      screechGain.connect(screechPanner);
      screechPanner.connect(master);
    } else {
      screechGain.connect(master);
    }
    screechSrc.start();

    this.screechFilter = screechFilter;
    this.screechGain = screechGain;
    this.screechPanner = screechPanner;

    // 3. Sub-Bass Road & Drift Rumble
    const rumbleSrc = ctx.createBufferSource();
    rumbleSrc.buffer = noiseBuffer;
    rumbleSrc.loop = true;

    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.value = 88;
    rumbleFilter.Q.value = 1.8;

    const rumbleGain = ctx.createGain();
    rumbleGain.gain.value = 0;

    rumbleSrc.connect(rumbleFilter);
    rumbleFilter.connect(rumbleGain);
    rumbleGain.connect(master);
    rumbleSrc.start();
    this.rumbleGain = rumbleGain;

    // 4. Nitro Boost Turbine Spool + Filtered Whoosh
    const boostSrc = ctx.createBufferSource();
    boostSrc.buffer = noiseBuffer;
    boostSrc.loop = true;

    const boostFilter = ctx.createBiquadFilter();
    boostFilter.type = 'bandpass';
    boostFilter.frequency.value = 520;
    boostFilter.Q.value = 1.8;

    const boostGain = ctx.createGain();
    boostGain.gain.value = 0;

    boostSrc.connect(boostFilter);
    boostFilter.connect(boostGain);
    boostGain.connect(master);
    boostSrc.start();

    const turbineOsc = ctx.createOscillator();
    turbineOsc.type = 'sine';
    turbineOsc.frequency.value = 280;

    const turbineGain = ctx.createGain();
    turbineGain.gain.value = 0;

    turbineOsc.connect(turbineGain);
    turbineGain.connect(master);
    turbineOsc.start();

    this.boostFilter = boostFilter;
    this.boostGain = boostGain;
    this.boostTurbineOsc = turbineOsc;
    this.boostTurbineGain = turbineGain;
  }

  public updateContinuous(params: {
    active: boolean;
    speedRatio: number; // 0..1.4
    rpm: number; // 0..1
    throttle: boolean;
    driftSlip: number; // 0..1
    steerPan: number; // -1..1
    boosting: boolean;
  }): void {
    if (!this.ctx || !this.initialized) return;
    const now = this.ctx.currentTime;

    if (!params.active) {
      this.engineGain?.gain.setTargetAtTime(0.04, now, 0.12);
      this.engineOsc1?.frequency.setTargetAtTime(52, now, 0.12);
      this.engineOsc2?.frequency.setTargetAtTime(104, now, 0.12);
      this.engineSubOsc?.frequency.setTargetAtTime(26, now, 0.12);
      this.screechGain?.gain.setTargetAtTime(0, now, 0.06);
      this.rumbleGain?.gain.setTargetAtTime(0, now, 0.08);
      this.boostGain?.gain.setTargetAtTime(0, now, 0.06);
      this.boostTurbineGain?.gain.setTargetAtTime(0, now, 0.06);
      this.wasBoosting = false;
      return;
    }

    const rpm = Math.max(0.05, Math.min(1.05, params.rpm));
    const speedClamped = Math.max(0, Math.min(1.4, params.speedRatio));

    const baseFreq = 52 + rpm * 128 + (params.boosting ? 24 : 0);
    const filterCutoff =
      260 + rpm * 1450 + (params.throttle ? 280 : 0) + (params.boosting ? 400 : 0);
    const targetEngineVol =
      0.16 + (params.throttle ? 0.11 : 0.03) + speedClamped * 0.06;

    this.engineOsc1?.frequency.setTargetAtTime(baseFreq, now, 0.035);
    this.engineOsc2?.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.035);
    this.engineSubOsc?.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.035);
    this.engineFilter?.frequency.setTargetAtTime(filterCutoff, now, 0.04);
    this.engineGain?.gain.setTargetAtTime(targetEngineVol, now, 0.045);

    // Stereo-panned tire screech & sub-bass drift rumble
    const targetScreech =
      params.driftSlip > 0.14
        ? Math.min(0.28, (params.driftSlip - 0.14) * 0.36)
        : 0;
    this.screechGain?.gain.setTargetAtTime(targetScreech, now, 0.035);
    this.screechFilter?.frequency.setTargetAtTime(
      1120 + params.driftSlip * 520,
      now,
      0.05,
    );
    if (this.screechPanner) {
      this.screechPanner.pan.setTargetAtTime(
        Math.max(-0.85, Math.min(0.85, params.steerPan)),
        now,
        0.05,
      );
    }

    const targetRumble =
      speedClamped * 0.12 +
      (params.driftSlip > 0.14 ? params.driftSlip * 0.16 : 0) +
      (params.boosting ? 0.14 : 0);
    this.rumbleGain?.gain.setTargetAtTime(targetRumble, now, 0.06);

    // Nitro Boost ignition bass drop, turbine spool, and crackle pops
    if (params.boosting && !this.wasBoosting) {
      this.playBoostIgnite();
    }
    this.wasBoosting = params.boosting;

    this.boostGain?.gain.setTargetAtTime(params.boosting ? 0.32 : 0, now, 0.05);
    this.boostFilter?.frequency.setTargetAtTime(
      params.boosting ? 1320 : 420,
      now,
      0.14,
    );
    this.boostTurbineGain?.gain.setTargetAtTime(params.boosting ? 0.11 : 0, now, 0.08);
    this.boostTurbineOsc?.frequency.setTargetAtTime(
      params.boosting ? 620 + speedClamped * 240 : 240,
      now,
      0.16,
    );

    if (params.boosting && !this.muted) {
      const ms = performance.now();
      if (ms - this.lastCrackleAt > 110 + Math.random() * 140) {
        this.lastCrackleAt = ms;
        this.playExhaustPop(0.11);
      }
    }
  }

  public playGearShiftPop(isUpshift: boolean): void {
    if (!this.ctx || !this.sfxBus || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isUpshift ? 115 : 165, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.09);

    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  private playExhaustPop(volume = 0.15): void {
    if (!this.ctx || !this.sfxBus || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140 + Math.random() * 70, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.065);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  private playBoostIgnite(): void {
    if (!this.ctx || !this.sfxBus || this.muted) return;
    const now = this.ctx.currentTime;

    // Sub-bass drop punch on Nitro ignition
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.28);

    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playCountdownTone(isGo: boolean): void {
    if (!this.ctx || !this.sfxBus || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isGo ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isGo ? 880 : 440, now);
    if (isGo) {
      osc.frequency.exponentialRampToValueAtTime(1174.66, now + 0.18);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isGo ? 0.36 : 0.24, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.45 : 0.22));

    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + (isGo ? 0.48 : 0.24));
  }

  public playCollisionThud(intensity = 0.7, isWallScrape = false): void {
    if (!this.ctx || !this.sfxBus || this.muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastCollisionAt < 130) return;
    this.lastCollisionAt = nowMs;

    const now = this.ctx.currentTime;
    const clamped = Math.max(0.2, Math.min(1, intensity));

    // Low impact thud
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.17);

    gain.gain.setValueAtTime(0.48 * clamped, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.21);

    // Metallic scrape harmonic ring
    const scrapeOsc = this.ctx.createOscillator();
    const scrapeGain = this.ctx.createGain();
    scrapeOsc.type = 'square';
    scrapeOsc.frequency.setValueAtTime(isWallScrape ? 520 : 380, now);
    scrapeOsc.frequency.exponentialRampToValueAtTime(190, now + 0.12);

    scrapeGain.gain.setValueAtTime(0.14 * clamped, now);
    scrapeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    scrapeOsc.connect(scrapeGain);
    scrapeGain.connect(this.sfxBus!);
    scrapeOsc.start(now);
    scrapeOsc.stop(now + 0.14);
  }

  public playLapChime(isFinal: boolean): void {
    if (!this.ctx || !this.sfxBus || this.muted) return;
    const notes = isFinal ? [523.25, 659.25, 783.99, 1046.5] : [587.33, 880];
    const now = this.ctx.currentTime;

    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxBus) return;
      const start = now + idx * 0.085;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.24, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
      osc.connect(gain);
      gain.connect(this.sfxBus);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  }

  public dispose(): void {
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this.engineSubOsc?.stop();
      this.boostTurbineOsc?.stop();
      this.ctx?.close();
    } catch {
      // Ignore teardown errors
    }
    this.ctx = null;
    this.initialized = false;
  }
}
