import React, { useState } from 'react';
import { Disc3, Maximize2, Minimize2, Music, Search, Sparkles, Youtube } from 'lucide-react';

export interface FrankoTrack {
  id: string;
  title: string;
  artist: string;
  youtubeId: string;
}

export const FRANKO_TRACKS: FrankoTrack[] = [
  {
    id: 'better-days',
    title: 'Better Days',
    artist: 'Franco (Franko of the Philippines)',
    youtubeId: 'tOQdSdur9kY',
  },
  {
    id: 'song-for-the-suspect',
    title: 'Song for the Suspect',
    artist: 'Franco (Franko of the Philippines)',
    youtubeId: 'zqRVdXwPjss',
  },
  {
    id: 'castaway',
    title: 'Castaway',
    artist: 'Franco (Franko of the Philippines)',
    youtubeId: 'p-Ogwt1Zk7k',
  },
];

export const FrankoMusicPlayer: React.FC = () => {
  const [selectedTrack, setSelectedTrack] = useState<FrankoTrack>(FRANKO_TRACKS[0]);
  const [isMinimized, setIsMinimized] = useState(false);
  const [customSearch, setCustomSearch] = useState('');
  const [activeVideoId, setActiveVideoId] = useState(FRANKO_TRACKS[0].youtubeId);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customSearch.trim()) return;
    const q = customSearch.toLowerCase();
    if (q.includes('better days') || q.includes('days')) {
      setActiveVideoId('tOQdSdur9kY');
      setSelectedTrack(FRANKO_TRACKS[0]);
    } else if (q.includes('suspect') || q.includes('song')) {
      setActiveVideoId('zqRVdXwPjss');
      setSelectedTrack(FRANKO_TRACKS[1]);
    } else if (q.includes('castaway')) {
      setActiveVideoId('p-Ogwt1Zk7k');
      setSelectedTrack(FRANKO_TRACKS[2]);
    } else {
      setActiveVideoId('tOQdSdur9kY');
    }
  };

  return (
    <div className="fixed bottom-4 left-4 z-[99] select-none font-sans">
      {isMinimized ? (
        <button
          type="button"
          onClick={() => setIsMinimized(false)}
          className="group flex items-center gap-2.5 rounded-full border border-[var(--ramti-border)] bg-[var(--ramti-surface)] px-4 py-2.5 shadow-2xl shadow-black/60 hover:border-[var(--ramti-primary)] transition-all"
          title="Open Franko Music Player"
        >
          <div className="relative flex items-center justify-center h-8 w-8 rounded-full bg-gradient-to-tr from-[var(--ramti-primary)] to-[var(--ramti-secondary)] text-white shadow-md animate-spin-slow">
            <Disc3 className="h-4 w-4" />
          </div>
          <div className="text-left">
            <div className="text-[11px] font-mono-nums font-semibold text-[var(--ramti-secondary)] uppercase tracking-wider">
              Franko Soundtrack
            </div>
            <div className="text-xs font-medium text-[var(--ramti-text)] truncate max-w-[140px]">
              {selectedTrack.title}
            </div>
          </div>
          <span className="flex h-2 w-2 rounded-full bg-emerald-500 animate-ping" />
        </button>
      ) : (
        <div className="w-84 rounded-2xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)]/95 p-4 shadow-2xl shadow-black/80 backdrop-blur-md space-y-3.5">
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
                  Reggae-Rock Official Player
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

          {/* Track Selection Buttons */}
          <div className="flex flex-wrap gap-1.5">
            {FRANKO_TRACKS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSelectedTrack(t);
                  setActiveVideoId(t.youtubeId);
                }}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  selectedTrack.id === t.id
                    ? 'bg-[var(--ramti-primary)] text-white'
                    : 'bg-[var(--ramti-bg)] text-[var(--ramti-muted)] hover:text-[var(--ramti-text)] border border-[var(--ramti-border)]'
                }`}
              >
                {t.title}
              </button>
            ))}
          </div>

          {/* Search Bar */}
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="h-3.5 w-3.5 text-[var(--ramti-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={customSearch}
                onChange={(e) => setCustomSearch(e.target.value)}
                placeholder="Search track (Better Days, Suspect)…"
                className="w-full rounded-lg border border-[var(--ramti-border)] bg-[var(--ramti-bg)] pl-8 pr-3 py-1.5 text-xs text-[var(--ramti-text)] placeholder:text-[var(--ramti-muted)] focus:border-[var(--ramti-primary)] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-[var(--ramti-primary)] px-3 py-1.5 text-xs font-semibold text-white shadow hover:opacity-90 shrink-0"
            >
              Play
            </button>
          </form>

          {/* YouTube Player iframe */}
          <div className="rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-bg)] overflow-hidden relative">
            <iframe
              title={`Franko - ${selectedTrack.title}`}
              src={`https://www.youtube.com/embed/${activeVideoId}?autoplay=1&enablejsapi=1`}
              className="w-full h-40 border-0"
              allow="autoplay; encrypted-media; picture-in-picture"
            />
          </div>

          <div className="text-[10px] text-center text-[var(--ramti-muted)] font-mono-nums">
            Now Playing: <span className="text-[var(--ramti-text)] font-semibold">{selectedTrack.title} — {selectedTrack.artist}</span>
          </div>
        </div>
      )}
    </div>
  );
};
