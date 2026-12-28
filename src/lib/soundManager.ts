export type SoundCategory = 'interface' | 'system' | 'showcase' | 'ambience';

export type SoundCueId =
  | 'click'
  | 'diagnostic-click'
  | 'nav'
  | 'menu-open'
  | 'menu-close'
  | 'card-hover'
  | 'success'
  | 'remap-success'
  | 'notify'
  | 'publish'
  | 'error'
  | 'threshold-alert'
  | 'activate'
  | 'transition';

export interface SoundPreferences {
  enabled: boolean;
  masterVolume: number; // 0 - 1
  interfaceSounds: boolean;
  systemSounds: boolean;
  showcaseSounds: boolean;
  ambience: boolean;
}

const STORAGE_KEY = 'ramti_sound_prefs_v1';

export const DEFAULT_SOUND_PREFS: SoundPreferences = {
  enabled: false, // STRICTLY OFF by default until visitor enables
  masterVolume: 0.35,
  interfaceSounds: true,
  systemSounds: true,
  showcaseSounds: true,
  ambience: false,
};

export function loadSoundPreferences(): SoundPreferences {
  if (typeof window === 'undefined') return { ...DEFAULT_SOUND_PREFS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SOUND_PREFS };
    const parsed = JSON.parse(raw) as Partial<SoundPreferences>;
    return {
      enabled: Boolean(parsed.enabled),
      masterVolume:
        typeof parsed.masterVolume === 'number' && Number.isFinite(parsed.masterVolume)
          ? Math.min(1, Math.max(0, parsed.masterVolume))
          : DEFAULT_SOUND_PREFS.masterVolume,
      interfaceSounds: parsed.interfaceSounds !== false,
      systemSounds: parsed.systemSounds !== false,
      showcaseSounds: parsed.showcaseSounds !== false,
      ambience: Boolean(parsed.ambience),
    };
  } catch {
    return { ...DEFAULT_SOUND_PREFS };
  }
}

export function saveSoundPreferences(prefs: SoundPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function getCueCategory(cue: SoundCueId): Exclude<SoundCategory, 'ambience'> {
  switch (cue) {
    case 'click':
    case 'diagnostic-click':
    case 'nav':
    case 'menu-open':
    case 'menu-close':
    case 'card-hover':
      return 'interface';
    case 'success':
    case 'remap-success':
    case 'notify':
    case 'publish':
    case 'error':
    case 'threshold-alert':
      return 'system';
    case 'activate':
    case 'transition':
      return 'showcase';
  }
}

class RamtiSoundEngine {
  private ctx: AudioContext | null = null;
  private ambienceNodes: { osc1: OscillatorNode; osc2: OscillatorNode; gain: GainNode } | null = null;
  private lastPlayedAt = new Map<string, number>();

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private isThrottled(cue: SoundCueId, minGapMs = 70): boolean {
    const now = performance.now();
    const prev = this.lastPlayedAt.get(cue) ?? 0;
    if (now - prev < minGapMs) return true;
    this.lastPlayedAt.set(cue, now);
    return false;
  }

  play(cue: SoundCueId, prefs: SoundPreferences, force = false): void {
    if (!force) {
      if (!prefs.enabled || prefs.masterVolume <= 0.01) return;
      const cat = getCueCategory(cue);
      if (cat === 'interface' && !prefs.interfaceSounds) return;
      if (cat === 'system' && !prefs.systemSounds) return;
      if (cat === 'showcase' && !prefs.showcaseSounds) return;
    }
    const minGap = cue === 'threshold-alert' ? 1500 : cue === 'card-hover' ? 140 : 60;
    if (!force && this.isThrottled(cue, minGap)) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const vol = Math.min(0.42, Math.max(0.02, (force ? Math.max(0.35, prefs.masterVolume) : prefs.masterVolume) * 0.36));

    const playTone = (
      type: OscillatorType,
      freqStart: number,
      freqEnd: number,
      duration: number,
      delay = 0,
      gainScale = 1,
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now + delay);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + delay + duration);

      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.linearRampToValueAtTime(vol * gainScale, now + delay + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + duration + 0.02);
    };

    switch (cue) {
      case 'click':
        playTone('sine', 920, 480, 0.055, 0, 0.55);
        break;
      case 'diagnostic-click':
        playTone('sine', 800, 1200, 0.05, 0, 0.42);
        break;
      case 'nav':
        playTone('triangle', 640, 880, 0.08, 0, 0.5);
        break;
      case 'menu-open':
        playTone('sine', 380, 720, 0.12, 0, 0.48);
        break;
      case 'menu-close':
        playTone('sine', 680, 340, 0.1, 0, 0.42);
        break;
      case 'card-hover':
        playTone('sine', 1180, 1340, 0.038, 0, 0.2);
        break;
      case 'success':
        playTone('sine', 523.25, 523.25, 0.11, 0, 0.6);
        playTone('sine', 659.25, 659.25, 0.13, 0.08, 0.65);
        playTone('triangle', 783.99, 783.99, 0.22, 0.16, 0.55);
        break;
      case 'remap-success':
        playTone('triangle', 523.25, 523.25, 0.16, 0, 0.58);
        playTone('sine', 659.25, 659.25, 0.28, 0.12, 0.62);
        break;
      case 'notify':
        playTone('sine', 880, 1046.5, 0.14, 0, 0.52);
        break;
      case 'publish':
        playTone('triangle', 392, 587.33, 0.16, 0, 0.55);
        playTone('sine', 587.33, 880, 0.24, 0.11, 0.62);
        playTone('sine', 1046.5, 1174.6, 0.34, 0.22, 0.48);
        break;
      case 'error':
        playTone('sawtooth', 220, 145, 0.16, 0, 0.4);
        playTone('sawtooth', 175, 115, 0.2, 0.12, 0.38);
        break;
      case 'threshold-alert':
        playTone('triangle', 932.33, 880, 0.09, 0, 0.46);
        playTone('triangle', 1046.5, 987.77, 0.11, 0.12, 0.44);
        break;
      case 'activate':
        playTone('triangle', 260, 780, 0.22, 0, 0.55);
        playTone('sine', 520, 1040, 0.28, 0.06, 0.4);
        break;
      case 'transition':
        playTone('sine', 180, 420, 0.24, 0, 0.35);
        playTone('triangle', 320, 640, 0.2, 0.05, 0.24);
        break;
    }
  }

  syncAmbience(active: boolean, volume: number): void {
    if (!active || volume <= 0.01) {
      this.stopAmbience();
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;

    const targetGain = Math.min(0.035, volume * 0.05);
    if (this.ambienceNodes) {
      this.ambienceNodes.gain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.2);
      return;
    }

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(58, ctx.currentTime);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(116.5, ctx.currentTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(210, ctx.currentTime);

    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.35);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc1.start();
    osc2.start();
    this.ambienceNodes = { osc1, osc2, gain };
  }

  stopAmbience(): void {
    if (!this.ambienceNodes || !this.ctx) return;
    const { osc1, osc2, gain } = this.ambienceNodes;
    try {
      gain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.12);
      setTimeout(() => {
        try {
          osc1.stop();
          osc2.stop();
          osc1.disconnect();
          osc2.disconnect();
          gain.disconnect();
        } catch {
          // Already stopped
        }
      }, 300);
    } catch {
      // Ignore cleanup errors
    }
    this.ambienceNodes = null;
  }
}

export const soundEngine = new RamtiSoundEngine();
