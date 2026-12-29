import React, { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Bell, BookOpen, Download, Grid3X3, Home, LayoutGrid, Mail, Menu, Moon, Search, Shield, Sun, X } from 'lucide-react';
import { getPublicSiteSettings } from '../lib/repository';
import type { DocumentRecord, SiteSettingsRecord } from '../lib/types';
import { useVisualConfig } from '../contexts/VisualConfigContext';
import { useSound } from '../contexts/SoundContext';
import { useTheme } from '../contexts/ThemeContext';
import { sanitizeVisualHref, type VisualNavItemConfig, type VisualSiteConfig } from '../lib/visualConfig';
import { VisualIcon } from './VisualIcon';
import { PWAInstallButton } from './PWAInstallButton';
import { OfflineIndicator } from './OfflineIndicator';
import { GlobalSearchModal } from './GlobalSearchModal';
import { DocumentViewerModal } from './DocumentViewerModal';
import { AmbientBackdrop } from './AmbientBackdrop';
import { SoundControlWidget } from './SoundControlWidget';
import { ThemePalettePicker } from './ThemePalettePicker';
import { ExecutiveSubscriptionModal } from './ExecutiveSubscriptionModal';
import { DirectAppDownloadModal } from './DirectAppDownloadModal';

const GRID_PREF_STORAGE_KEY = 'ramti_grid_effect_pref_v1';

function readStoredGridPref(): boolean | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(GRID_PREF_STORAGE_KEY);
    if (val === 'on') return true;
    if (val === 'off') return false;
    return null;
  } catch {
    return null;
  }
}

export interface PublicOutletContext {
  settings: SiteSettingsRecord | null;
  openSearch: (mode?: 'catalog' | 'ai') => void;
  openSubscription: () => void;
  openDirectInstaller: () => void;
}

export const PublicHeaderBar: React.FC<{
  visualConfig: VisualSiteConfig;
  isPreview?: boolean;
  mobileOpen?: boolean;
  onToggleMobile?: () => void;
  onOpenSearch?: (mode?: 'catalog' | 'ai') => void;
  gridEffectEnabled?: boolean;
  onToggleGridEffect?: () => void;
  isLight?: boolean;
  onToggleTheme?: () => void;
}> = ({
  visualConfig,
  isPreview = false,
  mobileOpen = false,
  onToggleMobile,
  onOpenSearch,
  gridEffectEnabled = true,
  onToggleGridEffect,
  isLight = false,
  onToggleTheme,
}) => {
  const { brand, theme, navItems } = visualConfig;
  const visibleItems = navItems.filter((n) => n.visible);
  const regularItems = visibleItems.filter((n) => !n.isPrimaryCta);
  const primaryCta = visibleItems.find((n) => n.isPrimaryCta);

  const navBgClass =
    brand.navStyle === 'solid'
      ? 'border-b border-[var(--ramti-border)]'
      : brand.navStyle === 'bordered'
      ? 'border-b-2 border-[var(--ramti-primary)]/40 backdrop-blur-md'
      : 'border-b border-[var(--ramti-border)]/70 backdrop-blur-md';

  const navBgStyle: React.CSSProperties = {
    backgroundColor: brand.navStyle === 'solid' ? theme.bgBase : `${theme.bgBase}D9`,
  };

  const renderBrandMark = () => (
    <div className="flex items-center gap-3 min-w-0">
      {brand.logoUrl ? (
        <img
          src={brand.logoUrl}
          alt={brand.wordmark}
          className="h-7 sm:h-8 w-auto max-w-[120px] object-contain shrink-0"
          referrerPolicy="no-referrer"
        />
      ) : (
        <div className="flex flex-col leading-none shrink-0">
          <span className="font-display italic font-extrabold text-xl sm:text-[22px] tracking-tight ramti-brand-silver">
            {brand.wordmark}
          </span>
          {brand.showWordmarkSubtitle && brand.wordmarkSubtitle && (
            <span
              className="mt-0.5 text-[9px] sm:text-[10px] font-medium tracking-tight max-w-[200px] truncate"
              style={{ color: isLight ? '#334155' : '#A5B4C9' }}
            >
              {brand.wordmarkSubtitle}
            </span>
          )}
        </div>
      )}
      {(brand.hubPrefix || brand.hubAccent) && (
        <>
          <span className="h-5 w-px shrink-0" style={{ backgroundColor: `${theme.secondaryColor}80` }} aria-hidden="true" />
          <span className="font-display text-sm sm:text-base font-bold tracking-tight whitespace-nowrap shrink-0" style={{ color: theme.textPrimary }}>
            {brand.hubPrefix}{' '}
            <span style={{ color: theme.secondaryColor }}>{brand.hubAccent}</span>
          </span>
        </>
      )}
    </div>
  );

  const renderNavLink = (item: VisualNavItemConfig) => {
    const safeHref = sanitizeVisualHref(item.href, '/');
    const cls =
      'relative py-1 whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors hover:opacity-100';
    if (isPreview) {
      return (
        <span key={item.id} className={`${cls} cursor-default`} style={{ color: theme.textSecondary }}>
          {item.label}
        </span>
      );
    }
    if (safeHref === '#search') {
      return (
        <button
          key={item.id}
          type="button"
          onClick={() => onOpenSearch?.('catalog')}
          className={`${cls} opacity-85`}
          style={{ color: theme.textSecondary }}
        >
          {item.label}
        </button>
      );
    }
    if (item.isExternal || /^https?:\/\//i.test(safeHref) || /^mailto:/i.test(safeHref)) {
      return (
        <a
          key={item.id}
          href={safeHref}
          target={item.openInNewTab ? '_blank' : undefined}
          rel={item.openInNewTab ? 'noopener noreferrer' : undefined}
          className={`${cls} opacity-85`}
          style={{ color: theme.textSecondary }}
        >
          {item.label}
        </a>
      );
    }
    return (
      <NavLink
        key={item.id}
        to={safeHref}
        className={({ isActive }) =>
          `${cls} ${
            isActive
              ? 'font-semibold after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[2px] after:bg-[var(--ramti-secondary)]'
              : 'opacity-85'
          }`
        }
        style={({ isActive }) => ({
          color: isActive ? theme.textPrimary : theme.textSecondary,
        })}
      >
        {item.label}
      </NavLink>
    );
  };

  const renderPrimaryCta = () => {
    if (!primaryCta) return null;
    const safeHref = sanitizeVisualHref(primaryCta.href, '/contact');
    const shapeClass =
      theme.buttonStyle === 'pill'
        ? 'rounded-full'
        : theme.buttonStyle === 'solid'
        ? 'rounded-sm'
        : 'rounded-md';
    const baseCls = `hidden sm:inline-flex items-center justify-center gap-1.5 ${shapeClass} px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap shrink-0`;
    const style =
      theme.buttonStyle === 'outline'
        ? { border: `1px solid ${theme.primaryColor}`, color: theme.textPrimary, backgroundColor: 'transparent' }
        : { backgroundColor: theme.primaryColor };

    if (isPreview) {
      return (
        <span className={baseCls} style={style}>
          <VisualIcon name={primaryCta.icon} className="h-3.5 w-3.5" />
          {primaryCta.label}
        </span>
      );
    }
    if (primaryCta.isExternal || /^https?:\/\//i.test(safeHref) || /^mailto:/i.test(safeHref)) {
      return (
        <a
          href={safeHref}
          target={primaryCta.openInNewTab ? '_blank' : undefined}
          rel={primaryCta.openInNewTab ? 'noopener noreferrer' : undefined}
          className={baseCls}
          style={style}
        >
          {primaryCta.label}
        </a>
      );
    }
    return (
      <Link to={safeHref} className={baseCls} style={style}>
        {primaryCta.label}
      </Link>
    );
  };

  return (
    <header
      className={`${!isPreview && brand.headerSticky ? 'sticky top-0' : 'relative'} z-40 ${navBgClass}`}
      style={navBgStyle}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-5 sm:px-8">
        {isPreview ? (
          <div className="shrink-0">{renderBrandMark()}</div>
        ) : (
          <Link to="/" className="shrink-0 hover:opacity-95 transition-opacity">
            {renderBrandMark()}
          </Link>
        )}

        <nav className="hidden md:flex items-center gap-5 lg:gap-6 text-sm font-medium" aria-label="Primary navigation">
          {regularItems.map(renderNavLink)}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          {!isPreview && <ThemePalettePicker align="right" />}
          {!isPreview && (
            <button
              type="button"
              onClick={onToggleTheme}
              data-testid="theme-toggle-header"
              aria-pressed={isLight}
              aria-label={isLight ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
              title={isLight ? 'Light Mode active — Switch to Dark Mode' : 'Dark Mode active — Switch to Light Mode'}
              className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                isLight
                  ? 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50 shadow-xs'
                  : 'border-[var(--ramti-border)] bg-[var(--ramti-surface)] text-[var(--ramti-text)] hover:border-[var(--ramti-secondary)]/60'
              }`}
            >
              {isLight ? <Moon className="h-3.5 w-3.5 shrink-0 text-sky-600" /> : <Sun className="h-3.5 w-3.5 shrink-0 text-amber-400" />}
              <span className="hidden lg:inline">{isLight ? 'Dark' : 'Light'}</span>
            </button>
          )}
          {!isPreview && (
            <button
              type="button"
              onClick={onToggleGridEffect}
              aria-pressed={gridEffectEnabled}
              aria-label={`Grid Effect: ${gridEffectEnabled ? 'On' : 'Off'}`}
              title={`Toggle holographic circuit grid (${gridEffectEnabled ? 'On' : 'Off'})`}
              className={`hidden sm:inline-flex h-9 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                gridEffectEnabled
                  ? isLight
                    ? 'border-[#0369A1]/45 bg-[#0369A1]/10 text-[#0369A1]'
                    : 'border-[#22D3EE]/50 bg-[#22D3EE]/12 text-[#22D3EE]'
                  : 'border-[var(--ramti-border)] bg-[var(--ramti-surface)] text-[var(--ramti-muted)] hover:text-[var(--ramti-text)]'
              }`}
            >
              <Grid3X3 className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden lg:inline">Grid</span>
            </button>
          )}
          {!isPreview && <SoundControlWidget />}
          {renderPrimaryCta()}
          <button
            type="button"
            onClick={onToggleMobile}
            className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-surface)] text-[var(--ramti-text)]"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {!isPreview && mobileOpen && (
        <div
          className="md:hidden border-t px-5 py-4 space-y-1"
          style={{ borderColor: theme.borderColor, backgroundColor: theme.surfaceColor }}
        >
          <Link
            to="/"
            className="block rounded-md px-3 py-2.5 text-sm font-medium hover:bg-white/5"
            style={{ color: theme.textPrimary }}
          >
            Home
          </Link>
          {visibleItems.map((item) => {
            const safeHref = sanitizeVisualHref(item.href, '/');
            if (item.isExternal || /^https?:\/\//i.test(safeHref) || /^mailto:/i.test(safeHref)) {
              return (
                <a
                  key={item.id}
                  href={safeHref}
                  target={item.openInNewTab ? '_blank' : undefined}
                  rel={item.openInNewTab ? 'noopener noreferrer' : undefined}
                  className="flex items-center gap-2 rounded-md px-3 py-2.5 text-sm font-medium hover:bg-white/5"
                  style={{ color: theme.textPrimary }}
                >
                  <VisualIcon name={item.icon} className="h-4 w-4 opacity-70" />
                  {item.label}
                </a>
              );
            }
            return (
              <Link
                key={item.id}
                to={safeHref}
                className="flex items-center gap-2 rounded-md px-3 py-2.5 text-sm font-medium hover:bg-white/5"
                style={{ color: theme.textPrimary }}
              >
                <VisualIcon name={item.icon} className="h-4 w-4 opacity-70" />
                {item.label}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => onOpenSearch?.('catalog')}
            className="flex w-full items-center gap-2 rounded-md px-3 py-2.5 text-sm font-medium hover:bg-white/5"
            style={{ color: theme.secondaryColor }}
          >
            <Search className="h-4 w-4" />
            Search Hub / Ask AI
          </button>
          <div className="pt-2 pb-1 px-1">
            <span className="text-[11px] font-bold uppercase tracking-wider opacity-70 px-2 mb-1.5 block">
              Color Palette (4 Choices)
            </span>
            <ThemePalettePicker align="left" className="w-full" />
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            data-testid="theme-toggle-mobile"
            aria-pressed={isLight}
            className={`flex w-full items-center justify-between rounded-md px-3 py-2.5 text-sm font-medium ${
              isLight ? 'hover:bg-slate-200/70' : 'hover:bg-white/5'
            }`}
            style={{ color: theme.textPrimary }}
          >
            <span className="inline-flex items-center gap-2">
              {isLight ? (
                <Moon className="h-4 w-4" style={{ color: theme.primaryColor }} />
              ) : (
                <Sun className="h-4 w-4" style={{ color: theme.secondaryColor }} />
              )}
              Display Theme
            </span>
            <span
              className="font-mono-nums text-xs font-semibold"
              style={{ color: isLight ? theme.primaryColor : theme.secondaryColor }}
            >
              {isLight ? 'Light' : 'Dark'}
            </span>
          </button>
          <button
            type="button"
            onClick={onToggleGridEffect}
            aria-pressed={gridEffectEnabled}
            className={`flex w-full items-center justify-between rounded-md px-3 py-2.5 text-sm font-medium ${
              isLight ? 'hover:bg-slate-200/70' : 'hover:bg-white/5'
            }`}
            style={{ color: theme.textPrimary }}
          >
            <span className="inline-flex items-center gap-2">
              <Grid3X3
                className="h-4 w-4"
                style={{ color: gridEffectEnabled ? theme.secondaryColor : theme.textSecondary }}
              />
              Grid Effect
            </span>
            <span
              className="font-mono-nums text-xs"
              style={{ color: gridEffectEnabled ? theme.secondaryColor : theme.textSecondary }}
            >
              {gridEffectEnabled ? 'On' : 'Off'}
            </span>
          </button>
          <div
            className="pt-3 mt-2 border-t flex items-center justify-between gap-3"
            style={{ borderColor: theme.borderColor }}
          >
            <PWAInstallButton variant="primary" />
            {brand.footerShowAdminLink && (
              <Link to="/admin/login" className="text-xs hover:opacity-80" style={{ color: theme.textSecondary }}>
                Admin Portal
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
};

export const PublicFooterBar: React.FC<{
  visualConfig: VisualSiteConfig;
  settings?: SiteSettingsRecord | null;
  isPreview?: boolean;
  onOpenSearch?: (mode?: 'catalog' | 'ai') => void;
}> = ({ visualConfig, settings, isPreview = false, onOpenSearch }) => {
  const { brand, theme } = visualConfig;
  return (
    <footer className={`relative ${brand.showMobileBottomNav && !isPreview ? 'pb-16 md:pb-0' : ''}`} style={{ backgroundColor: theme.surfaceColor }}>
      <div className="metallic-hairline w-full" />
      <div className="mx-auto max-w-7xl px-5 sm:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-5">
            <div className="flex items-center gap-2.5">
              <span className="font-display italic font-extrabold text-xl tracking-tight ramti-brand-silver">
                {brand.wordmark}
              </span>
              <span className="font-display text-lg font-bold tracking-tight" style={{ color: theme.textPrimary }}>
                {brand.hubPrefix}{' '}
                <span style={{ color: theme.secondaryColor }}>{brand.hubAccent}</span>
              </span>
            </div>
            <p className="mt-3 max-w-sm text-sm leading-relaxed" style={{ color: theme.textSecondary }}>
              {brand.footerTagline}
            </p>
            {!isPreview && (
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <PWAInstallButton variant="subtle" />
                <button
                  type="button"
                  onClick={() => onOpenSearch?.('catalog')}
                  className="inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium hover:border-[var(--ramti-primary)] transition-colors"
                  style={{
                    borderColor: theme.borderColor,
                    backgroundColor: theme.bgBase,
                    color: theme.textPrimary,
                  }}
                >
                  <Search className="h-3.5 w-3.5" style={{ color: theme.secondaryColor }} />
                  Search Hub (⌘K)
                </button>
              </div>
            )}
          </div>

          <div className="md:col-span-4 grid grid-cols-2 gap-6 text-sm">
            <div className="space-y-2.5">
              <div className="text-xs font-medium" style={{ color: theme.textPrimary }}>Explore</div>
              <ul className="space-y-2" style={{ color: theme.textSecondary }}>
                <li><Link to="/" className="hover:text-[var(--ramti-text)] transition-colors">Home</Link></li>
                <li><Link to="/projects" className="hover:text-[var(--ramti-text)] transition-colors">All Projects</Link></li>
                <li><Link to="/innovations" className="hover:text-[var(--ramti-text)] transition-colors">Innovations</Link></li>
                <li><Link to="/technology" className="hover:text-[var(--ramti-text)] transition-colors">Technology</Link></li>
              </ul>
            </div>
            <div className="space-y-2.5">
              <div className="text-xs font-medium" style={{ color: theme.textPrimary }}>Information</div>
              <ul className="space-y-2" style={{ color: theme.textSecondary }}>
                <li><Link to="/gallery" className="hover:text-[var(--ramti-text)] transition-colors">Gallery</Link></li>
                <li><Link to="/updates" className="hover:text-[var(--ramti-text)] transition-colors">Latest Updates</Link></li>
                <li><Link to="/chat-hub" className="hover:text-[var(--ramti-text)] transition-colors">Chat Hub &amp; Tiers</Link></li>
                <li><Link to="/about" className="hover:text-[var(--ramti-text)] transition-colors">About</Link></li>
                <li><Link to="/contact" className="hover:text-[var(--ramti-text)] transition-colors">Contact</Link></li>
              </ul>
            </div>
          </div>

          <div className="md:col-span-3 space-y-2.5 text-sm">
            <div className="text-xs font-medium" style={{ color: theme.textPrimary }}>Headquarters</div>
            <p style={{ color: theme.textSecondary }}>{settings?.location || 'Engineering Headquarters'}</p>
            {settings?.contactEmail && (
              <a
                href={`mailto:${settings.contactEmail}`}
                className="block hover:text-[var(--ramti-text)] transition-colors break-all"
                style={{ color: theme.textSecondary }}
              >
                {settings.contactEmail}
              </a>
            )}
            {brand.footerShowAdminLink && !isPreview && (
              <div className="pt-3">
                <Link
                  to="/admin/login"
                  className="text-xs transition-colors hover:opacity-100 opacity-80"
                  style={{ color: theme.textSecondary }}
                >
                  Admin Portal
                </Link>
              </div>
            )}
          </div>
        </div>

        <div
          className="mt-12 pt-6 border-t flex flex-col sm:flex-row items-center justify-between gap-3 text-xs opacity-80"
          style={{ borderColor: `${theme.borderColor}88`, color: theme.textSecondary }}
        >
          <span>
            © {new Date().getFullYear()} {brand.wordmark} {brand.hubPrefix} {brand.hubAccent}. {brand.footerCopyright}
          </span>
          <span>Public Innovation Portfolio</span>
        </div>
      </div>
    </footer>
  );
};

export const MobileBottomNavBar: React.FC<{ visualConfig: VisualSiteConfig; isPreview?: boolean }> = ({
  visualConfig,
  isPreview = false,
}) => {
  const { brand, theme } = visualConfig;
  if (!brand.showMobileBottomNav) return null;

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
      className={`${isPreview ? 'relative' : 'fixed bottom-0 inset-x-0 md:hidden'} z-40 border-t backdrop-blur-lg`}
      style={{
        borderColor: theme.borderColor,
        backgroundColor: `${theme.bgBase}F0`,
      }}
    >
      <div className="grid grid-cols-5 h-16">
        {items.map((item) => {
          const Icon = item.icon;
          if (isPreview) {
            return (
              <div
                key={item.to}
                className="flex flex-col items-center justify-center gap-1 text-[10px] font-medium"
                style={{ color: item.to === '/' ? theme.secondaryColor : theme.textSecondary }}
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
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors ${
                  isActive ? '' : 'opacity-75 hover:opacity-100'
                }`
              }
              style={({ isActive }) => ({
                color: isActive ? theme.secondaryColor : theme.textSecondary,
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
  const [gridOverride, setGridOverride] = useState<boolean | null>(() => readStoredGridPref());
  const location = useLocation();

  const effectiveGridEnabled = gridOverride ?? visualConfig.effects.circuitGrid;
  const effectiveEffects = {
    ...visualConfig.effects,
    circuitGrid: effectiveGridEnabled,
  };

  const handleToggleTheme = useCallback(() => {
    playSound('diagnostic-click');
    toggleTheme();
  }, [playSound, toggleTheme]);

  const toggleGridEffect = useCallback(() => {
    playSound('diagnostic-click');
    setGridOverride((prev) => {
      const current = prev ?? visualConfig.effects.circuitGrid;
      const next = !current;
      try {
        window.localStorage.setItem(GRID_PREF_STORAGE_KEY, next ? 'on' : 'off');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, [playSound, visualConfig.effects.circuitGrid]);

  const [subModalOpen, setSubModalOpen] = useState(false);
  const [installModalOpen, setInstallModalOpen] = useState(false);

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

  const openSearch = useCallback((mode: 'catalog' | 'ai' = 'catalog') => {
    setSearchMode(mode);
    setSearchOpen(true);
    setMobileOpen(false);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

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
        backgroundColor: visualConfig.theme.bgBase,
        color: visualConfig.theme.textPrimary,
      }}
    >
      {/* Top Banner Quick Access for Executive Subscription & Direct App Installer */}
      <div className="bg-gradient-to-r from-amber-600 via-amber-500 to-emerald-600 text-black px-4 py-2 text-xs font-bold flex flex-wrap items-center justify-center gap-3 sm:gap-6 shadow-md z-30">
        <span className="flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
          <Shield className="h-3.5 w-3.5" /> Auto Electric Club Pro — Executive Edition
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openSubscription}
            className="rounded-full bg-black/85 px-3 py-1 text-white hover:bg-black transition-colors shadow"
          >
            💳 GCash Subscription Plans
          </button>
          <button
            type="button"
            onClick={openDirectInstaller}
            className="rounded-full bg-white px-3 py-1 text-black hover:bg-slate-100 transition-colors shadow inline-flex items-center gap-1"
          >
            <Download className="h-3 w-3" /> Direct Web App Install
          </button>
        </div>
      </div>

      <AmbientBackdrop effects={effectiveEffects} theme={visualConfig.theme} />
      <div className="relative z-10 flex flex-col flex-1">
      <PublicHeaderBar
        visualConfig={visualConfig}
        mobileOpen={mobileOpen}
        onToggleMobile={() => setMobileOpen((prev) => !prev)}
        onOpenSearch={openSearch}
        gridEffectEnabled={effectiveGridEnabled}
        onToggleGridEffect={toggleGridEffect}
        isLight={isLight}
        onToggleTheme={handleToggleTheme}
      />

      <main className="flex-1">
        <Outlet context={{ settings, openSearch, openSubscription, openDirectInstaller } satisfies PublicOutletContext} />
      </main>

      <PublicFooterBar
        visualConfig={visualConfig}
        settings={settings}
        onOpenSearch={openSearch}
      />

      <MobileBottomNavBar visualConfig={visualConfig} />
      </div>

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

      <OfflineIndicator />
    </div>
  );
};
