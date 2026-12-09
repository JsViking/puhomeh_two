// Everything you hear is synthesized with WebAudio — no sound files.

type Sfx =
  | 'jump'
  | 'jump2'
  | 'swipe'
  | 'slash'
  | 'block'
  | 'parry'
  | 'tell'
  | 'danger'
  | 'execute'
  | 'guardbreak'
  | 'hit'
  | 'kick'
  | 'throw'
  | 'pickup'
  | 'heal'
  | 'hurt'
  | 'meow'
  | 'zap'
  | 'boom'
  | 'boing'
  | 'roar'
  | 'dash'
  | 'page'
  | 'step';

export class Audio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private sfxBus!: GainNode;
  private noiseBuf!: AudioBuffer;
  muted = false;
  private musicMode: 'none' | 'level' | 'boss' | 'title' = 'none';
  private nextStep = 0;
  private step = 0;
  private timer: number | null = null;
  // music FX chain: distorted guitar bus, reverb and tempo delay
  private gtrIn!: GainNode;
  private revSend!: GainNode;
  private dlySend!: GainNode;
  private dly!: DelayNode;

  /** Must be called from a user gesture. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.55;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.32;
    this.musicBus.connect(this.master);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.8;
    this.sfxBus.connect(this.master);
    const len = ctx.sampleRate;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.buildMusicChain();
    this.timer = window.setInterval(() => this.schedule(), 25);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.55, this.ctx.currentTime, 0.05);
  }

  music(mode: 'none' | 'level' | 'boss' | 'title') {
    if (mode === this.musicMode) return;
    this.musicMode = mode;
    this.step = 0;
    if (this.ctx) this.nextStep = this.ctx.currentTime + 0.05;
  }

  // ------------------------------------------------------------ primitives

  private osc(type: OscillatorType, f0: number, f1: number, t: number, dur: number, vol: number, bus: AudioNode, attack = 0.005) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + dur + 0.02);
    return o;
  }

  private noise(t: number, dur: number, vol: number, filterType: BiquadFilterType, f0: number, f1: number, bus: AudioNode, q = 1) {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(bus);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.02);
  }

  play(name: Sfx) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const b = this.sfxBus;
    switch (name) {
      case 'jump':
        this.osc('square', 220, 520, t, 0.12, 0.18, b);
        break;
      case 'jump2':
        this.osc('square', 330, 880, t, 0.14, 0.16, b);
        this.noise(t, 0.12, 0.15, 'highpass', 3000, 6000, b);
        break;
      case 'swipe':
        this.noise(t, 0.12, 0.35, 'bandpass', 5000, 1200, b, 2);
        break;
      case 'slash':
        // steel "shing": bright ringing partials + air cut
        this.noise(t, 0.14, 0.4, 'bandpass', 6000, 1500, b, 1.5);
        this.osc('sine', 2900, 3300, t + 0.01, 0.22, 0.07, b);
        this.osc('sine', 4350, 4700, t + 0.01, 0.16, 0.04, b);
        break;
      case 'block':
        this.osc('square', 520, 380, t, 0.12, 0.12, b);
        this.noise(t, 0.12, 0.45, 'bandpass', 2500, 1200, b, 3);
        break;
      case 'parry':
        // bright ringing clang
        this.osc('sine', 1760, 1760, t, 0.6, 0.18, b);
        this.osc('sine', 2637, 2637, t, 0.45, 0.12, b);
        this.osc('triangle', 3520, 3300, t, 0.3, 0.1, b);
        this.noise(t, 0.08, 0.6, 'highpass', 5000, 3000, b);
        break;
      case 'tell':
        this.osc('sine', 1800, 2400, t, 0.12, 0.12, b);
        break;
      case 'danger':
        this.osc('sawtooth', 300, 300, t, 0.12, 0.14, b);
        this.osc('sawtooth', 300, 300, t + 0.14, 0.12, 0.14, b);
        break;
      case 'execute':
        this.noise(t, 0.25, 0.6, 'bandpass', 8000, 800, b, 1);
        this.osc('sine', 3000, 3600, t, 0.3, 0.08, b);
        this.osc('sine', 110, 30, t + 0.05, 0.6, 0.9, b);
        this.noise(t + 0.05, 0.5, 0.5, 'lowpass', 1500, 80, b);
        break;
      case 'guardbreak':
        this.osc('sawtooth', 400, 90, t, 0.35, 0.3, b);
        this.noise(t, 0.3, 0.5, 'bandpass', 1200, 300, b, 2);
        break;
      case 'hit':
        this.osc('sine', 160, 50, t, 0.16, 0.7, b);
        this.noise(t, 0.1, 0.5, 'lowpass', 4000, 300, b);
        break;
      case 'kick':
        this.osc('sine', 120, 35, t, 0.25, 0.9, b);
        this.noise(t, 0.15, 0.6, 'lowpass', 3000, 200, b);
        break;
      case 'throw':
        this.noise(t, 0.2, 0.3, 'bandpass', 800, 4000, b, 4);
        break;
      case 'pickup':
        [880, 1320, 1760].forEach((f, i) => this.osc('square', f, f, t + i * 0.05, 0.08, 0.12, b));
        break;
      case 'heal':
        [523, 659, 784, 1046].forEach((f, i) => this.osc('triangle', f, f, t + i * 0.06, 0.15, 0.2, b));
        break;
      case 'hurt':
        this.osc('sawtooth', 600, 120, t, 0.3, 0.3, b);
        this.noise(t, 0.2, 0.3, 'bandpass', 2000, 500, b);
        break;
      case 'meow': {
        const o = ctx.createOscillator();
        const f = ctx.createBiquadFilter();
        const g = ctx.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(520, t);
        o.frequency.linearRampToValueAtTime(820, t + 0.12);
        o.frequency.linearRampToValueAtTime(480, t + 0.45);
        f.type = 'bandpass';
        f.Q.value = 5;
        f.frequency.setValueAtTime(900, t);
        f.frequency.linearRampToValueAtTime(1800, t + 0.15);
        f.frequency.linearRampToValueAtTime(700, t + 0.45);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.5, t + 0.04);
        g.gain.linearRampToValueAtTime(0.35, t + 0.3);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
        o.connect(f).connect(g).connect(b);
        o.start(t);
        o.stop(t + 0.55);
        break;
      }
      case 'zap':
        this.osc('sawtooth', 1400, 200, t, 0.15, 0.15, b);
        break;
      case 'boom':
        this.osc('sine', 90, 25, t, 0.6, 0.9, b);
        this.noise(t, 0.7, 0.8, 'lowpass', 2500, 60, b);
        break;
      case 'boing':
        this.osc('sine', 150, 700, t, 0.3, 0.4, b);
        break;
      case 'roar':
        this.osc('sawtooth', 110, 55, t, 1.0, 0.45, b, 0.05);
        this.osc('square', 82, 41, t, 1.0, 0.25, b, 0.05);
        this.noise(t, 1.0, 0.4, 'lowpass', 900, 100, b);
        break;
      case 'dash':
        this.noise(t, 0.18, 0.4, 'bandpass', 600, 5000, b, 3);
        break;
      case 'page':
        this.noise(t, 0.35, 0.35, 'bandpass', 1500, 5000, b, 1);
        break;
      case 'step':
        this.noise(t, 0.04, 0.08, 'highpass', 2000, 1500, b);
        break;
    }
  }

  // ------------------------------------------------------------ music: synthwave × heavy metal
  //
  // Synthwave layer: pads, arpeggios, a singing saw lead, gated-reverb snare.
  // Metal layer: a distorted, double-tracked "guitar" (detuned saws → waveshaper
  // → cabinet EQ), palm-muted gallops and chugs, double-kick drums.

  private buildMusicChain() {
    const ctx = this.ctx!;
    const m = this.musicBus;

    // guitar: input → HP → drive → waveshaper → cab EQ → L/R double-track
    this.gtrIn = ctx.createGain();
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 90;
    const drive = ctx.createGain();
    drive.gain.value = 7;
    const shaper = ctx.createWaveShaper();
    const n = 2048;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * 5) * 0.9 + Math.tanh(x * 40) * 0.1;
    }
    shaper.curve = curve;
    shaper.oversample = '4x';
    const scoop = ctx.createBiquadFilter();
    scoop.type = 'peaking';
    scoop.frequency.value = 750;
    scoop.Q.value = 0.9;
    scoop.gain.value = -5;
    const bite = ctx.createBiquadFilter();
    bite.type = 'peaking';
    bite.frequency.value = 2200;
    bite.Q.value = 1.2;
    bite.gain.value = 4;
    const cab = ctx.createBiquadFilter();
    cab.type = 'lowpass';
    cab.frequency.value = 4600;
    cab.Q.value = 0.8;
    const out = ctx.createGain();
    out.gain.value = 0.17;
    this.gtrIn.connect(hp).connect(drive).connect(shaper).connect(scoop).connect(bite).connect(cab).connect(out);
    const panL = ctx.createStereoPanner();
    panL.pan.value = -0.65;
    const panR = ctx.createStereoPanner();
    panR.pan.value = 0.65;
    const haas = ctx.createDelay(0.05);
    haas.delayTime.value = 0.014;
    out.connect(panL).connect(m);
    out.connect(haas).connect(panR).connect(m);

    // reverb (generated impulse)
    const conv = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 2.2);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    conv.buffer = ir;
    this.revSend = ctx.createGain();
    this.revSend.gain.value = 0.5;
    this.revSend.connect(conv).connect(m);

    // tempo delay with filtered feedback
    this.dlySend = ctx.createGain();
    this.dlySend.gain.value = 0.35;
    this.dly = ctx.createDelay(2);
    this.dly.delayTime.value = 0.3;
    const fb = ctx.createGain();
    fb.gain.value = 0.38;
    const dlp = ctx.createBiquadFilter();
    dlp.type = 'lowpass';
    dlp.frequency.value = 2800;
    const dpan = ctx.createStereoPanner();
    dpan.pan.value = 0.35;
    this.dlySend.connect(this.dly).connect(dlp).connect(fb).connect(this.dly);
    dlp.connect(dpan).connect(m);
    dlp.connect(this.revSend);
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || this.musicMode === 'none') return;
    const song = SONGS[this.musicMode];
    const stepDur = 60 / song.bpm / 4;
    this.dly.delayTime.setTargetAtTime(stepDur * 3, ctx.currentTime, 0.05);
    if (this.nextStep < ctx.currentTime - 0.2) this.nextStep = ctx.currentTime + 0.02;
    while (this.nextStep < ctx.currentTime + 0.12) {
      this.playStep(song, this.step, this.nextStep, stepDur);
      this.nextStep += stepDur;
      this.step++;
    }
  }

  private playStep(song: Song, step: number, t: number, sd: number) {
    const s = step % 16;
    const bar = song.bars[Math.floor(step / 16) % song.bars.length];
    const r = bar.r;
    const third = bar.q === 'm' ? 3 : 4;
    const soft = this.musicMode === 'title';

    // ---- drums
    const fill = bar.fill && s >= 12;
    if (s === 0 && bar.crash) this.crash(t);
    if (fill) {
      this.tom(t, [240, 190, 150, 115][s - 12]);
      if (s === 12) this.kick(t, 0.8);
    } else {
      const d = bar.d;
      const kickOn =
        d === 'rock' ? s === 0 || s === 8 || s === 10 :
        d === 'drive' ? s % 2 === 0 :
        d === 'double' ? s !== 4 && s !== 12 :
        d === 'blast' ? true :
        d === 'half' ? s === 0 || s === 10 : false;
      if (kickOn) this.kick(t, d === 'double' || d === 'blast' ? 0.6 : 0.85);
      const snareOn =
        d === 'blast' ? s % 4 === 2 :
        d === 'half' ? s === 8 :
        d !== 'none' && (s === 4 || s === 12);
      if (snareOn) this.snare(t, d === 'half' ? 0.45 : 0.55);
      if (d !== 'none' && s % 2 === 0 && !snareOn) this.hat(t, soft ? 0.05 : s % 4 === 0 ? 0.1 : 0.07);
    }

    // ---- guitar
    const g = bar.g;
    const gv = soft ? 0.5 : 0.85;
    if (g === 'gallop') {
      if (s === 0) this.gtr(t, r, sd * 2, false, gv);
      else if (s % 4 !== 1) this.gtr(t, r, sd, true, gv);
    } else if (g === 'stab') {
      const hits: Record<number, number> = { 0: 3, 3: 3, 6: 4, 10: 2 };
      if (hits[s]) this.gtr(t, r, sd * hits[s], false, gv);
    } else if (g === 'open') {
      if (s === 0) this.gtr(t, r, sd * 8, false, gv);
      else if (s === 8) this.gtr(t, r, sd * 4, false, gv);
      else if (s >= 12) this.gtr(t, r, sd, true, gv);
    } else if (g === 'boss') {
      if (s === 0 || s === 6 || s === 12) this.gtr(t, r, sd * 1.6, false, gv);
      else if (s === 14 || s === 15) this.gtr(t, r + 1, sd, true, gv);
      else if (s !== 1 && s !== 7 && s !== 13) this.gtr(t, r, sd, true, gv);
    } else if (g === 'bossOpen') {
      if (s === 0) this.gtr(t, r, sd * 6, false, gv);
      else if (s === 8) this.gtr(t, r, sd * 4, false, gv);
      else if (s === 6 || s === 7 || s >= 12) this.gtr(t, r, sd, true, gv);
    } else if (g === 'ring') {
      if (s === 0) this.gtr(t, r, sd * 15, false, gv);
    }

    // ---- synth bass (follows the kick feel, octave below the guitar)
    if (!fill && (s % 2 === 0 || g === 'boss')) this.bass(t, r - 12, sd * (g === 'ring' ? 3.5 : 0.9));

    // ---- synthwave pad
    if (s === 0 && bar.pad !== false) this.pad(t, r + 24, third, sd * 16);

    // ---- arps / lead
    const tones = [0, third, 7, 12, third + 12, 12, 7, third];
    if (bar.arp === 1) {
      const n = r + 24 + tones[s % 8];
      this.pluck(t, n, sd * 0.9, soft ? 0.05 : 0.04);
    } else if (bar.arp === 2) {
      const n = r + 36 + tones[(s + (Math.floor(step / 16) % 2) * 4) % 8];
      this.lead(t, n, sd * 0.95, 0.045, false);
    }
    if (bar.lead) for (const [st, n, len] of bar.lead) if (st === s) this.lead(t, n, sd * len, 0.07, true);
  }

  // ---- instruments

  private gtr(t: number, root: number, dur: number, mute: boolean, vol: number) {
    const ctx = this.ctx!;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(mute ? 1100 : 3800, t);
    if (mute) lp.frequency.exponentialRampToValueAtTime(380, t + 0.08);
    lp.Q.value = mute ? 3 : 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.003);
    if (mute) {
      g.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(dur * 1.1, 0.12));
    } else {
      g.gain.setTargetAtTime(vol * 0.55, t + 0.04, 0.25);
      g.gain.setTargetAtTime(0.0001, t + dur, 0.03);
    }
    lp.connect(g).connect(this.gtrIn);
    const notes = mute ? [root, root + 7] : [root, root + 7, root + 12];
    const end = t + (mute ? 0.14 : dur + 0.2);
    for (const nn of notes) {
      for (const det of [-9, 8]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = mtof(nn);
        o.detune.value = det;
        o.connect(lp);
        o.start(t);
        o.stop(end);
      }
    }
  }

  private kick(t: number, v: number) {
    this.osc('sine', 165, 42, t, 0.16, v, this.musicBus, 0.002);
    this.noise(t, 0.012, v * 0.35, 'highpass', 3500, 3000, this.musicBus);
  }

  private snare(t: number, v: number) {
    this.noise(t, 0.17, v, 'bandpass', 2000, 1100, this.musicBus, 0.7);
    this.osc('triangle', 210, 160, t, 0.08, v * 0.55, this.musicBus, 0.002);
    // big 80s gated reverb tail
    this.noise(t, 0.28, v * 0.7, 'bandpass', 1600, 900, this.revSend, 0.5);
  }

  private hat(t: number, v: number) {
    this.noise(t, 0.035, v, 'highpass', 8500, 7000, this.musicBus);
  }

  private crash(t: number) {
    this.noise(t, 1.5, 0.22, 'highpass', 5000, 3500, this.musicBus);
    this.noise(t, 1.2, 0.12, 'highpass', 4000, 3000, this.revSend);
  }

  private tom(t: number, f: number) {
    this.osc('sine', f, f * 0.55, t, 0.22, 0.7, this.musicBus, 0.002);
    this.noise(t, 0.05, 0.15, 'lowpass', 1500, 600, this.musicBus);
  }

  private bass(t: number, n: number, dur: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.value = mtof(n);
    f.type = 'lowpass';
    f.frequency.setValueAtTime(900, t);
    f.frequency.exponentialRampToValueAtTime(160, t + dur);
    f.Q.value = 5;
    g.gain.setValueAtTime(0.26, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(f).connect(g).connect(this.musicBus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private pad(t: number, base: number, third: number, dur: number) {
    const ctx = this.ctx!;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(600, t);
    f.frequency.linearRampToValueAtTime(1800, t + dur * 0.5);
    f.frequency.linearRampToValueAtTime(700, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05, t + dur * 0.25);
    g.gain.linearRampToValueAtTime(0, t + dur);
    f.connect(g);
    g.connect(this.musicBus);
    g.connect(this.revSend);
    for (const iv of [0, third, 7]) {
      for (const det of [-12, 12]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = mtof(base + iv);
        o.detune.value = det;
        o.connect(f);
        o.start(t);
        o.stop(t + dur + 0.05);
      }
    }
  }

  private pluck(t: number, n: number, dur: number, vol: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = mtof(n);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(4000, t);
    f.frequency.exponentialRampToValueAtTime(700, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g);
    g.connect(this.musicBus);
    g.connect(this.dlySend);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private lead(t: number, n: number, dur: number, vol: number, vibrato: boolean) {
    const ctx = this.ctx!;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(5000, t);
    f.frequency.exponentialRampToValueAtTime(2200, t + Math.min(dur, 0.4));
    f.Q.value = 2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.setValueAtTime(vol, t + dur * 0.85);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
    f.connect(g);
    g.connect(this.musicBus);
    g.connect(this.dlySend);
    g.connect(this.revSend);
    let lfo: OscillatorNode | null = null;
    let depth: GainNode | null = null;
    if (vibrato && dur > 0.25) {
      lfo = ctx.createOscillator();
      lfo.frequency.value = 5.5;
      depth = ctx.createGain();
      depth.gain.setValueAtTime(0, t);
      depth.gain.linearRampToValueAtTime(22, t + Math.min(dur, 0.6));
      lfo.connect(depth);
      lfo.start(t);
      lfo.stop(t + dur + 0.1);
    }
    for (const [type, det, oct] of [['sawtooth', -7, 0], ['sawtooth', 7, 0], ['square', 0, -12]] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = mtof(n + oct);
      o.detune.value = det;
      // a little pitch "bend-in" like a guitar solo
      if (vibrato) {
        o.detune.setValueAtTime(det - 60, t);
        o.detune.linearRampToValueAtTime(det, t + 0.05);
      }
      if (depth) depth.connect(o.detune);
      const og = ctx.createGain();
      og.gain.value = oct ? 0.5 : 1;
      o.connect(og).connect(f);
      o.start(t);
      o.stop(t + dur + 0.1);
    }
  }
}

// ------------------------------------------------------------ songs

const mtof = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

type GPat = 'gallop' | 'stab' | 'open' | 'boss' | 'bossOpen' | 'ring' | 'none';
type DPat = 'rock' | 'drive' | 'double' | 'blast' | 'half' | 'none';
interface Bar {
  /** guitar root (MIDI), e.g. 40 = low E */
  r: number;
  q: 'm' | 'M';
  g: GPat;
  d: DPat;
  /** 1 = synth arpeggio, 2 = shred lead */
  arp?: 1 | 2;
  /** [step, midi, length in steps] */
  lead?: [number, number, number][];
  crash?: boolean;
  fill?: boolean;
  pad?: boolean;
}
interface Song {
  bpm: number;
  bars: Bar[];
}

const E = 40, D = 38, C = 36, B = 35, G = 43, Eb = 39, Bb = 34, A = 33;

const LEVEL: Song = {
  bpm: 138,
  bars: [
    // A: palm-muted gallop under a neon arpeggio
    { r: E, q: 'm', g: 'gallop', d: 'double', arp: 1, crash: true },
    { r: E, q: 'm', g: 'gallop', d: 'double', arp: 1 },
    { r: C, q: 'M', g: 'gallop', d: 'double', arp: 1 },
    { r: D, q: 'M', g: 'stab', d: 'rock', arp: 1, fill: true },
    { r: E, q: 'm', g: 'gallop', d: 'double', arp: 1 },
    { r: E, q: 'm', g: 'gallop', d: 'double', arp: 1 },
    { r: C, q: 'M', g: 'gallop', d: 'double', arp: 1 },
    { r: B, q: 'M', g: 'stab', d: 'rock', arp: 1, fill: true },
    // B: open power chords and a singing synth lead
    { r: E, q: 'm', g: 'open', d: 'drive', crash: true, lead: [[0, 71, 6], [6, 69, 2], [8, 67, 4], [12, 66, 4]] },
    { r: C, q: 'M', g: 'open', d: 'drive', lead: [[0, 64, 6], [6, 67, 2], [8, 72, 8]] },
    { r: G, q: 'M', g: 'open', d: 'drive', lead: [[0, 71, 4], [4, 74, 4], [8, 71, 4], [12, 67, 4]] },
    { r: D, q: 'M', g: 'open', d: 'drive', lead: [[0, 69, 12], [12, 66, 4]] },
    { r: E, q: 'm', g: 'open', d: 'drive', crash: true, lead: [[0, 71, 6], [6, 69, 2], [8, 67, 4], [12, 71, 4]] },
    { r: C, q: 'M', g: 'open', d: 'drive', lead: [[0, 76, 6], [6, 74, 2], [8, 72, 8]] },
    { r: D, q: 'M', g: 'open', d: 'double', lead: [[0, 74, 4], [4, 72, 4], [8, 71, 4], [12, 69, 4]] },
    { r: B, q: 'M', g: 'stab', d: 'rock', fill: true, lead: [[0, 71, 6], [6, 75, 6]] },
  ],
};

const BOSS: Song = {
  bpm: 168,
  bars: [
    // A: phrygian chug riff with double kick
    { r: D, q: 'm', g: 'boss', d: 'double', crash: true, pad: false },
    { r: D, q: 'm', g: 'boss', d: 'double', pad: false },
    { r: Eb, q: 'M', g: 'boss', d: 'double', pad: false },
    { r: D, q: 'm', g: 'stab', d: 'rock', fill: true, pad: false },
    { r: D, q: 'm', g: 'boss', d: 'double', arp: 1, pad: false },
    { r: D, q: 'm', g: 'boss', d: 'double', arp: 1, pad: false },
    { r: Bb, q: 'M', g: 'boss', d: 'double', arp: 1, pad: false },
    { r: A, q: 'M', g: 'stab', d: 'rock', fill: true, pad: false },
    // B: blast beat + shred arpeggios
    { r: D, q: 'm', g: 'bossOpen', d: 'blast', arp: 2, crash: true },
    { r: C, q: 'M', g: 'bossOpen', d: 'blast', arp: 2 },
    { r: Bb, q: 'M', g: 'bossOpen', d: 'blast', arp: 2 },
    { r: A, q: 'M', g: 'bossOpen', d: 'blast', arp: 2 },
    { r: D, q: 'm', g: 'bossOpen', d: 'blast', arp: 2, crash: true },
    { r: C, q: 'M', g: 'bossOpen', d: 'blast', arp: 2 },
    { r: Eb, q: 'M', g: 'bossOpen', d: 'double', arp: 2 },
    { r: A, q: 'M', g: 'stab', d: 'rock', fill: true, lead: [[0, 69, 6], [6, 73, 6]] },
  ],
};

const TITLE: Song = {
  bpm: 92,
  bars: [
    { r: E, q: 'm', g: 'ring', d: 'half', arp: 1, crash: true },
    { r: C, q: 'M', g: 'ring', d: 'half', arp: 1 },
    { r: G, q: 'M', g: 'ring', d: 'half', arp: 1 },
    { r: D, q: 'M', g: 'ring', d: 'half', arp: 1 },
    { r: E, q: 'm', g: 'ring', d: 'half', arp: 1, lead: [[0, 71, 6], [6, 69, 2], [8, 67, 8]] },
    { r: C, q: 'M', g: 'ring', d: 'half', arp: 1, lead: [[0, 64, 4], [4, 67, 4], [8, 72, 8]] },
    { r: G, q: 'M', g: 'ring', d: 'half', arp: 1, lead: [[0, 71, 8], [8, 74, 8]] },
    { r: D, q: 'M', g: 'ring', d: 'half', arp: 1, fill: true, lead: [[0, 69, 12]] },
  ],
};

const SONGS: Record<'level' | 'boss' | 'title', Song> = { level: LEVEL, boss: BOSS, title: TITLE };
