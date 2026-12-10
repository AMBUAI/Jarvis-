export interface HudAudioTrack {
  id: string;
  title: string;
  subtitle: string;
  kind: 'synth' | 'file';
  baseFreq?: number;
  harmonicFreq?: number;
  objectUrl?: string;
}

export interface HudAudioState {
  isPlaying: boolean;
  currentTrack: HudAudioTrack;
  trackIndex: number;
  tracks: HudAudioTrack[];
  volume: number;
}

const DEFAULT_SYNTH_TRACKS: HudAudioTrack[] = [
  {
    id: 'stark_arc_core',
    title: 'Arc Reactor Resonance',
    subtitle: '432 Hz Lab Ambient',
    kind: 'synth',
    baseFreq: 108,
    harmonicFreq: 216,
  },
  {
    id: 'stark_orbital',
    title: 'Orbital Telemetry Drone',
    subtitle: 'Deep Space Focus',
    kind: 'synth',
    baseFreq: 96,
    harmonicFreq: 144,
  },
  {
    id: 'stark_workshop',
    title: 'Mark Armor Calibration',
    subtitle: 'Workshop Harmonic',
    kind: 'synth',
    baseFreq: 128,
    harmonicFreq: 192,
  },
];

type StateListener = (state: HudAudioState) => void;
type SpectrumListener = (level: number, bands: number[]) => void;

class HudAudioPlayerService {
  private tracks: HudAudioTrack[] = [...DEFAULT_SYNTH_TRACKS];
  private trackIndex = 0;
  private isPlaying = false;
  private volume = 0.35;

  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;
  private oscA: OscillatorNode | null = null;
  private oscB: OscillatorNode | null = null;
  private lfo: OscillatorNode | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;
  private rafId: number | null = null;

  private stateListeners = new Set<StateListener>();
  private spectrumListeners = new Set<SpectrumListener>();

  private ensureGraph(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 64;
      this.analyser.smoothingTimeConstant = 0.78;
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  private emitState() {
    const snap = this.getState();
    for (const cb of this.stateListeners) cb(snap);
  }

  private startSpectrumPump() {
    if (this.rafId !== null || !this.analyser) return;
    const freqData = new Uint8Array(this.analyser.frequencyBinCount);

    const loop = () => {
      if (!this.isPlaying || !this.analyser) {
        this.rafId = null;
        for (const cb of this.spectrumListeners) {
          cb(0, Array.from({ length: 16 }, () => 0));
        }
        return;
      }
      this.analyser.getByteFrequencyData(freqData);
      const bands: number[] = [];
      let sum = 0;
      const step = Math.max(1, Math.floor(freqData.length / 16));
      for (let i = 0; i < 16; i++) {
        const val = (freqData[Math.min(freqData.length - 1, i * step)] || 0) / 255;
        bands.push(val);
        sum += val;
      }
      const avg = sum / 16;
      for (const cb of this.spectrumListeners) cb(avg, bands);
      this.rafId = requestAnimationFrame(loop);
    };

    this.rafId = requestAnimationFrame(loop);
  }

  private stopActiveGenerators() {
    if (this.oscA) {
      try {
        this.oscA.stop();
        this.oscA.disconnect();
      } catch {
        // Ignore
      }
      this.oscA = null;
    }
    if (this.oscB) {
      try {
        this.oscB.stop();
        this.oscB.disconnect();
      } catch {
        // Ignore
      }
      this.oscB = null;
    }
    if (this.lfo) {
      try {
        this.lfo.stop();
        this.lfo.disconnect();
      } catch {
        // Ignore
      }
      this.lfo = null;
    }
    if (this.audioEl) {
      this.audioEl.pause();
    }
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  getState(): HudAudioState {
    return {
      isPlaying: this.isPlaying,
      currentTrack: this.tracks[this.trackIndex] || this.tracks[0],
      trackIndex: this.trackIndex,
      tracks: this.tracks,
      volume: this.volume,
    };
  }

  subscribeState(cb: StateListener): () => void {
    this.stateListeners.add(cb);
    cb(this.getState());
    return () => this.stateListeners.delete(cb);
  }

  subscribeSpectrum(cb: SpectrumListener): () => void {
    this.spectrumListeners.add(cb);
    return () => this.spectrumListeners.delete(cb);
  }

  play(): void {
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain) return;
    this.stopActiveGenerators();

    const track = this.tracks[this.trackIndex] || this.tracks[0];
    this.masterGain.gain.setValueAtTime(this.volume, ctx.currentTime);

    if (track.kind === 'file' && track.objectUrl) {
      if (!this.audioEl) {
        this.audioEl = new Audio();
        this.audioEl.crossOrigin = 'anonymous';
        this.audioEl.addEventListener('ended', () => this.next());
      }
      this.audioEl.src = track.objectUrl;
      if (!this.mediaSource) {
        this.mediaSource = ctx.createMediaElementSource(this.audioEl);
        this.mediaSource.connect(this.masterGain);
      }
      void this.audioEl.play().catch(() => {
        this.isPlaying = false;
        this.emitState();
      });
    } else {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 540;

      const oscA = ctx.createOscillator();
      oscA.type = 'sine';
      oscA.frequency.value = track.baseFreq || 108;

      const oscB = ctx.createOscillator();
      oscB.type = 'triangle';
      oscB.frequency.value = track.harmonicFreq || 216;

      const subGain = ctx.createGain();
      subGain.gain.value = 0.16;

      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.28;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 180;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      oscA.connect(subGain);
      oscB.connect(subGain);
      subGain.connect(filter);
      filter.connect(this.masterGain);

      oscA.start();
      oscB.start();
      lfo.start();
      this.oscA = oscA;
      this.oscB = oscB;
      this.lfo = lfo;
    }

    this.isPlaying = true;
    this.startSpectrumPump();
    this.emitState();
  }

  pause(): void {
    this.stopActiveGenerators();
    this.isPlaying = false;
    for (const cb of this.spectrumListeners) {
      cb(0, Array.from({ length: 16 }, () => 0));
    }
    this.emitState();
  }

  toggle(): void {
    if (this.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  next(): void {
    this.trackIndex = (this.trackIndex + 1) % this.tracks.length;
    if (this.isPlaying) {
      this.play();
    } else {
      this.emitState();
    }
  }

  prev(): void {
    this.trackIndex =
      (this.trackIndex - 1 + this.tracks.length) % this.tracks.length;
    if (this.isPlaying) {
      this.play();
    } else {
      this.emitState();
    }
  }

  setVolume(nextVol: number): void {
    this.volume = Math.max(0, Math.min(1, nextVol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    }
    this.emitState();
  }

  loadLocalFiles(fileList: FileList | null): void {
    if (!fileList || fileList.length === 0) return;
    const added: HudAudioTrack[] = [];
    for (let i = 0; i < fileList.length; i++) {
      const f = fileList[i];
      if (!f.type.startsWith('audio/')) continue;
      added.push({
        id: `local_${Date.now()}_${i}`,
        title: f.name.replace(/\.[^.]+$/, ''),
        subtitle: 'Local Audio File',
        kind: 'file',
        objectUrl: URL.createObjectURL(f),
      });
    }
    if (added.length === 0) return;
    const startIdx = this.tracks.length;
    this.tracks = [...this.tracks, ...added];
    this.trackIndex = startIdx;
    this.play();
  }

  dispose(): void {
    this.pause();
    for (const track of this.tracks) {
      if (track.kind === 'file' && track.objectUrl) {
        URL.revokeObjectURL(track.objectUrl);
      }
    }
    this.tracks = [...DEFAULT_SYNTH_TRACKS];
    this.trackIndex = 0;
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
  }
}

export const hudAudioPlayer = new HudAudioPlayerService();
