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
  const [isMinimized, setIsMinimized] = useState(true);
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
    <div className="fixed bottom-20 md:bottom-5 right-4 z-[99] select-none font-sans">
      {isMinimized ? (
        <button
          type="button"
          onClick={() => setIsMinimized(false)}
          data-testid="music-player-toggle"
          aria-label={`Open Franko Music Player — ${selectedTrack.title}`}
          className="group flex items-center gap-2.5 rounded-full border border-[var(--rule-strong)] bg-[var(--bg-alt)]/95 backdrop-blur-md p-1.5 sm:px-3.5 sm:py-2 shadow-lg shadow-black/15 hover:border-[var(--accent)] transition-all"
          title="Open Franko Music Player"
        >
          <div
            className="relative flex items-center justify-center h-8 w-8 sm:h-7 sm:w-7 rounded-full text-white shrink-0"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            <Disc3 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
          </div>
          <div className="hidden sm:block text-left pr-1">
            <div className="text-[10px] font-mono font-medium uppercase tracking-wider leading-tight" style={{ color: 'var(--ink-subtle)' }}>
              Soundtrack
            </div>
            <div className="text-xs font-medium truncate max-w-[120px] leading-tight" style={{ color: 'var(--ink)' }}>
              {selectedTrack.title}
            </div>
          </div>
        </button>
      ) : (
        <div
          className="w-[320px] max-w-[calc(100vw-2rem)] rounded-2xl border p-4 shadow-2xl shadow-black/30 backdrop-blur-md space-y-3.5"
          style={{
            borderColor: 'var(--rule-strong)',
            backgroundColor: 'var(--bg-alt)',
            color: 'var(--ink)',
          }}
        >
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div
                className="flex items-center justify-center h-7 w-7 rounded-lg"
                style={{ backgroundColor: 'color-mix(in srgb, var(--accent) 14%, transparent)', color: 'var(--accent)' }}
              >
                <Music className="h-3.5 w-3.5" />
              </div>
              <div>
                <div className="text-[10px] font-mono font-semibold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
                  Franko of the Philippines
                </div>
                <div className="text-xs font-semibold" style={{ color: 'var(--ink)' }}>
                  Reggae-Rock Official Player
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsMinimized(true)}
              className="p-1 rounded-md opacity-70 hover:opacity-100 transition-opacity"
              style={{ color: 'var(--ink)' }}
              title="Minimize Player"
              aria-label="Minimize Player"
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
                className="rounded-md px-2.5 py-1 text-xs font-medium transition-colors border"
                style={
                  selectedTrack.id === t.id
                    ? { backgroundColor: 'var(--accent)', borderColor: 'var(--accent)', color: '#ffffff' }
                    : { backgroundColor: 'var(--bg)', borderColor: 'var(--rule)', color: 'var(--ink-muted)' }
                }
              >
                {t.title}
              </button>
            ))}
          </div>

          {/* Search Bar */}
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--ink-subtle)' }} />
              <input
                type="text"
                value={customSearch}
                onChange={(e) => setCustomSearch(e.target.value)}
                placeholder="Search track (Better Days, Suspect)…"
                className="w-full rounded-lg border pl-8 pr-3 py-1.5 text-xs focus:outline-none"
                style={{
                  borderColor: 'var(--rule)',
                  backgroundColor: 'var(--bg)',
                  color: 'var(--ink)',
                }}
              />
            </div>
            <button
              type="submit"
              className="rounded-lg px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 shrink-0"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              Play
            </button>
          </form>

          {/* YouTube Player iframe */}
          <div className="rounded-xl border overflow-hidden relative" style={{ borderColor: 'var(--rule)', backgroundColor: '#0e0e0f' }}>
            <iframe
              title={`Franko - ${selectedTrack.title}`}
              src={`https://www.youtube.com/embed/${activeVideoId}?autoplay=1&enablejsapi=1`}
              className="w-full h-40 border-0"
              allow="autoplay; encrypted-media; picture-in-picture"
            />
          </div>

          <div className="text-[10px] text-center font-mono" style={{ color: 'var(--ink-muted)' }}>
            Now Playing: <span className="font-semibold" style={{ color: 'var(--ink)' }}>{selectedTrack.title} — {selectedTrack.artist}</span>
          </div>
        </div>
      )}
    </div>
  );
};
