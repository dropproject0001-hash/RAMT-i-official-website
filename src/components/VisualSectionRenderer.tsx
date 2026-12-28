import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Calendar,
  Copy,
  Eye,
  EyeOff,
  Trash2,
} from 'lucide-react';
import type {
  AlbumRecord,
  AnnouncementRecord,
  ProjectRecord,
  SiteSettingsRecord,
  UpdateRecord,
} from '../lib/types';
import { GENERATED_BANNERS } from '../lib/seedData';
import {
  sanitizeVisualHref,
  type VisualButtonConfig,
  type VisualMediaConfig,
  type VisualSectionConfig,
  type VisualSiteConfig,
  type VisualThemeTokens,
} from '../lib/visualConfig';
import { useVisualConfig } from '../contexts/VisualConfigContext';
import { SafeImage, ProjectEmblem } from './SafeImage';
import { CountUpNumber } from './CountUpNumber';
import { LabBenchmarksSection } from './LabBenchmarksSection';
import { VisualIcon } from './VisualIcon';
import {
  AiEcosystemShowcase,
  ExecutivesShowcase,
  FourPlatformsShowcase,
} from './ShowcaseSections';

export interface VisualSectionData {
  projects: ProjectRecord[];
  updates: UpdateRecord[];
  albums: AlbumRecord[];
  announcements: AnnouncementRecord[];
  techPillars: NonNullable<SiteSettingsRecord['techPillars']>;
  loading: boolean;
  openSearch: (mode?: 'catalog' | 'ai') => void;
  getShowcaseCover: (proj: ProjectRecord) => string;
}

interface VisualSectionRendererProps {
  section: VisualSectionConfig;
  sectionIndex: number;
  totalSections: number;
  siteConfig: VisualSiteConfig;
  data: VisualSectionData;
}

function getButtonShapeClass(theme: VisualThemeTokens): string {
  switch (theme.buttonStyle) {
    case 'pill':
      return 'rounded-full';
    case 'solid':
      return 'rounded-sm';
    case 'outline':
      return 'rounded-md border';
    case 'rounded':
    default:
      return 'rounded-md';
  }
}

function getButtonHoverClass(theme: VisualThemeTokens): string {
  switch (theme.buttonHoverEffect) {
    case 'lift':
      return 'hover:-translate-y-0.5 transition-all duration-200';
    case 'scale':
      return 'hover:scale-[1.03] active:scale-[0.98] transition-all duration-200';
    case 'glow':
      return 'hover:shadow-[0_0_24px_rgba(46,139,255,0.42)] transition-all duration-200';
    case 'none':
    default:
      return 'transition-colors';
  }
}

function getShadowStyle(shadow: VisualSectionConfig['shadowStyle'], primary: string): React.CSSProperties {
  switch (shadow) {
    case 'subtle':
      return { boxShadow: '0 10px 30px rgba(0,0,0,0.28)' };
    case 'elevated':
      return { boxShadow: '0 24px 64px rgba(0,0,0,0.56)' };
    case 'glow':
      return { boxShadow: `0 0 38px ${primary}33, 0 20px 54px rgba(0,0,0,0.5)` };
    case 'none':
    default:
      return {};
  }
}

function getPaddingClass(paddingY: VisualSectionConfig['paddingY']): string {
  switch (paddingY) {
    case 'compact':
      return 'py-10 sm:py-12';
    case 'spacious':
      return 'py-20 sm:py-28';
    case 'standard':
    default:
      return 'py-14 sm:py-20';
  }
}

function getMaxWidthClass(maxWidth: VisualSectionConfig['maxWidth']): string {
  switch (maxWidth) {
    case 'normal':
      return 'max-w-5xl';
    case 'full':
      return 'max-w-[1600px]';
    case 'wide':
    default:
      return 'max-w-7xl';
  }
}

function getGridColumnsClass(cols: VisualSectionConfig['columns']): string {
  switch (cols) {
    case 1:
      return 'grid-cols-1';
    case 2:
      return 'grid-cols-1 md:grid-cols-2';
    case 4:
      return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';
    case 3:
    default:
      return 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3';
  }
}

function getAspectClass(ratio: VisualMediaConfig['aspectRatio']): string {
  switch (ratio) {
    case '16/9':
      return 'aspect-[16/9]';
    case '16/10':
      return 'aspect-[16/10]';
    case '4/3':
      return 'aspect-[4/3]';
    case '21/9':
      return 'aspect-[21/9]';
    case 'auto':
    default:
      return 'min-h-[280px]';
  }
}

function getResponsiveVisibilityClass(
  resp: VisualSectionConfig['responsive'],
  isPreviewMode: boolean,
  previewViewport: 'desktop' | 'tablet' | 'mobile',
): { hiddenInPreview: boolean; className: string } {
  if (isPreviewMode) {
    if (previewViewport === 'desktop' && !resp.desktop) return { hiddenInPreview: true, className: '' };
    if (previewViewport === 'tablet' && !resp.tablet) return { hiddenInPreview: true, className: '' };
    if (previewViewport === 'mobile' && !resp.mobile) return { hiddenInPreview: true, className: '' };
    return { hiddenInPreview: false, className: '' };
  }
  const cls: string[] = [];
  if (!resp.mobile) cls.push('hidden');
  else cls.push('block');
  if (resp.tablet) cls.push('md:block');
  else cls.push('md:hidden');
  if (resp.desktop) cls.push('lg:block');
  else cls.push('lg:hidden');
  return { hiddenInPreview: false, className: cls.join(' ') };
}

function getBackgroundProps(
  section: VisualSectionConfig,
  theme: VisualThemeTokens,
): { className: string; style: React.CSSProperties } {
  const borderClass =
    section.borderStyle === 'hairline'
      ? 'border-y border-[var(--ramti-border)]/70'
      : section.borderStyle === 'metallic'
      ? 'border-y border-[var(--ramti-border)]'
      : '';

  if (section.backgroundStyle === 'custom' && section.customBgColor) {
    return {
      className: borderClass,
      style: { backgroundColor: section.customBgColor },
    };
  }
  if (section.backgroundStyle === 'graphite') {
    return {
      className: borderClass,
      style: { backgroundColor: theme.surfaceColor },
    };
  }
  if (section.backgroundStyle === 'carbon-weave') {
    return {
      className: `carbon-weave ${borderClass}`,
      style: {},
    };
  }
  if (section.backgroundStyle === 'navy-gradient') {
    if (theme.gradientStyle === 'flat') {
      return { className: borderClass, style: { backgroundColor: theme.bgBase } };
    }
    if (theme.gradientStyle === 'obsidian-silver') {
      return {
        className: borderClass,
        style: {
          backgroundImage: `radial-gradient(ellipse 75% 58% at 72% 18%, rgba(212,222,238,0.14), transparent 62%), radial-gradient(ellipse 55% 48% at 15% 10%, ${theme.primaryColor}22, transparent 58%)`,
          backgroundColor: theme.bgBase,
        },
      };
    }
    return {
      className: borderClass,
      style: {
        backgroundImage: `radial-gradient(ellipse 72% 62% at 76% 24%, ${theme.primaryColor}2E, transparent 62%), radial-gradient(ellipse 52% 45% at 18% 8%, ${theme.secondaryColor}1F, transparent 58%), linear-gradient(180deg, ${theme.bgBase} 0%, ${theme.surfaceColor} 100%)`,
      },
    };
  }
  return {
    className: borderClass,
    style: { backgroundColor: 'transparent' },
  };
}

const ActionButton: React.FC<{
  btn: VisualButtonConfig;
  theme: VisualThemeTokens;
  isPreviewMode: boolean;
  openSearch: (mode?: 'catalog' | 'ai') => void;
}> = ({ btn, theme, isPreviewMode, openSearch }) => {
  if (!btn.visible) return null;

  const shape = getButtonShapeClass(theme);
  const hover = getButtonHoverClass(theme);
  const safeHref = sanitizeVisualHref(btn.href, '/');

  let style: React.CSSProperties = {};
  let variantClass = '';

  if (btn.variant === 'primary') {
    if (theme.buttonStyle === 'outline') {
      variantClass = 'border bg-transparent text-[var(--ramti-text)]';
      style = { borderColor: theme.primaryColor, color: theme.textPrimary };
    } else {
      variantClass = 'text-white border border-transparent';
      style = {
        backgroundColor: theme.primaryColor,
        boxShadow: theme.buttonHoverEffect === 'glow' ? `0 8px 24px ${theme.primaryColor}45` : undefined,
      };
    }
  } else if (btn.variant === 'secondary') {
    variantClass = 'border';
    style = {
      backgroundColor: theme.surfaceColor,
      borderColor: theme.borderColor,
      color: theme.textPrimary,
    };
  } else if (btn.variant === 'outline') {
    variantClass = 'border bg-transparent hover:bg-[var(--ramti-elevated)]';
    style = {
      borderColor: theme.borderColor,
      color: theme.textPrimary,
    };
  } else {
    variantClass = 'bg-transparent px-0 py-1';
    style = { color: theme.secondaryColor };
  }

  const paddingClass = btn.variant === 'ghost' ? 'text-sm font-medium' : 'px-5 py-2.5 text-sm font-semibold';
  const baseClass = `inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${shape} ${hover} ${paddingClass} ${variantClass}`;

  const content = (
    <>
      {btn.icon !== 'none' && btn.icon !== 'arrow-right' && btn.icon !== 'arrow-up-right' && (
        <VisualIcon name={btn.icon} className="h-4 w-4 shrink-0" />
      )}
      <span>{btn.label}</span>
      {(btn.icon === 'arrow-right' || btn.icon === 'arrow-up-right') && (
        <VisualIcon name={btn.icon} className="h-4 w-4 shrink-0" />
      )}
    </>
  );

  if (isPreviewMode) {
    return (
      <span className={`${baseClass} cursor-default`} style={style}>
        {content}
      </span>
    );
  }

  if (safeHref === '#search') {
    return (
      <button type="button" onClick={() => openSearch('catalog')} className={baseClass} style={style}>
        {content}
      </button>
    );
  }

  if (btn.isExternal || /^https?:\/\//i.test(safeHref) || /^mailto:/i.test(safeHref)) {
    return (
      <a
        href={safeHref}
        target={btn.openInNewTab ? '_blank' : undefined}
        rel={btn.openInNewTab ? 'noopener noreferrer' : undefined}
        className={baseClass}
        style={style}
      >
        {content}
      </a>
    );
  }

  return (
    <Link to={safeHref} className={baseClass} style={style}>
      {content}
    </Link>
  );
};

const EditableImageBox: React.FC<{
  media: VisualMediaConfig;
  fallbackUrl?: string;
  className?: string;
  eager?: boolean;
  cardRadius: number;
  children?: React.ReactNode;
}> = ({ media, fallbackUrl, className = '', eager = false, cardRadius, children }) => {
  const src = media.url || fallbackUrl || '';
  const hasImage = Boolean(src);
  return (
    <div
      className={`relative overflow-hidden border border-[var(--ramti-border)] bg-[#0A0E15] ${getAspectClass(
        media.aspectRatio,
      )} ${className}`}
      style={{ borderRadius: `${cardRadius}px` }}
    >
      {hasImage ? (
        <SafeImage
          src={src}
          alt={media.alt || 'Visual media'}
          loading={eager ? 'eager' : 'lazy'}
          className={`h-full w-full ${media.objectFit === 'contain' ? 'object-contain' : 'object-cover'}`}
          style={{
            objectPosition: `${media.focalX}% ${media.focalY}%`,
            transform: `scale(${media.zoom})`,
            transformOrigin: `${media.focalX}% ${media.focalY}%`,
          }}
        />
      ) : (
        <div className="flex h-full min-h-[220px] w-full items-center justify-center text-xs text-[var(--ramti-muted)]">
          No image selected — upload or pick from Media Library
        </div>
      )}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundColor: media.overlayColor,
          opacity: media.overlayOpacity,
        }}
      />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent" />
      {children}
    </div>
  );
};

export const VisualSectionRenderer: React.FC<VisualSectionRendererProps> = ({
  section,
  sectionIndex,
  totalSections,
  siteConfig,
  data,
}) => {
  const { isPreviewMode, selectedSectionId, previewViewport, onSelectSection, onQuickAction } =
    useVisualConfig();
  const { theme } = siteConfig;
  const { projects, updates, albums, announcements, techPillars, loading, openSearch, getShowcaseCover } =
    data;

  const isSelected = isPreviewMode && selectedSectionId === section.id;
  const vis = getResponsiveVisibilityClass(section.responsive, isPreviewMode, previewViewport);

  if (!isPreviewMode && !section.visible) return null;

  const bgProps = getBackgroundProps(section, theme);
  const padClass = getPaddingClass(section.paddingY);
  const maxWClass = getMaxWidthClass(section.maxWidth);
  const shadowStyle = getShadowStyle(section.shadowStyle, theme.primaryColor);
  const cardRadiusStyle = { borderRadius: `${theme.cardRadius}px` };
  const headingStyleClass = section.headingItalic ? 'italic' : '';
  const alignTextClass = section.alignment === 'center' ? 'text-center items-center' : 'text-left items-start';
  const featured = projects.filter((p) => p.featured || p.innovationHighlight).slice(0, 3);
  const latestUpdates = updates.slice(0, 3);
  const featuredAlbums = albums.filter((a) => a.featured).slice(0, 3);
  const displayAlbums = featuredAlbums.length > 0 ? featuredAlbums : albums.slice(0, 3);

  const linkWrap = (to: string, className: string, children: React.ReactNode, key?: string) => {
    if (isPreviewMode) {
      return (
        <div key={key} className={className} style={cardRadiusStyle}>
          {children}
        </div>
      );
    }
    return (
      <Link key={key} to={to} className={className} style={cardRadiusStyle}>
        {children}
      </Link>
    );
  };

  const renderInner = () => {
    switch (section.type) {
      case 'hero': {
        const media = section.media;
        const captionDate = media?.captionDate || announcements[0]?.displayDate || '';
        const captionTitle = media?.captionTitle || announcements[0]?.title || '';
        const captionActionLabel = media?.captionActionLabel || (announcements[0]?.linkUrl ? 'Read notice' : '');
        const captionActionHref = sanitizeVisualHref(
          media?.captionActionHref || announcements[0]?.linkUrl || '/contact',
          '/contact',
        );

        return (
          <div className="relative overflow-hidden">
            <div className="pointer-events-none absolute inset-0 dot-grid-subtle opacity-55" aria-hidden="true" />
            <div className={`relative mx-auto ${maxWClass} px-5 sm:px-8 ${padClass}`}>
              <div
                className={
                  section.alignment === 'center'
                    ? 'flex flex-col items-center text-center gap-10'
                    : 'grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch'
                }
              >
                <div
                  className={
                    section.alignment === 'center'
                      ? 'max-w-3xl flex flex-col items-center'
                      : 'lg:col-span-6 flex flex-col justify-center'
                  }
                >
                  {section.kicker && (
                    <p
                      className="text-xs font-medium tracking-wide mb-4"
                      style={{ color: theme.secondaryColor }}
                    >
                      {section.kicker}
                    </p>
                  )}
                  <h1
                    className={`font-display text-balance text-[clamp(2.25rem,4.5vw,3.9rem)] font-bold leading-[1.04] tracking-tight ${headingStyleClass}`}
                    style={{ color: theme.textPrimary }}
                  >
                    {section.heading}{' '}
                    {section.headingAccent && (
                      <span
                        className="block sm:inline"
                        style={{ color: theme.secondaryColor }}
                      >
                        {section.headingAccent}
                      </span>
                    )}
                  </h1>
                  {section.subheading && (
                    <p
                      className="mt-5 max-w-xl text-base leading-relaxed"
                      style={{ color: theme.textSecondary }}
                    >
                      {section.subheading}
                    </p>
                  )}
                  {section.buttons.length > 0 && (
                    <div
                      className={`mt-8 flex flex-wrap items-center gap-3.5 ${
                        section.alignment === 'center' ? 'justify-center' : ''
                      }`}
                    >
                      {section.buttons.map((btn) => (
                        <ActionButton
                          key={btn.id}
                          btn={btn}
                          theme={theme}
                          isPreviewMode={isPreviewMode}
                          openSearch={openSearch}
                        />
                      ))}
                    </div>
                  )}
                </div>

                {media && (
                  <div className={section.alignment === 'center' ? 'w-full max-w-5xl' : 'lg:col-span-6'}>
                    <div className="h-full" style={shadowStyle}>
                      <EditableImageBox
                        media={media}
                        fallbackUrl={GENERATED_BANNERS.hero}
                        eager
                        cardRadius={theme.cardRadius}
                        className="h-full min-h-[300px] lg:min-h-[410px]"
                      >
                        {(captionDate || captionTitle) && (
                          <div className="absolute bottom-4 left-4 right-4 sm:bottom-5 sm:left-5 sm:right-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-lg border border-white/15 bg-[#060B14]/78 backdrop-blur-md px-4 py-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Calendar className="h-4 w-4 shrink-0" style={{ color: theme.secondaryColor }} />
                              <div className="min-w-0 truncate text-xs sm:text-sm">
                                {captionDate && (
                                  <span
                                    className="font-mono-nums font-medium"
                                    style={{ color: theme.secondaryColor }}
                                  >
                                    {captionDate}
                                  </span>
                                )}
                                {captionDate && captionTitle && (
                                  <span className="mx-2 text-white/30">|</span>
                                )}
                                <span className="text-white font-medium">{captionTitle}</span>
                              </div>
                            </div>
                            {captionActionLabel &&
                              (isPreviewMode ? (
                                <span
                                  className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-semibold text-white shrink-0"
                                  style={{ backgroundColor: theme.primaryColor }}
                                >
                                  {captionActionLabel}
                                  <ArrowRight className="h-3 w-3" />
                                </span>
                              ) : (
                                <Link
                                  to={captionActionHref}
                                  className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-semibold text-white shrink-0 hover:opacity-90 transition-opacity"
                                  style={{ backgroundColor: theme.primaryColor }}
                                >
                                  {captionActionLabel}
                                  <ArrowUpRight className="h-3.5 w-3.5" />
                                </Link>
                              ))}
                          </div>
                        )}
                      </EditableImageBox>
                    </div>
                  </div>
                )}
              </div>

              {/* Metrics Strip */}
              <div
                className="mt-12 grid grid-cols-2 lg:grid-cols-4 border-t pt-8 lg:divide-x"
                style={{ borderColor: `${theme.borderColor}99` }}
              >
                {[
                  { label: 'Published projects', val: projects.length, dur: 850 },
                  { label: 'Featured innovations', val: featured.length, dur: 950 },
                  { label: 'Public photo albums', val: albums.length, dur: 1050 },
                  { label: 'Development updates', val: updates.length, dur: 1150 },
                ].map((m, idx) => (
                  <div
                    key={m.label}
                    className={`${idx === 0 ? 'pb-4 lg:pb-0 lg:pr-8' : idx === 1 ? 'pb-4 lg:pb-0 lg:px-8' : idx === 2 ? 'pt-4 lg:pt-0 lg:px-8 border-t lg:border-t-0' : 'pt-4 lg:pt-0 lg:pl-8 border-t lg:border-t-0'}`}
                    style={{ borderColor: `${theme.borderColor}66` }}
                  >
                    <div
                      className="text-3xl sm:text-4xl font-semibold tracking-tight"
                      style={{ color: theme.textPrimary }}
                    >
                      <CountUpNumber
                        value={m.val}
                        loading={loading}
                        durationMs={m.dur}
                        triggerOnView={false}
                      />
                    </div>
                    <div className="mt-1.5 text-xs" style={{ color: theme.textSecondary }}>
                      {m.label}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
      }

      case 'four_platforms':
        return (
          <div className={`mx-auto ${maxWClass} px-5 sm:px-8 ${padClass}`}>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div className="max-w-2xl">
                {section.kicker && (
                  <p className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: theme.secondaryColor }}>
                    {section.kicker}
                  </p>
                )}
                <div className="flex items-center gap-2.5">
                  <span
                    className="inline-block h-6 w-1.5 -skew-x-12 rounded-[2px]"
                    style={{ backgroundColor: theme.secondaryColor }}
                    aria-hidden="true"
                  />
                  <h2
                    className={`font-display text-2xl sm:text-4xl font-bold tracking-tight ${headingStyleClass}`}
                    style={{ color: theme.textPrimary }}
                  >
                    {section.heading}{' '}
                    {section.headingAccent && (
                      <span style={{ color: theme.secondaryColor }}>{section.headingAccent}</span>
                    )}
                  </h2>
                </div>
                {section.subheading && (
                  <p className="mt-2.5 text-sm sm:text-base" style={{ color: theme.textSecondary }}>
                    {section.subheading}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {section.buttons.map((b) => (
                  <ActionButton key={b.id} btn={b} theme={theme} isPreviewMode={isPreviewMode} openSearch={openSearch} />
                ))}
              </div>
            </div>
            <FourPlatformsShowcase
              theme={theme}
              effects={siteConfig.effects}
              isPreviewMode={isPreviewMode}
            />
          </div>
        );

      case 'ai_ecosystem':
        return (
          <div className={`mx-auto ${maxWClass} px-5 sm:px-8 ${padClass}`}>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div className="max-w-2xl">
                {section.kicker && (
                  <p className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: theme.secondaryColor }}>
                    {section.kicker}
                  </p>
                )}
                <h2
                  className={`font-display text-2xl sm:text-4xl font-bold tracking-tight ${headingStyleClass}`}
                  style={{ color: theme.textPrimary }}
                >
                  {section.heading}{' '}
                  {section.headingAccent && (
                    <span style={{ color: theme.secondaryColor }}>{section.headingAccent}</span>
                  )}
                </h2>
                {section.subheading && (
                  <p className="mt-2.5 text-sm sm:text-base" style={{ color: theme.textSecondary }}>
                    {section.subheading}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {section.buttons.map((b) => (
                  <ActionButton key={b.id} btn={b} theme={theme} isPreviewMode={isPreviewMode} openSearch={openSearch} />
                ))}
              </div>
            </div>
            <AiEcosystemShowcase theme={theme} effects={siteConfig.effects} />
          </div>
        );

      case 'executives':
        return (
          <div className={`mx-auto ${maxWClass} px-5 sm:px-8 ${padClass}`}>
            <div className="max-w-2xl mx-auto text-center mb-12">
              {section.kicker && (
                <p className="text-xs font-semibold uppercase tracking-[0.2em] mb-2" style={{ color: theme.secondaryColor }}>
                  {section.kicker}
                </p>
              )}
              <h2
                className={`font-display text-2xl sm:text-4xl font-bold tracking-tight ${headingStyleClass}`}
                style={{ color: theme.textPrimary }}
              >
                {section.heading}{' '}
                {section.headingAccent && (
                  <span style={{ color: theme.secondaryColor }}>{section.headingAccent}</span>
                )}
              </h2>
              {section.subheading && (
                <p className="mt-2.5 text-sm sm:text-base" style={{ color: theme.textSecondary }}>
                  {section.subheading}
                </p>
              )}
            </div>
            <ExecutivesShowcase
              executives={siteConfig.executives}
              theme={theme}
              isPreviewMode={isPreviewMode}
            />
          </div>
        );

      case 'intro':
        return (
          <div className={`mx-auto ${maxWClass} px-5 sm:px-8 ${padClass}`}>
            <div
              className={
                section.alignment === 'center'
                  ? 'max-w-3xl mx-auto text-center space-y-5'
                  : 'grid grid-cols-1 lg:grid-cols-12 gap-8 items-start'
              }
            >
              <div className={section.alignment === 'center' ? '' : 'lg:col-span-5'}>
                {section.kicker && (
                  <div className="text-xs font-medium mb-2" style={{ color: theme.secondaryColor }}>
                    {section.kicker}
                  </div>
                )}
                <h2
                  className={`font-display text-2xl sm:text-3xl font-semibold tracking-tight text-balance ${headingStyleClass}`}
                  style={{ color: theme.textPrimary }}
                >
                  {section.heading}
                </h2>
              </div>
              <div className={section.alignment === 'center' ? '' : 'lg:col-span-7'}>
                {section.body && (
                  <p className="text-base leading-relaxed max-w-2xl" style={{ color: theme.textSecondary }}>
                    {section.body}
                  </p>
                )}
                {section.buttons.length > 0 && (
                  <div className="mt-6 flex flex-wrap gap-3">
                    {section.buttons.map((b) => (
                      <ActionButton key={b.id} btn={b} theme={theme} isPreviewMode={isPreviewMode} openSearch={openSearch} />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        );

      case 'featured_projects': {
        const useBento = theme.cardLayout === 'bento';
        return (
          <div className={`mx-auto ${maxWClass} px-5 sm:px-8 ${padClass}`}>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div className={`flex flex-col ${alignTextClass}`}>
                <div className="flex items-center gap-2.5">
                  <span
                    className="inline-block h-5 w-1.5 -skew-x-12 rounded-[2px]"
                    style={{ backgroundColor: theme.secondaryColor }}
                    aria-hidden="true"
                  />
                  <h2
                    className={`font-display text-2xl sm:text-3xl font-semibold tracking-tight ${headingStyleClass}`}
                    style={{ color: theme.textPrimary }}
                  >
                    {section.heading}
                  </h2>
                </div>
                {section.subheading && (
                  <p className="mt-2 text-sm" style={{ color: theme.textSecondary }}>
                    {section.subheading}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {section.buttons.map((b) => (
                  <ActionButton key={b.id} btn={b} theme={theme} isPreviewMode={isPreviewMode} openSearch={openSearch} />
                ))}
              </div>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 h-96 rounded-xl border border-[#252D3C] bg-[#11151D] animate-pulse" />
                <div className="lg:col-span-5 flex flex-col gap-6">
                  <div className="h-44 rounded-xl border border-[#252D3C] bg-[#11151D] animate-pulse" />
                  <div className="h-44 rounded-xl border border-[#252D3C] bg-[#11151D] animate-pulse" />
                </div>
              </div>
            ) : featured.length === 0 ? (
              <div
                className="border p-10 text-center"
                style={{
                  ...cardRadiusStyle,
                  borderColor: theme.borderColor,
                  backgroundColor: theme.surfaceColor,
                }}
              >
                <p className="text-base font-medium" style={{ color: theme.textPrimary }}>
                  No published projects are live yet.
                </p>
                <p className="mt-2 text-sm" style={{ color: theme.textSecondary }}>
                  Sign in through the Admin Portal to publish featured releases.
                </p>
              </div>
            ) : useBento ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                {featured[0] &&
                  linkWrap(
                    `/projects/${featured[0].slug}`,
                    'group executive-card lg:col-span-7 relative flex flex-col justify-end overflow-hidden min-h-[390px]',
                    <>
                      <SafeImage
                        src={getShowcaseCover(featured[0])}
                        alt={featured[0].title}
                        className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.035]"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#07090D]/95 via-[#07090D]/55 to-[#07090D]/10" />
                      <div className="relative p-7 sm:p-8">
                        <div className="flex items-center gap-4 mb-4">
                          <ProjectEmblem logoUrl={featured[0].logoUrl} title={featured[0].title} size="md" />
                          <div className="text-xs text-[#D0D9E6]">
                            <span>{featured[0].developmentStatus}</span>
                            <span className="mx-2 text-[#526078]">·</span>
                            <span className="font-mono-nums">{featured[0].year || '2026'}</span>
                          </div>
                        </div>
                        <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#F6F9FD] text-balance">
                          {featured[0].title}
                        </h3>
                        <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#C8D3E3]">
                          {featured[0].shortDescription}
                        </p>
                        <div
                          className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium group-hover:text-white transition-colors"
                          style={{ color: theme.secondaryColor }}
                        >
                          Explore Platform & 3D PCB
                          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                        </div>
                      </div>
                    </>,
                  )}
                <div className="lg:col-span-5 flex flex-col gap-6">
                  {featured.slice(1, 3).map((proj) =>
                    linkWrap(
                      `/projects/${proj.slug}`,
                      'group executive-card relative flex-1 flex flex-col justify-end overflow-hidden min-h-[195px]',
                      <>
                        <SafeImage
                          src={getShowcaseCover(proj)}
                          alt={proj.title}
                          className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#07090D]/95 via-[#07090D]/62 to-[#07090D]/15" />
                        <div className="relative p-6">
                          <div className="flex items-center gap-3.5 mb-2.5">
                            <ProjectEmblem logoUrl={proj.logoUrl} title={proj.title} size="sm" />
                            <div className="text-xs text-[#D0D9E6]">
                              <span>{proj.developmentStatus}</span>
                              <span className="mx-2 text-[#526078]">·</span>
                              <span className="font-mono-nums">{proj.year || '2026'}</span>
                            </div>
                          </div>
                          <h3 className="font-display text-xl font-semibold text-[#F6F9FD]">{proj.title}</h3>
                          <p className="mt-1.5 text-sm text-[#C8D3E3] line-clamp-2">{proj.shortDescription}</p>
                        </div>
                      </>,
                      proj.id,
                    ),
                  )}
                </div>
              </div>
            ) : (
              <div className={`grid ${theme.cardLayout === 'grid-2' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1 md:grid-cols-3'} gap-6`}>
                {featured.map((proj) =>
                  linkWrap(
                    `/projects/${proj.slug}`,
                    'group executive-card relative flex flex-col justify-end overflow-hidden min-h-[260px]',
                    <>
                      <SafeImage
                        src={getShowcaseCover(proj)}
                        alt={proj.title}
                        className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#07090D]/95 via-[#07090D]/60 to-[#07090D]/15" />
                      <div className="relative p-6">
                        <div className="flex items-center gap-3 mb-2.5">
                          <ProjectEmblem logoUrl={proj.logoUrl} title={proj.title} size="sm" />
                          <div className="text-xs text-[#D0D9E6]">{proj.developmentStatus}</div>
                        </div>
                        <h3 className="font-display text-xl font-semibold text-[#F6F9FD]">{proj.title}</h3>
                        <p className="mt-1.5 text-sm text-[#C8D3E3] line-clamp-2">{proj.shortDescription}</p>
                      </div>
                    </>,
                    proj.id,
                  ),
                )}
              </div>
            )}
          </div>
        );
      }

      case 'portfolio_grid':
        if (projects.length === 0 && !isPreviewMode) return null;
        return (
          <div className={`mx-auto ${maxWClass} px-5 sm:px-8 ${padClass}`}>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div>
                <div className="flex items-center gap-2.5">
                  <span
                    className="inline-block h-5 w-1.5 -skew-x-12 rounded-[2px]"
                    style={{ backgroundColor: theme.primaryColor }}
                    aria-hidden="true"
                  />
                  <h2
                    className={`font-display text-2xl sm:text-3xl font-semibold tracking-tight ${headingStyleClass}`}
                    style={{ color: theme.textPrimary }}
                  >
                    {section.heading}
                  </h2>
                </div>
                {section.subheading && (
                  <p className="mt-2 text-sm" style={{ color: theme.textSecondary }}>
                    {section.subheading}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {section.buttons.map((b) => (
                  <ActionButton key={b.id} btn={b} theme={theme} isPreviewMode={isPreviewMode} openSearch={openSearch} />
                ))}
              </div>
            </div>

            <div className={`grid ${getGridColumnsClass(section.columns)} gap-5 sm:gap-6`}>
              {projects.map((proj) =>
                linkWrap(
                  `/projects/${proj.slug}`,
                  'group executive-card flex flex-col overflow-hidden',
                  <>
                    <div
                      className="relative aspect-[16/10] overflow-hidden border-b bg-[#07090D]"
                      style={{ borderColor: theme.borderColor }}
                    >
                      <SafeImage
                        src={getShowcaseCover(proj)}
                        alt={proj.title}
                        fallbackLabel={proj.title}
                        className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07090D]/45 via-transparent to-transparent" />
                    </div>
                    <div className="flex flex-1 flex-col p-5">
                      <div className="flex items-center gap-3 mb-3">
                        <ProjectEmblem logoUrl={proj.logoUrl} title={proj.title} size="sm" />
                        <div className="min-w-0 text-xs truncate" style={{ color: theme.textSecondary }}>
                          <span>{proj.developmentStatus}</span>
                          {proj.versionLabel && (
                            <>
                              <span className="mx-1.5 opacity-50">·</span>
                              <span>{proj.versionLabel}</span>
                            </>
                          )}
                        </div>
                      </div>
                      <h3
                        className="font-display text-lg font-semibold group-hover:text-white"
                        style={{ color: theme.textPrimary }}
                      >
                        {proj.title}
                      </h3>
                      <p
                        className="mt-2 flex-1 text-sm leading-relaxed line-clamp-2"
                        style={{ color: theme.textSecondary }}
                      >
                        {proj.shortDescription}
                      </p>
                      <div
                        className="mt-5 pt-4 border-t flex items-center justify-between text-xs font-medium"
                        style={{ borderColor: `${theme.borderColor}99`, color: theme.secondaryColor }}
                      >
                        <span className="group-hover:text-[var(--ramti-text)] transition-colors">View Project</span>
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </div>
                    </div>
                  </>,
                  proj.id,
                ),
              )}
            </div>
          </div>
        );

      case 'updates':
        if (latestUpdates.length === 0 && !isPreviewMode) return null;
        return (
          <div className={`mx-auto ${maxWClass} px-5 sm:px-8 ${padClass}`}>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div>
                <h2
                  className={`font-display text-2xl sm:text-3xl font-semibold tracking-tight ${headingStyleClass}`}
                  style={{ color: theme.textPrimary }}
                >
                  {section.heading}
                </h2>
                {section.subheading && (
                  <p className="mt-2 text-sm" style={{ color: theme.textSecondary }}>
                    {section.subheading}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {section.buttons.map((b) => (
                  <ActionButton key={b.id} btn={b} theme={theme} isPreviewMode={isPreviewMode} openSearch={openSearch} />
                ))}
              </div>
            </div>
            <div
              className="divide-y border-t border-b"
              style={{ borderColor: theme.borderColor }}
            >
              {latestUpdates.map((upd) => (
                <div
                  key={upd.id}
                  className="py-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-baseline"
                  style={{ borderColor: theme.borderColor }}
                >
                  <div className="md:col-span-3 text-xs" style={{ color: theme.textSecondary }}>
                    <span className="font-mono-nums">{upd.displayDate}</span>
                    <span className="mx-2 opacity-50">·</span>
                    <span>{upd.updateCategory}</span>
                  </div>
                  <div className="md:col-span-6">
                    <h3 className="font-display text-lg font-semibold" style={{ color: theme.textPrimary }}>
                      {upd.title}
                    </h3>
                    {upd.summary && (
                      <p className="mt-1.5 text-sm leading-relaxed" style={{ color: theme.textSecondary }}>
                        {upd.summary}
                      </p>
                    )}
                  </div>
                  <div className="md:col-span-3 md:text-right text-xs" style={{ color: theme.textSecondary }}>
                    {upd.projectTitle || siteConfig.brand.wordmark}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );

      case 'albums':
        if (displayAlbums.length === 0 && !isPreviewMode) return null;
        return (
          <div className={`mx-auto ${maxWClass} px-5 sm:px-8 ${padClass}`}>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div>
                <h2
                  className={`font-display text-2xl sm:text-3xl font-semibold tracking-tight ${headingStyleClass}`}
                  style={{ color: theme.textPrimary }}
                >
                  {section.heading}
                </h2>
                {section.subheading && (
                  <p className="mt-2 text-sm" style={{ color: theme.textSecondary }}>
                    {section.subheading}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {section.buttons.map((b) => (
                  <ActionButton key={b.id} btn={b} theme={theme} isPreviewMode={isPreviewMode} openSearch={openSearch} />
                ))}
              </div>
            </div>
            <div className={`grid ${getGridColumnsClass(section.columns)} gap-6`}>
              {displayAlbums.map((album) =>
                linkWrap(
                  `/gallery?album=${encodeURIComponent(album.id)}`,
                  'group executive-card overflow-hidden',
                  <>
                    <div
                      className="relative aspect-[4/3] overflow-hidden border-b bg-[#07090D]"
                      style={{ borderColor: theme.borderColor }}
                    >
                      <SafeImage
                        src={album.coverUrl}
                        alt={album.title}
                        fallbackLabel={album.title}
                        className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                      />
                    </div>
                    <div className="p-5">
                      <div className="text-xs" style={{ color: theme.textSecondary }}>
                        <span>{album.projectTitle || 'Portfolio'}</span>
                        <span className="mx-2 opacity-50">·</span>
                        <CountUpNumber value={album.photoCount} suffix=" photos" durationMs={750} />
                      </div>
                      <h3 className="mt-2 font-display text-lg font-semibold" style={{ color: theme.textPrimary }}>
                        {album.title}
                      </h3>
                    </div>
                  </>,
                  album.id,
                ),
              )}
            </div>
          </div>
        );

      case 'benchmarks':
        return (
          <div className={`mx-auto ${maxWClass} px-5 sm:px-8 ${padClass} space-y-10`}>
            <div className="max-w-2xl">
              <h2
                className={`font-display text-2xl sm:text-3xl font-semibold tracking-tight ${headingStyleClass}`}
                style={{ color: theme.textPrimary }}
              >
                {section.heading}
              </h2>
              {section.subheading && (
                <p className="mt-2 text-sm" style={{ color: theme.textSecondary }}>
                  {section.subheading}
                </p>
              )}
            </div>
            <LabBenchmarksSection compact />
          </div>
        );

      case 'hardware_3d':
      case 'custom_showcase': {
        const media = section.media;
        return (
          <div className={`mx-auto ${maxWClass} px-5 sm:px-8 ${padClass}`}>
            <div
              className="grid grid-cols-1 lg:grid-cols-12 overflow-hidden border items-stretch"
              style={{
                ...cardRadiusStyle,
                ...shadowStyle,
                borderColor: theme.borderColor,
                backgroundColor: theme.surfaceColor,
              }}
            >
              <div className="lg:col-span-6 p-7 sm:p-10 flex flex-col justify-center">
                {section.kicker && (
                  <div className="text-xs font-medium mb-2" style={{ color: theme.secondaryColor }}>
                    {section.kicker}
                  </div>
                )}
                <h2
                  className={`font-display text-2xl sm:text-3xl font-semibold tracking-tight text-balance ${headingStyleClass}`}
                  style={{ color: theme.textPrimary }}
                >
                  {section.heading}{' '}
                  {section.headingAccent && (
                    <span style={{ color: theme.secondaryColor }}>{section.headingAccent}</span>
                  )}
                </h2>
                {(section.subheading || section.body) && (
                  <p
                    className="mt-3 text-sm sm:text-base leading-relaxed max-w-lg"
                    style={{ color: theme.textSecondary }}
                  >
                    {section.body || section.subheading}
                  </p>
                )}
                {section.buttons.length > 0 && (
                  <div className="mt-6 flex flex-wrap items-center gap-3">
                    {section.buttons.map((b) => (
                      <ActionButton key={b.id} btn={b} theme={theme} isPreviewMode={isPreviewMode} openSearch={openSearch} />
                    ))}
                  </div>
                )}
              </div>
              <div className="lg:col-span-6 border-t lg:border-t-0 lg:border-l" style={{ borderColor: theme.borderColor }}>
                {media ? (
                  <EditableImageBox
                    media={media}
                    fallbackUrl={GENERATED_BANNERS.mtiMechatronics}
                    cardRadius={0}
                    className="h-full border-0"
                  />
                ) : (
                  <div className="h-full min-h-[240px] flex items-center justify-center text-xs text-[var(--ramti-muted)]">
                    No media configured
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      }

      case 'custom_banner': {
        const media = section.media;
        return (
          <div className={`mx-auto ${maxWClass} px-5 sm:px-8 ${padClass}`}>
            <div
              className="relative overflow-hidden border"
              style={{
                ...cardRadiusStyle,
                ...shadowStyle,
                borderColor: theme.borderColor,
              }}
            >
              {media?.url && (
                <SafeImage
                  src={media.url}
                  alt={media.alt || section.heading}
                  className="absolute inset-0 h-full w-full object-cover"
                  style={{
                    objectPosition: `${media.focalX}% ${media.focalY}%`,
                    transform: `scale(${media.zoom})`,
                  }}
                />
              )}
              <div
                className="absolute inset-0"
                style={{
                  backgroundColor: media?.overlayColor || '#060B14',
                  opacity: media?.overlayOpacity ?? 0.65,
                }}
              />
              <div
                className={`relative px-7 py-16 sm:px-14 sm:py-20 flex flex-col ${alignTextClass} ${
                  section.alignment === 'center' ? 'mx-auto max-w-3xl' : 'max-w-2xl'
                }`}
              >
                {section.kicker && (
                  <div className="text-xs font-medium tracking-wide mb-3" style={{ color: theme.secondaryColor }}>
                    {section.kicker}
                  </div>
                )}
                <h2
                  className={`font-display text-3xl sm:text-4xl font-bold tracking-tight text-balance ${headingStyleClass}`}
                  style={{ color: theme.textPrimary }}
                >
                  {section.heading}{' '}
                  {section.headingAccent && (
                    <span style={{ color: theme.secondaryColor }}>{section.headingAccent}</span>
                  )}
                </h2>
                {(section.subheading || section.body) && (
                  <p className="mt-4 text-base leading-relaxed" style={{ color: theme.textSecondary }}>
                    {section.subheading || section.body}
                  </p>
                )}
                {section.buttons.length > 0 && (
                  <div className={`mt-8 flex flex-wrap gap-3.5 ${section.alignment === 'center' ? 'justify-center' : ''}`}>
                    {section.buttons.map((b) => (
                      <ActionButton key={b.id} btn={b} theme={theme} isPreviewMode={isPreviewMode} openSearch={openSearch} />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      }

      case 'tech_pillars':
        return (
          <div className={`mx-auto ${maxWClass} px-5 sm:px-8 ${padClass}`}>
            {section.heading && (
              <h2
                className={`font-display text-2xl sm:text-3xl font-semibold tracking-tight mb-8 ${headingStyleClass}`}
                style={{ color: theme.textPrimary }}
              >
                {section.heading}
              </h2>
            )}
            <div className={`grid ${getGridColumnsClass(section.columns === 1 ? 1 : 2)} gap-x-12 gap-y-10`}>
              {techPillars.map((pillar) => (
                <div
                  key={pillar.index}
                  className="border-t pt-6"
                  style={{ borderColor: theme.borderColor }}
                >
                  <div className="font-mono-nums text-xs mb-2" style={{ color: theme.secondaryColor }}>
                    {pillar.index}.
                  </div>
                  <h3 className="font-display text-xl font-semibold" style={{ color: theme.textPrimary }}>
                    {pillar.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed" style={{ color: theme.textSecondary }}>
                    {pillar.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        );

      case 'about_cta':
        return (
          <div className={`mx-auto ${maxWClass} px-5 sm:px-8 ${padClass}`}>
            <div
              className={
                section.alignment === 'center'
                  ? 'max-w-3xl mx-auto text-center flex flex-col items-center gap-6'
                  : 'grid grid-cols-1 lg:grid-cols-12 gap-10 items-center'
              }
            >
              <div className={section.alignment === 'center' ? '' : 'lg:col-span-7'}>
                <h2
                  className={`font-display text-2xl sm:text-3xl font-semibold tracking-tight text-balance ${headingStyleClass}`}
                  style={{ color: theme.textPrimary }}
                >
                  {section.heading}
                </h2>
                {section.body && (
                  <p
                    className="mt-4 max-w-2xl text-sm sm:text-base leading-relaxed"
                    style={{ color: theme.textSecondary }}
                  >
                    {section.body}
                  </p>
                )}
              </div>
              <div
                className={
                  section.alignment === 'center'
                    ? 'flex flex-wrap justify-center gap-3.5'
                    : 'lg:col-span-5 flex flex-col sm:flex-row lg:flex-col items-start lg:items-end gap-4'
                }
              >
                {section.buttons.map((b) => (
                  <ActionButton key={b.id} btn={b} theme={theme} isPreviewMode={isPreviewMode} openSearch={openSearch} />
                ))}
              </div>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  const inner = renderInner();
  if (!inner) return null;

  return (
    <section
      className={`relative ${bgProps.className} ${vis.className} ${
        isPreviewMode ? 'cursor-pointer transition-shadow group/preview-sec' : ''
      } ${!section.visible || vis.hiddenInPreview ? 'opacity-40 grayscale' : ''}`}
      style={bgProps.style}
      onClick={
        isPreviewMode
          ? (e) => {
              e.stopPropagation();
              onSelectSection?.(section.id);
            }
          : undefined
      }
    >
      {inner}

      {isPreviewMode && (
        <>
          <div
            className={`pointer-events-none absolute inset-0 border-2 transition-colors ${
              isSelected
                ? 'border-[#22D3EE] bg-[#22D3EE]/[0.03]'
                : 'border-transparent group-hover/preview-sec:border-[#2E8BFF]/55'
            }`}
          />
          <div
            className={`absolute top-2 left-3 z-20 flex items-center gap-1 rounded-md border border-[#252D3C] bg-[#060B14]/95 px-2.5 py-1 text-[11px] font-medium shadow-lg backdrop-blur-md transition-opacity ${
              isSelected ? 'opacity-100' : 'opacity-0 group-hover/preview-sec:opacity-100'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <span className="text-[#22D3EE] font-mono-nums mr-1">#{sectionIndex + 1}</span>
            <span className="text-[#F1F5FA] mr-2 max-w-[160px] truncate">{section.label}</span>
            {!section.visible && (
              <span className="text-amber-300 text-[10px] mr-1">(Hidden)</span>
            )}
            {vis.hiddenInPreview && section.visible && (
              <span className="text-amber-300 text-[10px] mr-1">(Hidden on {previewViewport})</span>
            )}
            <button
              type="button"
              disabled={sectionIndex === 0}
              onClick={() => onQuickAction?.('up', section.id)}
              title="Move section up"
              className="p-1 text-[#93A0B4] hover:text-white disabled:opacity-30"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={sectionIndex === totalSections - 1}
              onClick={() => onQuickAction?.('down', section.id)}
              title="Move section down"
              className="p-1 text-[#93A0B4] hover:text-white disabled:opacity-30"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onQuickAction?.('duplicate', section.id)}
              title="Duplicate section"
              className="p-1 text-[#93A0B4] hover:text-white"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onQuickAction?.('toggle', section.id)}
              title={section.visible ? 'Hide section' : 'Show section'}
              className="p-1 text-[#93A0B4] hover:text-white"
            >
              {section.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              disabled={totalSections <= 1}
              onClick={() => onQuickAction?.('delete', section.id)}
              title="Delete section"
              className="p-1 text-red-400 hover:text-red-300 disabled:opacity-30"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </>
      )}
    </section>
  );
};
