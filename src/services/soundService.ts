class SoundService {
  private ctx: AudioContext | null = null;

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(freqStart: number, freqEnd: number, durationSec: number, gainPeak = 0.06): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(freqEnd, now + durationSec);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  playMicEngage(enabled: boolean): void {
    if (!enabled) return;
    this.playTone(520, 880, 0.14, 0.055);
  }

  playMicRelease(enabled: boolean): void {
    if (!enabled) return;
    this.playTone(640, 380, 0.12, 0.04);
  }

  playActionConfirmed(enabled: boolean): void {
    if (!enabled) return;
    this.playTone(660, 990, 0.11, 0.045);
  }

  playReminderAlert(enabled: boolean): void {
    if (!enabled) return;
    this.playTone(740, 1110, 0.22, 0.07);
    setTimeout(() => this.playTone(880, 1320, 0.28, 0.06), 190);
  }
}

export const soundService = new SoundService();
