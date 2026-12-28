import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  loadSoundPreferences,
  saveSoundPreferences,
  soundEngine,
  type SoundCueId,
  type SoundPreferences,
} from '../lib/soundManager';

interface SoundContextValue {
  prefs: SoundPreferences;
  setEnabled: (enabled: boolean) => void;
  setMasterVolume: (vol: number) => void;
  updatePrefs: (patch: Partial<SoundPreferences>) => void;
  playSound: (cue: SoundCueId) => void;
  previewSound: (cue: SoundCueId) => void;
}

const SoundContext = createContext<SoundContextValue>({
  prefs: {
    enabled: false,
    masterVolume: 0.35,
    interfaceSounds: true,
    systemSounds: true,
    showcaseSounds: true,
    ambience: false,
  },
  setEnabled: () => {},
  setMasterVolume: () => {},
  updatePrefs: () => {},
  playSound: () => {},
  previewSound: () => {},
});

export const SoundProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [prefs, setPrefs] = useState<SoundPreferences>(() => loadSoundPreferences());

  useEffect(() => {
    saveSoundPreferences(prefs);
    soundEngine.syncAmbience(prefs.enabled && prefs.ambience, prefs.masterVolume);
  }, [prefs]);

  useEffect(() => {
    return () => {
      soundEngine.stopAmbience();
    };
  }, []);

  const updatePrefs = useCallback((patch: Partial<SoundPreferences>) => {
    setPrefs((prev) => ({ ...prev, ...patch }));
  }, []);

  const setEnabled = useCallback((enabled: boolean) => {
    setPrefs((prev) => {
      const next = { ...prev, enabled };
      if (enabled) {
        soundEngine.play('activate', next, true);
      }
      return next;
    });
  }, []);

  const setMasterVolume = useCallback((vol: number) => {
    const safe = Math.min(1, Math.max(0, vol));
    setPrefs((prev) => ({ ...prev, masterVolume: safe }));
  }, []);

  const playSound = useCallback(
    (cue: SoundCueId) => {
      soundEngine.play(cue, prefs, false);
    },
    [prefs],
  );

  const previewSound = useCallback(
    (cue: SoundCueId) => {
      soundEngine.play(cue, prefs, true);
    },
    [prefs],
  );

  const value = useMemo<SoundContextValue>(
    () => ({
      prefs,
      setEnabled,
      setMasterVolume,
      updatePrefs,
      playSound,
      previewSound,
    }),
    [prefs, setEnabled, setMasterVolume, updatePrefs, playSound, previewSound],
  );

  return <SoundContext.Provider value={value}>{children}</SoundContext.Provider>;
};

export function useSound(): SoundContextValue {
  return useContext(SoundContext);
}
