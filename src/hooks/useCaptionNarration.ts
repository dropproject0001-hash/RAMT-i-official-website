import { useCallback, useEffect, useRef, useState } from 'react';

export type NarrationVoiceId = 'Kore' | 'Charon' | 'Zephyr';
export type NarrationStatus = 'idle' | 'loading' | 'playing' | 'error';

export const NARRATION_VOICES: ReadonlyArray<{ id: NarrationVoiceId; label: string }> = [
  { id: 'Kore', label: 'Clear Guide' },
  { id: 'Charon', label: 'Technical Narrator' },
  { id: 'Zephyr', label: 'Warm Host' },
];

const VOICE_STORAGE_KEY = 'ramti_narration_voice_v1';
const AUTO_STORAGE_KEY = 'ramti_narration_auto_v1';
const CLIENT_CACHE_MAX = 30;

function readStoredVoice(): NarrationVoiceId {
  if (typeof window === 'undefined') return 'Kore';
  try {
    const val = window.localStorage.getItem(VOICE_STORAGE_KEY);
    if (val === 'Kore' || val === 'Charon' || val === 'Zephyr') return val;
    return 'Kore';
  } catch {
    return 'Kore';
  }
}

function readStoredAuto(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(AUTO_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function base64ToAudioBlobUrl(base64: string, mimeType: string): string {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'audio/wav' });
  return URL.createObjectURL(blob);
}

export function useCaptionNarration() {
  const [status, setStatus] = useState<NarrationStatus>('idle');
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [voiceId, setVoiceIdState] = useState<NarrationVoiceId>(readStoredVoice);
  const [autoNarrate, setAutoNarrateState] = useState<boolean>(readStoredAuto);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const cacheRef = useRef<Map<string, string>>(new Map());
  const mountedRef = useRef(true);

  const stop = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.src = '';
      audioRef.current = null;
    }
    if (mountedRef.current) {
      setStatus('idle');
      setActiveKey(null);
      setErrorMessage(null);
    }
  }, []);

  const setVoiceId = useCallback(
    (next: NarrationVoiceId) => {
      stop();
      setVoiceIdState(next);
      try {
        window.localStorage.setItem(VOICE_STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
    },
    [stop],
  );

  const setAutoNarrate = useCallback((next: boolean) => {
    setAutoNarrateState(next);
    try {
      window.localStorage.setItem(AUTO_STORAGE_KEY, next ? 'true' : 'false');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const setCachedUrl = useCallback((cacheKey: string, url: string) => {
    const cache = cacheRef.current;
    if (cache.has(cacheKey)) {
      cache.delete(cacheKey);
    }
    cache.set(cacheKey, url);
    if (cache.size > CLIENT_CACHE_MAX) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey) {
        const oldestUrl = cache.get(oldestKey);
        if (oldestUrl) URL.revokeObjectURL(oldestUrl);
        cache.delete(oldestKey);
      }
    }
  }, []);

  const playUrl = useCallback((url: string, key: string) => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    const audio = new Audio(url);
    audioRef.current = audio;

    audio.onended = () => {
      if (!mountedRef.current) return;
      audioRef.current = null;
      setStatus('idle');
      setActiveKey(null);
    };

    audio.onerror = () => {
      if (!mountedRef.current) return;
      audioRef.current = null;
      setStatus('error');
      setErrorMessage('Audio playback failed on this browser.');
    };

    setActiveKey(key);
    setErrorMessage(null);
    setStatus('playing');

    audio.play().catch(() => {
      if (!mountedRef.current) return;
      audioRef.current = null;
      setStatus('error');
      setErrorMessage('Playback was blocked by browser audio settings. Tap Narrate again.');
    });
  }, []);

  const narrate = useCallback(
    async (key: string, rawText: string) => {
      const text = rawText.replace(/\s+/g, ' ').trim();
      if (text.length < 2) {
        setStatus('error');
        setActiveKey(key);
        setErrorMessage('No caption text available to narrate.');
        return;
      }

      // Clicking the active control while playing or loading stops narration
      if (activeKey === key && (status === 'playing' || status === 'loading')) {
        stop();
        return;
      }

      stop();

      const cacheKey = `${voiceId}::${text.toLowerCase()}`;
      const cachedUrl = cacheRef.current.get(cacheKey);
      if (cachedUrl) {
        playUrl(cachedUrl, key);
        return;
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setActiveKey(key);
      setErrorMessage(null);
      setStatus('loading');

      try {
        const resp = await fetch('/api/ai/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: text.slice(0, 1200), voice: voiceId }),
          signal: controller.signal,
        });

        const payload = (await resp.json().catch(() => ({}))) as {
          audioBase64?: string;
          mimeType?: string;
          error?: string;
        };

        if (controller.signal.aborted) return;

        if (!resp.ok || !payload.audioBase64) {
          throw new Error(payload.error || `Narration failed (${resp.status}).`);
        }

        const objectUrl = base64ToAudioBlobUrl(payload.audioBase64, payload.mimeType || 'audio/wav');
        setCachedUrl(cacheKey, objectUrl);
        abortRef.current = null;
        playUrl(objectUrl, key);
      } catch (err) {
        if (controller.signal.aborted) return;
        abortRef.current = null;
        if (mountedRef.current) {
          setStatus('error');
          setActiveKey(key);
          setErrorMessage(
            err instanceof Error ? err.message : 'Unable to generate audio narration right now.',
          );
        }
      }
    },
    [activeKey, status, voiceId, stop, playUrl, setCachedUrl],
  );

  useEffect(() => {
    mountedRef.current = true;
    const cache = cacheRef.current;
    return () => {
      mountedRef.current = false;
      if (abortRef.current) abortRef.current.abort();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
        audioRef.current = null;
      }
      for (const url of cache.values()) {
        URL.revokeObjectURL(url);
      }
      cache.clear();
    };
  }, []);

  return {
    status,
    activeKey,
    errorMessage,
    voiceId,
    autoNarrate,
    setVoiceId,
    setAutoNarrate,
    narrate,
    stop,
  };
}
