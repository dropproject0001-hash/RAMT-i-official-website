import React, { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Bell, BookOpen, Download, Home, LayoutGrid, Mail, Moon, Search, Sun, Volume2, VolumeX, X } from 'lucide-react';
import { getPublicSiteSettings } from '../lib/repository';
import type { DocumentRecord, SiteSettingsRecord } from '../lib/types';
import { useVisualConfig } from '../contexts/VisualConfigContext';
import { useSound } from '../contexts/SoundContext';
import { useTheme } from '../contexts/ThemeContext';
import type { VisualSiteConfig } from '../lib/visualConfig';
import { OfflineIndicator } from './OfflineIndicator';
import { GlobalSearchModal } from './GlobalSearchModal';
import { DocumentViewerModal } from './DocumentViewerModal';
import { ExecutiveSubscriptionModal } from './ExecutiveSubscriptionModal';
import { DirectAppDownloadModal } from './DirectAppDownloadModal';
import { AppearanceDrawer } from './editorial/AppearanceDrawer';
import { SoftwareNotificationBell } from './SoftwareNotificationBell';
import { RamtiDualFlags } from './editorial/CountryFlags';

const OFFICIAL_SITE_URL = 'https://ramti-official-website.vercel.app/';

export interface PublicOutletContext {
  settings: SiteSettingsRecord | null;
  openSearch: (mode?: 'catalog' | 'ai') => void;
  openSubscription: () => void;
  openDirectInstaller: () => void;
  openAppearance: () => void;
}

const EDITORIAL_NAV_LINKS = [
  { label: 'Systems', to: '/#systems', isAnchor: true },
  { label: 'AutoSync', to: '/#telemetry', isAnchor: true },
  { label: 'Projects', to: '/projects', isAnchor: false },
  { label: 'Gallery', to: '/gallery', isAnchor: false },
  { label: 'Updates', to: '/updates', isAnchor: false },
] as const;

export const PublicHeaderBar: React.FC<{
  visualConfig: VisualSiteConfig;
  isPreview?: boolean;
  mobileOpen?: boolean;
  onToggleMobile?: () => void;
  onOpenSearch?: (mode?: 'catalog' | 'ai') => void;
  onOpenAppearance?: () => void;
  onOpenSubscription?: () => void;
  onOpenDirectInstaller?: () => void;
  isLight?: boolean;
  onToggleTheme?: () => void;
  gridEffectEnabled?: boolean;
  onToggleGridEffect?: () => void;
}> = ({
  isPreview = false,
  mobileOpen = false,
  onToggleMobile,
  onOpenSearch,
  onOpenAppearance,
  onOpenSubscription,
  onOpenDirectInstaller,
  onToggleTheme: onToggleThemeProp,
}) => {
  const location = useLocation();
  const { isLight, toggleTheme } = useTheme();
  const handleToggleTheme = onToggleThemeProp ?? toggleTheme;
  const { prefs: soundPrefs, setEnabled: setSoundEnabled } = useSound();
  const [scrolled, setScrolled] = useState(false);

  const isHomeRoute = !isPreview && location.pathname === '/';
  const useOverlayLightText = isHomeRoute && !scrolled && !mobileOpen;

  useEffect(() => {
    if (isPreview) {
      setScrolled(true);
      return;
    }
    const onScroll = () => setScrolled(window.scrollY > 56);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [isPreview]);

  const handleAnchorClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (!isHomeRoute) return;
    const hash = href.split('#')[1];
    if (!hash) return;
    const target = document.getElementById(hash);
    if (target) {
      e.preventDefault();
      target.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <header
      id="site-header"
      className={`${isPreview ? 'relative' : 'fixed top-0 inset-x-0'} z-50 h-16 editorial-header`}
      style={{
        backgroundColor: useOverlayLightText ? 'transparent' : 'var(--bg-alt)',
        color: useOverlayLightText ? '#f5f4f0' : 'var(--ink)',
        borderBottom: useOverlayLightText
          ? '1px solid rgba(255, 255, 255, 0.14)'
          : '1px solid var(--rule)',
      }}
    >
      <div className="max-w-[1440px] mx-auto h-full px-3.5 sm:px-10 flex items-center justify-between gap-2 sm:gap-4 lg:gap-8">
        {/* Zone 1: Clean Wordmark with Philippine & USA National Flags */}
        {isPreview ? (
          <span className="inline-flex items-center gap-2 sm:gap-2.5 font-display font-semibold text-lg sm:text-xl tracking-[-0.03em] whitespace-nowrap shrink-0">
            <span>
              RAMTi<span style={{ color: 'var(--accent)' }}>.</span>
            </span>
            <RamtiDualFlags />
          </span>
        ) : (
          <Link
            to="/"
            className="inline-flex items-center gap-2 sm:gap-2.5 font-display font-semibold text-lg sm:text-xl tracking-[-0.03em] whitespace-nowrap shrink-0"
            aria-label="RAMTi Home — Philippines and USA"
          >
            <span>
              RAMTi<span style={{ color: 'var(--accent)' }}>.</span>
            </span>
            <RamtiDualFlags />
          </Link>
        )}

        {/* Zone 2: 5 Concise Single-Line Links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-[13px] font-medium tracking-[-0.01em]"
        >
          {EDITORIAL_NAV_LINKS.map((item) => {
            if (isPreview) {
              return (
                <span key={item.label} className="whitespace-nowrap shrink-0 opacity-85">
                  {item.label}
                </span>
              );
            }
            if (item.isAnchor) {
              return (
                <a
                  key={item.label}
                  href={item.to}
                  onClick={(e) => handleAnchorClick(e, item.to)}
                  className="hover:opacity-60 transition-opacity whitespace-nowrap shrink-0"
                >
                  {item.label}
                </a>
              );
            }
            return (
              <NavLink
                key={item.label}
                to={item.to}
                className={({ isActive }) =>
                  `relative py-1 whitespace-nowrap shrink-0 transition-opacity ${
                    isActive
                      ? 'after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[1px] after:bg-[var(--accent)]'
                      : 'hover:opacity-60'
                  }`
                }
              >
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        {/* Zone 3: Minimal Right Controls & 1 Primary Action */}
        <div className="flex items-center gap-2 sm:gap-4 text-[13px] font-medium shrink-0">
          {!isPreview && (
            <>
              <button
                type="button"
                onClick={() => onOpenSearch?.('catalog')}
                aria-label="Search"
                className="hidden sm:inline-flex items-center gap-1.5 hover:opacity-60 transition-opacity whitespace-nowrap shrink-0"
              >
                <Search className="h-3.5 w-3.5" />
                <span className="hidden lg:inline">Search</span>
              </button>
              <SoftwareNotificationBell />
              <button
                type="button"
                onClick={handleToggleTheme}
                data-testid="theme-mode-toggle"
                aria-label={isLight ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
                aria-pressed={!isLight}
                title={isLight ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
                className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 border text-[12px] font-medium transition-opacity hover:opacity-75 whitespace-nowrap shrink-0"
                style={{
                  borderColor: useOverlayLightText ? 'rgba(255,255,255,0.28)' : 'var(--rule-strong)',
                }}
              >
                {isLight ? (
                  <>
                    <Moon className="h-3.5 w-3.5 shrink-0" />
                    <span className="hidden sm:inline">Dark</span>
                  </>
                ) : (
                  <>
                    <Sun className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <span className="hidden sm:inline">Light</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onOpenAppearance?.()}
                data-testid="open-appearance-btn"
                className="hidden sm:inline-block hover:opacity-60 transition-opacity whitespace-nowrap shrink-0"
              >
                Finishes
              </button>
              <button
                type="button"
                onClick={() => setSoundEnabled(!soundPrefs.enabled)}
                aria-label={soundPrefs.enabled ? 'Mute site audio' : 'Enable site audio'}
                title={soundPrefs.enabled ? 'Audio active (click to mute)' : 'Audio off (click to enable)'}
                className="hidden lg:inline-flex items-center justify-center hover:opacity-60 transition-opacity shrink-0"
              >
                {soundPrefs.enabled ? (
                  <Volume2 className="h-4 w-4" />
                ) : (
                  <VolumeX className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => onOpenSubscription?.()}
                data-testid="nav-subscribe-btn"
                className="px-2.5 sm:px-4 py-1.5 sm:py-2 text-[11px] sm:text-[12px] font-medium tracking-wide transition-opacity hover:opacity-85 whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: useOverlayLightText
                    ? '#ffffff'
                    : isLight
                      ? '#111110'
                      : '#f3f2ee',
                  color: useOverlayLightText
                    ? '#111110'
                    : isLight
                      ? '#f5f4f0'
                      : '#111110',
                }}
              >
                Pro Plans
              </button>
              <button
                type="button"
                onClick={onToggleMobile}
                aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
                className="md:hidden text-[12px] font-medium tracking-widest uppercase whitespace-nowrap shrink-0 inline-flex items-center gap-1"
              >
                {mobileOpen ? <X className="h-4 w-4" /> : 'Menu'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Mobile Dropdown Drawer */}
      {!isPreview && mobileOpen && (
        <div
          className="md:hidden bg-[#111110] text-[#f5f4f0] px-5 py-6 space-y-4 border-t border-white/10 max-h-[82vh] overflow-y-auto"
          style={{ overscrollBehavior: 'contain' }}
        >
          <a href="/#systems" onClick={onToggleMobile} className="block text-lg font-display">
            Systems
          </a>
          <a href="/#telemetry" onClick={onToggleMobile} className="block text-lg font-display">
            AutoSync Telemetry
          </a>
          <a href="/#archive" onClick={onToggleMobile} className="block text-lg font-display">
            Lab Archive
          </a>
          <Link to="/projects" onClick={onToggleMobile} className="block text-lg font-display">
            Projects
          </Link>
          <Link to="/gallery" onClick={onToggleMobile} className="block text-lg font-display">
            Gallery
          </Link>
          <Link to="/technology" onClick={onToggleMobile} className="block text-lg font-display">
            Resources &amp; Tech
          </Link>
          <Link to="/updates" onClick={onToggleMobile} className="block text-lg font-display">
            Updates
          </Link>
          <Link to="/chat-hub" onClick={onToggleMobile} className="block text-lg font-display">
            Chat Hub
          </Link>
          <Link to="/about" onClick={onToggleMobile} className="block text-lg font-display">
            About
          </Link>
          <Link to="/contact" onClick={onToggleMobile} className="block text-lg font-display">
            Contact
          </Link>

          <div className="pt-4 border-t border-white/15 space-y-3 text-sm">
            <button
              type="button"
              onClick={handleToggleTheme}
              data-testid="mobile-theme-mode-toggle"
              className="inline-flex items-center gap-2 w-full text-left py-1 text-white/90 hover:text-white"
            >
              {isLight ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5 text-amber-400" />}
              <span>{isLight ? 'Switch to Dark Mode' : 'Switch to Light Mode'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onToggleMobile?.();
                onOpenAppearance?.();
              }}
              className="block w-full text-left py-1 text-white/90 hover:text-white"
            >
              Appearance &amp; Finishes
            </button>
            <button
              type="button"
              onClick={() => {
                onToggleMobile?.();
                onOpenSearch?.('catalog');
              }}
              className="block w-full text-left py-1 text-white/90 hover:text-white"
            >
              Search &amp; AI Assist
            </button>
            <button
              type="button"
              onClick={() => {
                onToggleMobile?.();
                onOpenDirectInstaller?.();
              }}
              className="inline-flex items-center gap-2 py-1 text-white/90 hover:text-white"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Direct Web App Install</span>
            </button>
            <button
              type="button"
              onClick={() => setSoundEnabled(!soundPrefs.enabled)}
              className="inline-flex items-center gap-2 py-1 text-white/90 hover:text-white"
            >
              {soundPrefs.enabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              <span>{soundPrefs.enabled ? 'Sound On' : 'Sound Off (tap to enable)'}</span>
            </button>
            <a
              href={OFFICIAL_SITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="block pt-2 text-xs font-mono text-white/65 hover:text-white"
            >
              ramti-official-website.vercel.app ↗
            </a>
          </div>
        </div>
      )}
    </header>
  );
};

export const PublicFooterBar: React.FC<{
  visualConfig: VisualSiteConfig;
  settings: SiteSettingsRecord | null;
  isPreview?: boolean;
  onOpenSearch?: (mode?: 'catalog' | 'ai') => void;
  onOpenAppearance?: () => void;
  onOpenSubscription?: () => void;
  onOpenDirectInstaller?: () => void;
}> = ({
  isPreview = false,
  onOpenAppearance,
  onOpenSubscription,
  onOpenDirectInstaller,
}) => {
  return (
    <footer
      className="py-20 sm:py-24 px-5 sm:px-10 text-[#f3f2ee] pb-24 md:pb-24"
      style={{ backgroundColor: 'var(--band-dark)' }}
    >
      <div className="max-w-[1440px] mx-auto">
        <div
          className="grid lg:grid-cols-12 gap-10 pb-16 sm:pb-20"
          style={{ borderBottom: '1px solid var(--band-dark-rule)' }}
        >
          <div className="lg:col-span-8">
            <p className="text-[13px] text-white/50 mb-4">Official Deployment</p>
            <h2 className="font-display text-3xl sm:text-5xl lg:text-6xl font-medium tracking-[-0.035em] leading-[1.03] max-w-2xl">
              Built to run in real workshops and test bays.
            </h2>
            {!isPreview && (
              <div className="flex flex-wrap items-center gap-6 mt-8 text-[13px] text-white/75">
                <button
                  type="button"
                  onClick={() => onOpenSubscription?.()}
                  className="link-line hover:text-white"
                >
                  <span>Subscription Plans &amp; QR</span>
                  <span>→</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenDirectInstaller?.()}
                  className="inline-flex items-center gap-1.5 hover:text-white transition-colors"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Direct Web App Install</span>
                </button>
              </div>
            )}
          </div>
          <div className="lg:col-span-4 flex flex-col justify-end lg:items-end gap-4">
            <a
              href={OFFICIAL_SITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="px-7 py-4 bg-[#f5f4f0] text-[#111110] text-[14px] font-medium inline-flex items-center gap-3 hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              <span>Visit RAMTi Official Website</span>
              <span aria-hidden="true">↗</span>
            </a>
            <span className="text-[12px] font-mono text-white/45">
              ramti-official-website.vercel.app
            </span>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-[12px] text-white/50">
          <div>RAMTi Automotive Engineering Innovation Hub</div>
          <div className="flex flex-wrap items-center gap-6">
            <a href="/#systems" className="hover:text-white transition-colors">Systems</a>
            <a href="/#telemetry" className="hover:text-white transition-colors">AutoSync</a>
            <Link to="/projects" className="hover:text-white transition-colors">Projects</Link>
            <Link to="/gallery" className="hover:text-white transition-colors">Gallery</Link>
            <Link to="/about" className="hover:text-white transition-colors">About</Link>
            <Link to="/contact" className="hover:text-white transition-colors">Contact</Link>
            <Link to="/chat-hub" className="hover:text-white transition-colors">Chat Hub</Link>
            {!isPreview && (
              <button
                type="button"
                onClick={() => onOpenAppearance?.()}
                className="hover:text-white transition-colors"
              >
                Appearance
              </button>
            )}
            <Link to="/admin/login" className="hover:text-white transition-colors">
              Admin
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};

export const MobileBottomNavBar: React.FC<{ visualConfig: VisualSiteConfig; isPreview?: boolean }> = ({
  isPreview = false,
}) => {
  const items = [
    { to: '/', label: 'Home', icon: Home },
    { to: '/projects', label: 'Projects', icon: LayoutGrid },
    { to: '/technology', label: 'Resources', icon: BookOpen },
    { to: '/updates', label: 'Updates', icon: Bell },
    { to: '/contact', label: 'Contact', icon: Mail },
  ];

  return (
    <nav
      aria-label="Mobile quick navigation"
      className={`${isPreview ? 'relative' : 'fixed bottom-0 inset-x-0 md:hidden'} z-40 border-t`}
      style={{
        borderColor: 'var(--rule)',
        backgroundColor: 'var(--bg-alt)',
      }}
    >
      <div className="grid grid-cols-5 h-14">
        {items.map((item) => {
          const Icon = item.icon;
          if (isPreview) {
            return (
              <div
                key={item.to}
                className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium"
                style={{ color: item.to === '/' ? 'var(--accent)' : 'var(--ink-muted)' }}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </div>
            );
          }
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-opacity"
              style={({ isActive }) => ({
                color: isActive ? 'var(--accent)' : 'var(--ink-muted)',
              })}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
};

export const PublicLayout: React.FC = () => {
  const { config: visualConfig } = useVisualConfig();
  const { playSound } = useSound();
  const { isLight, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [settings, setSettings] = useState<SiteSettingsRecord | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchMode, setSearchMode] = useState<'catalog' | 'ai'>('catalog');
  const [previewDoc, setPreviewDoc] = useState<DocumentRecord | null>(null);
  const [subModalOpen, setSubModalOpen] = useState(false);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const location = useLocation();

  const isHomeRoute = location.pathname === '/';

  const openSubscription = useCallback(() => {
    playSound('diagnostic-click');
    setSubModalOpen(true);
    setMobileOpen(false);
  }, [playSound]);

  const openDirectInstaller = useCallback(() => {
    playSound('diagnostic-click');
    setInstallModalOpen(true);
    setMobileOpen(false);
  }, [playSound]);

  const openAppearance = useCallback(() => {
    playSound('diagnostic-click');
    setAppearanceOpen(true);
    setMobileOpen(false);
  }, [playSound]);

  const openSearch = useCallback((mode: 'catalog' | 'ai' = 'catalog') => {
    setSearchMode(mode);
    setSearchOpen(true);
    setMobileOpen(false);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    if (!location.hash) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [location.pathname, location.hash]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchMode('catalog');
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    let active = true;
    void getPublicSiteSettings().then((s) => {
      if (active) setSettings(s);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div
      className="relative min-h-screen flex flex-col"
      style={{
        backgroundColor: 'var(--bg)',
        color: 'var(--ink)',
      }}
    >
      <PublicHeaderBar
        visualConfig={visualConfig}
        mobileOpen={mobileOpen}
        onToggleMobile={() => setMobileOpen((prev) => !prev)}
        onOpenSearch={openSearch}
        onOpenAppearance={openAppearance}
        onOpenSubscription={openSubscription}
        onOpenDirectInstaller={openDirectInstaller}
        isLight={isLight}
        onToggleTheme={toggleTheme}
      />

      <main className={`flex-1 ${isHomeRoute ? '' : 'pt-16'}`}>
        <Outlet
          context={{
            settings,
            openSearch,
            openSubscription,
            openDirectInstaller,
            openAppearance,
          } satisfies PublicOutletContext}
        />
      </main>

      <PublicFooterBar
        visualConfig={visualConfig}
        settings={settings}
        onOpenSearch={openSearch}
        onOpenAppearance={openAppearance}
        onOpenSubscription={openSubscription}
        onOpenDirectInstaller={openDirectInstaller}
      />

      <MobileBottomNavBar visualConfig={visualConfig} />

      <GlobalSearchModal
        open={searchOpen}
        initialMode={searchMode}
        onClose={() => setSearchOpen(false)}
        onPreviewDocument={(docItem) => setPreviewDoc(docItem)}
      />

      <DocumentViewerModal
        document={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />

      <ExecutiveSubscriptionModal
        isOpen={subModalOpen}
        onClose={() => setSubModalOpen(false)}
      />

      <DirectAppDownloadModal
        isOpen={installModalOpen}
        onClose={() => setInstallModalOpen(false)}
        onOpenSubscription={() => {
          setInstallModalOpen(false);
          setSubModalOpen(true);
        }}
      />

      <AppearanceDrawer
        open={appearanceOpen}
        onClose={() => setAppearanceOpen(false)}
      />

      <OfflineIndicator />
    </div>
  );
};
