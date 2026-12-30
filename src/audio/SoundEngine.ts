import { loadSaveData, setBgmMutedPreference, setMutedPreference } from '../utils/storage';

export type BgmTheme = 'menu' | 'ch1' | 'ch2' | 'ch3' | 'endless';

interface BgmTrackSpec {
  bpm: number;
  bass: readonly (number | null)[];
  arp: readonly (number | null)[];
  kick: readonly number[];
  snare: readonly number[];
  hat: readonly number[];
  bassWave: OscillatorType;
  arpWave: OscillatorType;
  bassGain: number;
  arpGain: number;
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// 16 步（每步 16 分音符）纯程序化电子配乐乐谱，各章风格鲜明
const BGM_TRACKS: Record<BgmTheme, BgmTrackSpec> = {
  // 主菜单 / 选关：柔和深邃的反重力实验室环境琶音 (106 BPM, A minor)
  menu: {
    bpm: 106,
    bass: [45, null, null, null, 45, null, null, null, 41, null, null, null, 43, null, null, null],
    arp: [57, null, 60, null, 64, null, 67, null, 64, null, 60, null, 62, null, 67, null],
    kick: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
    snare: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    hat: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
    bassWave: 'sine',
    arpWave: 'triangle',
    bassGain: 0.08,
    arpGain: 0.045,
  },
  // 第 1 章：冷青蓝 Synthwave 脉动电音 (120 BPM, A minor)
  ch1: {
    bpm: 120,
    bass: [45, 45, null, 45, 48, 48, null, 45, 41, 41, null, 41, 43, 43, 47, 43],
    arp: [69, 64, 60, 64, 69, 64, 67, 64, 65, 60, 57, 60, 67, 62, 59, 62],
    kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    hat: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 1],
    bassWave: 'triangle',
    arpWave: 'sine',
    bassGain: 0.11,
    arpGain: 0.055,
  },
  // 第 2 章：工业传导工坊 重节奏切分电音 (130 BPM, D minor)
  ch2: {
    bpm: 130,
    bass: [38, null, 38, 41, 38, null, 45, null, 36, null, 36, 40, 34, null, 33, 36],
    arp: [62, null, 65, 69, null, 65, 62, 69, 60, null, 64, 67, 58, 62, 65, 69],
    kick: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
    hat: [1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1],
    bassWave: 'sawtooth',
    arpWave: 'square',
    bassGain: 0.065,
    arpGain: 0.035,
  },
  // 第 3 章：极限反应堆 高压 142 BPM 赛博过载电音 (E minor)
  ch3: {
    bpm: 142,
    bass: [40, 40, 43, 40, 45, 40, 47, 45, 40, 40, 48, 47, 43, 45, 47, 43],
    arp: [64, 67, 71, 76, 71, 67, 64, 71, 67, 71, 74, 79, 76, 74, 71, 67],
    kick: [1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 0, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0],
    hat: [1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1],
    bassWave: 'sawtooth',
    arpWave: 'triangle',
    bassGain: 0.072,
    arpGain: 0.052,
  },
  // 无尽极限模式：146 BPM 极速反应堆赛博冲刺 (F# minor)
  endless: {
    bpm: 146,
    bass: [42, 42, 45, 42, 49, 47, 45, 42, 38, 38, 40, 42, 45, 47, 49, 47],
    arp: [66, 69, 73, 78, 73, 69, 73, 76, 62, 66, 69, 74, 73, 71, 69, 66],
    kick: [1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1],
    hat: [1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1],
    bassWave: 'sawtooth',
    arpWave: 'triangle',
    bassGain: 0.072,
    arpGain: 0.052,
  },
};

/**
 * 纯 Web Audio API 动态音效 + 多章节程序化电子 BGM 合成器（零外部音频依赖）
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;
  private bgmMuted: boolean = false;
  private noiseBuffer: AudioBuffer | null = null;

  // BGM 步进音序器状态
  private currentTheme: BgmTheme | null = null;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private nextStepTime = 0;
  private bgmMasterGain: GainNode | null = null;
  private bgmDucked = false;

  constructor() {
    if (typeof window !== 'undefined') {
      const save = loadSaveData();
      this.muted = save.muted;
      this.bgmMuted = save.bgmMuted;

      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.pauseScheduler();
        } else if (this.currentTheme && !this.bgmMuted) {
          this.startScheduler();
        }
      });
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isBgmMuted(): boolean {
    return this.bgmMuted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    setMutedPreference(this.muted);
    if (!this.muted) {
      this.unlock();
      this.playUiClick();
    }
    return this.muted;
  }

  public toggleBgm(): boolean {
    this.bgmMuted = !this.bgmMuted;
    setBgmMutedPreference(this.bgmMuted);
    if (this.bgmMuted) {
      this.pauseScheduler();
    } else {
      this.unlock();
      if (this.currentTheme) {
        this.startScheduler();
      }
      this.playUiClick();
    }
    return this.bgmMuted;
  }

  public playBgm(theme: BgmTheme): void {
    if (this.currentTheme === theme && this.bgmTimer !== null) {
      return;
    }
    this.currentTheme = theme;
    this.bgmStep = 0;
    if (!this.bgmMuted) {
      this.startScheduler();
    }
  }

  public playChapterBgm(chapter: number): void {
    if (chapter === 2) this.playBgm('ch2');
    else if (chapter === 3) this.playBgm('ch3');
    else this.playBgm('ch1');
  }

  public stopBgm(): void {
    this.currentTheme = null;
    this.pauseScheduler();
  }

  public setBgmDucked(ducked: boolean): void {
    this.bgmDucked = ducked;
    if (this.bgmMasterGain && this.ctx) {
      this.bgmMasterGain.gain.setTargetAtTime(ducked ? 0.35 : 1.0, this.ctx.currentTime, 0.08);
    }
  }

  /** 移动端轻微触感震动反馈（不支持时静默忽略） */
  public vibrate(pattern: number | number[]): void {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // 忽略受限浏览器异常
      }
    }
  }

  /** 首次用户交互后调用以解锁 AudioContext 并启动待播 BGM */
  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.bgmMasterGain = this.ctx.createGain();
      this.bgmMasterGain.gain.value = this.bgmDucked ? 0.35 : 1.0;
      this.bgmMasterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx
        .resume()
        .then(() => {
          if (this.currentTheme && !this.bgmMuted) {
            this.startScheduler();
          }
        })
        .catch(() => {
          // 浏览器策略阻止时等待下次交互
        });
    } else if (this.currentTheme && !this.bgmMuted && this.bgmTimer === null) {
      this.startScheduler();
    }
  }

  private startScheduler(): void {
    if (typeof window === 'undefined' || this.bgmMuted || !this.currentTheme) return;
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (this.bgmTimer !== null) return;

    this.nextStepTime = this.ctx.currentTime + 0.04;
    this.bgmTimer = window.setInterval(() => this.scheduleBgmSteps(), 55);
  }

  private pauseScheduler(): void {
    if (this.bgmTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private scheduleBgmSteps(): void {
    if (!this.ctx || !this.bgmMasterGain || !this.currentTheme || this.bgmMuted) return;
    if (this.ctx.state !== 'running') return;

    const spec = BGM_TRACKS[this.currentTheme];
    const stepDur = 60 / spec.bpm / 4; // 16 分音符步长
    const lookahead = 0.16;

    while (this.nextStepTime < this.ctx.currentTime + lookahead) {
      const idx = this.bgmStep % 16;
      const t = this.nextStepTime;

      const bassNote = spec.bass[idx];
      if (bassNote !== null) {
        this.scheduleSynthNote(
          t,
          midiToFreq(bassNote),
          spec.bassWave,
          spec.bassGain,
          stepDur * 1.4,
          680
        );
      }

      const arpNote = spec.arp[idx];
      if (arpNote !== null) {
        this.scheduleSynthNote(
          t,
          midiToFreq(arpNote),
          spec.arpWave,
          spec.arpGain,
          stepDur * 0.9,
          2600
        );
      }

      if (spec.kick[idx]) {
        this.scheduleKick(t, 0.13);
      }
      if (spec.snare[idx]) {
        this.scheduleSnare(t, 0.055);
      }
      if (spec.hat[idx]) {
        this.scheduleHat(t, 0.028);
      }

      this.nextStepTime += stepDur;
      this.bgmStep = (this.bgmStep + 1) % 64;
    }
  }

  private scheduleSynthNote(
    time: number,
    freq: number,
    wave: OscillatorType,
    volume: number,
    duration: number,
    cutoffHz: number
  ): void {
    if (!this.ctx || !this.bgmMasterGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = wave;
    osc.frequency.setValueAtTime(freq, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, time);

    gain.gain.setValueAtTime(0.0008, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, time + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.bgmMasterGain);

    osc.start(time);
    osc.stop(time + duration + 0.02);
  }

  private scheduleKick(time: number, volume: number): void {
    if (!this.ctx || !this.bgmMasterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);

    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.13);

    osc.connect(gain);
    gain.connect(this.bgmMasterGain);
    osc.start(time);
    osc.stop(time + 0.14);
  }

  private scheduleSnare(time: number, volume: number): void {
    if (!this.ctx || !this.bgmMasterGain) return;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(this.ctx);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1750, time);
    filter.Q.setValueAtTime(1.1, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.1);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.bgmMasterGain);
    noise.start(time);
    noise.stop(time + 0.11);
  }

  private scheduleHat(time: number, volume: number): void {
    if (!this.ctx || !this.bgmMasterGain) return;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(this.ctx);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(6500, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.04);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.bgmMasterGain);
    noise.start(time);
    noise.stop(time + 0.045);
  }

  private getReadyContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      this.unlock();
    }
    if (!this.ctx || this.ctx.state === 'suspended') return null;
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 0.4);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  /** 重力翻转音效：根据翻转方向呈现上升/下降磁力扫频 */
  public playFlip(newGravityDir: 1 | -1): void {
    this.vibrate(10);
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const gain = ctx.createGain();

    const startFreq = newGravityDir === -1 ? 230 : 540;
    const endFreq = newGravityDir === -1 ? 680 : 210;

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.12);

    sub.type = 'sine';
    sub.frequency.setValueAtTime(startFreq * 0.5, now);
    sub.frequency.exponentialRampToValueAtTime(endFreq * 0.5, now + 0.12);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(gain);
    sub.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    sub.start(now);
    osc.stop(now + 0.16);
    sub.stop(now + 0.16);

    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(newGravityDir === -1 ? 1800 : 1200, now);
    filter.Q.setValueAtTime(2.4, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.06, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.08);
  }

  /** 拾取能量核心音效：清脆的双音霓虹和弦 */
  public playCore(collectedCount = 1): void {
    this.vibrate(14);
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const baseFreqs = [659.25, 783.99, 987.77]; // E5, G5, B5
    const f1 = baseFreqs[Math.min(Math.max((collectedCount - 1) % 3, 0), 2)];
    const f2 = f1 * 1.5;

    [f1, f2].forEach((freq, idx) => {
      const t = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.15, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  /** 机关/开关触发音效 */
  public playSwitch(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.setValueAtTime(540, now + 0.05);

    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  /** 死亡爆裂音效：电子短路噪波 + 急速下坠低频 */
  public playDeath(): void {
    this.vibrate([22, 18, 28]);
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.24);

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.27);

    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, now);
    filter.frequency.exponentialRampToValueAtTime(280, now + 0.22);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.22, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.25);
  }

  /** 过关音效：明亮的科幻上升琶音 */
  public playClear(): void {
    this.vibrate([15, 30, 25]);
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const t = now + i * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  /** 脆弱地板碎裂音效：高频脆裂噪波 + 晶格下坠音 */
  public playShatter(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.14);

    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);

    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(2200, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.12, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.13);
  }

  /** 空间传送门折跃音效：双频空间折叠脉冲 */
  public playPortal(): void {
    this.vibrate(16);
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(280, now);
    osc1.frequency.exponentialRampToValueAtTime(1120, now + 0.09);
    osc1.frequency.exponentialRampToValueAtTime(420, now + 0.22);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(560, now);
    osc2.frequency.exponentialRampToValueAtTime(1680, now + 0.11);
    osc2.frequency.exponentialRampToValueAtTime(620, now + 0.22);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.15, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.25);
    osc2.stop(now + 0.25);
  }

  /** 空中充能环拾取音效：清亮上升电弧充能音 */
  public playFluxCharge(): void {
    this.vibrate(15);
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    [587.33, 880, 1174.66].forEach((freq, idx) => {
      const t = now + idx * 0.035;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.13, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  /** UI 交互轻响 */
  public playUiClick(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(1020, now + 0.04);

    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }
}

export const soundEngine = new SoundEngine();
