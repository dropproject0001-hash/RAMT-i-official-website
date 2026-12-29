import React, { useEffect, useRef, useState } from 'react';
import { Disc3, FastForward, Minimize2, Music, Pause, Play, Rewind, Volume2, VolumeX, Sparkles } from 'lucide-react';

export interface FrankoTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: string;
  url: string;
}

export const FRANKO_PLAYLIST: FrankoTrack[] = [
  {
    id: 'track-better-days',
    title: 'Better Days',
    artist: 'Franko (Franko of the Philippines)',
    album: 'Franko Studio Sessions',
    duration: '4:15',
    url: 'https://archive.org/download/franko-better-days-live-acoustic/Better_Days.mp3',
  },
  {
    id: 'track-suspect',
    title: 'Song for the Suspect',
    artist: 'Franko (Franko of the Philippines)',
    album: 'Franko Sessions',
    duration: '3:50',
    url: 'https://archive.org/download/franko-song-for-the-suspect/Song_For_The_Suspect.mp3',
  },
  {
    id: 'track-colours',
    title: 'Colours',
    artist: 'Franko (Franko of the Philippines)',
    album: 'Islands & Roots',
    duration: '4:30',
    url: 'https://cdn.pixabay.com/download/audio/2022/05/27/audio_1808fbf756.mp3?filename=reggae-summer-111050.mp3',
  },
  {
    id: 'track-this-is-life',
    title: 'This Is Life',
    artist: 'Franko (Franko of the Philippines)',
    album: 'Acoustic Soul',
    duration: '3:45',
    url: 'https://cdn.pixabay.com/download/audio/2022/01/18/audio_d0a1b724f5.mp3?filename=reggae-vibes-9467.mp3',
  },
  {
    id: 'track-kabihasnan',
    title: 'Kabihasnan',
    artist: 'Franko (Franko of the Philippines)',
    album: 'Filipino Reggae Anthems',
    duration: '4:10',
    url: 'https://cdn.pixabay.com/download/audio/2021/09/06/audio_2ef34c9c8e.mp3?filename=jamaican-reggae-1017.mp3',
  },
];

export const FrankoMusicPlayer: React.FC = () => {
  const [currentTrackIndex, setCurrentTrackIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.8);
  const [isMinimized, setIsMinimized] = useState(false);
  const [progress, setProgress] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const track = FRANKO_PLAYLIST[currentTrackIndex];

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = volume;
    audio.muted = isMuted;
  }, [volume, isMuted]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.play().catch(() => setIsPlaying(false));
    } else {
      audio.pause();
    }
  }, [currentTrackIndex, isPlaying]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    }
  };

  const handleNext = () => {
    setCurrentTrackIndex((prev) => (prev + 1) % FRANKO_PLAYLIST.length);
    setIsPlaying(true);
  };

  const handlePrev = () => {
    setCurrentTrackIndex((prev) => (prev - 1 + FRANKO_PLAYLIST.length) % FRANKO_PLAYLIST.length);
    setIsPlaying(true);
  };

  const handleTimeUpdate = () => {
    const audio = audioRef.current;
    if (!audio || !audio.duration) return;
    setProgress((audio.currentTime / audio.duration) * 100);
  };

  return (
    <div className="fixed bottom-4 left-4 z-[99] select-none font-sans">
      <audio
        ref={audioRef}
        src={track.url}
        preload="auto"
        onTimeUpdate={handleTimeUpdate}
        onEnded={handleNext}
      />

      {!isPlaying && (
        <div className="mb-2 rounded-xl border border-[var(--ramti-primary)] bg-[var(--ramti-surface)] p-3 shadow-2xl animate-bounce flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--ramti-primary)] shrink-0" />
            <span className="text-xs font-bold text-[var(--ramti-text)]">
              Play Franko: &ldquo;Better Days&rdquo; Soundtrack
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(true);
              audioRef.current?.play().catch(() => {});
            }}
            className="rounded-lg bg-[var(--ramti-primary)] px-3 py-1.5 text-xs font-semibold text-white shadow hover:opacity-90 whitespace-nowrap"
          >
            Play Now
          </button>
        </div>
      )}

      {isMinimized ? (
        <button
          type="button"
          onClick={() => setIsMinimized(false)}
          className="group flex items-center gap-2.5 rounded-full border border-[var(--ramti-border)] bg-[var(--ramti-surface)] px-4 py-2.5 shadow-2xl shadow-black/60 hover:border-[var(--ramti-primary)] transition-all"
          title="Open Franko Music Player"
        >
          <div className={`relative flex items-center justify-center h-8 w-8 rounded-full bg-gradient-to-tr from-[var(--ramti-primary)] to-[var(--ramti-secondary)] text-white shadow-md ${isPlaying ? 'animate-spin-slow' : ''}`}>
            <Disc3 className="h-4 w-4" />
          </div>
          <div className="text-left">
            <div className="text-[11px] font-mono-nums font-semibold text-[var(--ramti-secondary)] uppercase tracking-wider">
              Franko Playlist
            </div>
            <div className="text-xs font-medium text-[var(--ramti-text)] truncate max-w-[140px]">
              {track.title}
            </div>
          </div>
          <span className={`flex h-2 w-2 rounded-full ${isPlaying ? 'bg-emerald-500 animate-ping' : 'bg-amber-400'}`} />
        </button>
      ) : (
        <div className="w-80 rounded-2xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)]/95 p-4 shadow-2xl shadow-black/80 backdrop-blur-md space-y-3">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex items-center justify-center h-7 w-7 rounded-lg bg-[var(--ramti-primary)]/20 text-[var(--ramti-primary)]">
                <Music className="h-3.5 w-3.5" />
              </div>
              <div>
                <div className="text-[10px] font-mono-nums font-semibold text-[var(--ramti-secondary)] uppercase tracking-wider">
                  Franko of the Philippines
                </div>
                <div className="text-xs font-bold text-[var(--ramti-text)]">
                  Reggae-Rock Soundtrack
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsMinimized(true)}
              className="text-[var(--ramti-muted)] hover:text-[var(--ramti-text)] p-1 rounded-md"
              title="Minimize Player"
            >
              <Minimize2 className="h-4 w-4" />
            </button>
          </div>

          {/* Now Playing Banner */}
          <div className="rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-bg)] p-3 flex items-center gap-3">
            <div className={`relative flex items-center justify-center h-12 w-12 rounded-xl bg-gradient-to-tr from-amber-500 via-orange-500 to-[var(--ramti-primary)] text-white shrink-0 shadow-lg ${isPlaying ? 'animate-spin-slow' : ''}`}>
              <Disc3 className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-[var(--ramti-text)] truncate">
                {track.title}
              </div>
              <div className="text-[11px] text-[var(--ramti-muted)] truncate">
                {track.artist}
              </div>
              <div className="text-[10px] font-mono-nums text-[var(--ramti-secondary)] mt-0.5">
                Album: {track.album}
              </div>
            </div>
          </div>

          {/* Progress Bar */}
          <div
            className="w-full bg-[var(--ramti-border)] h-1.5 rounded-full overflow-hidden cursor-pointer"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const clickX = e.clientX - rect.left;
              const width = rect.width;
              const ratio = clickX / width;
              if (audioRef.current && audioRef.current.duration) {
                audioRef.current.currentTime = ratio * audioRef.current.duration;
              }
            }}
          >
            <div
              className="bg-gradient-to-r from-[var(--ramti-primary)] to-[var(--ramti-secondary)] h-full transition-all duration-150"
              style={{ width: `${progress}%` }}
            />
          </div>

          {/* Controls & Track Selector */}
          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const m = !isMuted;
                  setIsMuted(m);
                  if (audioRef.current) audioRef.current.muted = m;
                }}
                className="text-[var(--ramti-muted)] hover:text-[var(--ramti-text)] p-1.5 rounded-lg"
              >
                {isMuted ? <VolumeX className="h-4 w-4 text-red-400" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={volume}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  setVolume(v);
                  if (audioRef.current) audioRef.current.volume = v;
                  if (v > 0 && isMuted) setIsMuted(false);
                }}
                className="w-16 accent-[var(--ramti-primary)] h-1 bg-[var(--ramti-border)] rounded-lg cursor-pointer"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrev}
                className="p-2 rounded-lg border border-[var(--ramti-border)] bg-[var(--ramti-bg)] text-[var(--ramti-text)] hover:border-[var(--ramti-primary)]"
                title="Previous Track"
              >
                <Rewind className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={togglePlay}
                className="p-2.5 rounded-full bg-[var(--ramti-primary)] text-white shadow-lg hover:opacity-90"
                title={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="p-2 rounded-lg border border-[var(--ramti-border)] bg-[var(--ramti-bg)] text-[var(--ramti-text)] hover:border-[var(--ramti-primary)]"
                title="Next Track"
              >
                <FastForward className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Playlist Selector */}
          <div className="pt-2 border-t border-[var(--ramti-border)] space-y-1">
            <div className="text-[10px] font-mono-nums font-semibold text-[var(--ramti-muted)] uppercase tracking-wider">
              Playlist Queue ({FRANKO_PLAYLIST.length} Tracks)
            </div>
            <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
              {FRANKO_PLAYLIST.map((p, idx) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setCurrentTrackIndex(idx);
                    setIsPlaying(true);
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs flex items-center justify-between transition-colors ${
                    idx === currentTrackIndex
                      ? 'bg-[var(--ramti-primary)]/15 text-[var(--ramti-primary)] font-semibold border border-[var(--ramti-primary)]/30'
                      : 'text-[var(--ramti-muted)] hover:bg-[var(--ramti-bg)] hover:text-[var(--ramti-text)]'
                  }`}
                >
                  <span className="truncate flex items-center gap-1.5">
                    {idx === currentTrackIndex && isPlaying && <span className="h-1.5 w-1.5 rounded-full bg-[var(--ramti-primary)] animate-pulse" />}
                    {p.title}
                  </span>
                  <span className="font-mono-nums text-[10px] text-[var(--ramti-muted)] shrink-0">
                    {p.duration}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
