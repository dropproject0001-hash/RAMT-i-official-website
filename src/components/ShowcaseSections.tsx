import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Cpu,
  FlaskConical,
  Gauge,
  GraduationCap,
  Layers,
  Mail,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import {
  FOUR_PLATFORMS_CATALOG,
  type VisualEffectsConfig,
  type VisualExecutiveProfile,
  type VisualThemeTokens,
} from '../lib/visualConfig';
import { useSound } from '../contexts/SoundContext';
import { useTheme } from '../contexts/ThemeContext';
import { SafeImage } from './SafeImage';
import { AutoSyncTelemetryChart } from './AutoSyncTelemetryChart';

const STATUS_DOT: Record<string, { dot: string; text: string; bg: string; border: string }> = {
  emerald: {
    dot: 'bg-emerald-400',
    text: 'text-emerald-200',
    bg: 'bg-emerald-500/12',
    border: 'border-emerald-400/35',
  },
  cyan: {
    dot: 'bg-cyan-400',
    text: 'text-cyan-200',
    bg: 'bg-cyan-500/12',
    border: 'border-cyan-400/35',
  },
  blue: {
    dot: 'bg-sky-400',
    text: 'text-sky-200',
    bg: 'bg-sky-500/12',
    border: 'border-sky-400/35',
  },
  violet: {
    dot: 'bg-violet-400',
    text: 'text-violet-200',
    bg: 'bg-violet-500/12',
    border: 'border-violet-400/35',
  },
};

const PLATFORM_ICONS = [Wrench, Cpu, Gauge, GraduationCap];

export const FourPlatformsShowcase: React.FC<{
  theme: VisualThemeTokens;
  effects: VisualEffectsConfig;
  isPreviewMode: boolean;
}> = ({ theme, effects, isPreviewMode }) => {
  const { playSound } = useSound();
  const { isLight } = useTheme();
  const sweepClass = effects.enabled && effects.cardLightSweep && !effects.lowEffectsMode && !isLight ? 'ramti-sweep-card' : '';

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      {FOUR_PLATFORMS_CATALOG.map((plat, idx) => {
        const Icon = PLATFORM_ICONS[idx] || Layers;
        const tone = STATUS_DOT[plat.statusTone] || STATUS_DOT.blue;

        const inner = (
          <>
            <div className="relative aspect-[16/9] overflow-hidden border-b border-[#1F314D] bg-[#060B14]">
              <SafeImage
                src={plat.banner}
                alt={plat.title}
                className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.05]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#060B14] via-[#060B14]/45 to-transparent" />
              <div className="absolute top-3.5 left-4 right-4 flex items-center justify-between gap-2">
                <span className="font-mono-nums text-[11px] font-semibold tracking-wider text-white/90 bg-[#060B14]/70 border border-white/15 px-2.5 py-1 rounded backdrop-blur-md">
                  {plat.code}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-medium backdrop-blur-md ${tone.bg} ${tone.border} ${tone.text}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
                  {plat.statusLabel}
                </span>
              </div>
              <div className="absolute bottom-3.5 left-4 right-4 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] text-[#B8CAE2] truncate">{plat.category}</div>
                  <h3 className="font-display text-xl sm:text-2xl font-bold text-[#F6F9FD] tracking-tight">
                    {plat.title}
                  </h3>
                </div>
                <span
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-[#060B14]/75 shrink-0 backdrop-blur-md transition-transform group-hover:scale-105"
                  style={{ color: theme.secondaryColor }}
                >
                  <Icon className="h-5 w-5" />
                </span>
              </div>
            </div>

            <div className="p-5 sm:p-6 flex flex-1 flex-col gap-4">
              <p className="text-sm leading-relaxed" style={{ color: theme.textSecondary }}>
                {plat.description}
              </p>
              <ul className={`space-y-1.5 text-xs ${isLight ? 'text-[#1E293B]' : 'text-[#C8D7EC]'}`}>
                {plat.highlights.map((h) => (
                  <li key={h} className="flex items-start gap-2">
                    <span
                      className="mt-1.5 h-1.5 w-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: theme.secondaryColor }}
                    />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
              <div
                className="mt-auto pt-4 border-t flex items-center justify-between text-xs font-semibold"
                style={{ borderColor: `${theme.borderColor}99`, color: theme.secondaryColor }}
              >
                <span>Open Authorized Platform Page</span>
                <span className="inline-flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                  Launch Details <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </div>
          </>
        );

        const cardCls = `group executive-card flex flex-col overflow-hidden ${sweepClass}`;
        if (isPreviewMode) {
          return (
            <div key={plat.id} className={cardCls} style={{ borderRadius: `${theme.cardRadius}px` }}>
              {inner}
            </div>
          );
        }
        return (
          <Link
            key={plat.id}
            to={plat.href}
            onMouseEnter={() => playSound('card-hover')}
            onClick={() => playSound('diagnostic-click')}
            className={cardCls}
            style={{ borderRadius: `${theme.cardRadius}px` }}
          >
            {inner}
          </Link>
        );
      })}
      </div>

      {/* Live AutoSync D3 Telemetry Preview */}
      <AutoSyncTelemetryChart variant="compact" isPreviewMode={isPreviewMode} />
    </div>
  );
};

const AI_NODES = [
  {
    id: 'ai-search',
    title: 'Hub Catalog Search & Technical Assistant',
    status: 'Active · Implemented',
    tone: 'emerald' as const,
    detail:
      'Instant catalog search across published projects, albums, updates, and public documentation via ⌘K with optional AI-assisted technical lookup.',
    icon: Sparkles,
  },
  {
    id: 'ai-diag',
    title: 'Diagnostic Analysis & Engineering Workflows',
    status: 'Active · Platform-Integrated',
    tone: 'cyan' as const,
    detail:
      'Structured fault tracing, OEM reference indexing, circuit simulation workflows, and DTC decoding across the four RAMTi applications.',
    icon: Cpu,
  },
  {
    id: 'ai-roadmap',
    title: 'Predictive Anomaly & Calibration Copilots',
    status: 'Planned · Experimental R&D',
    tone: 'violet' as const,
    detail:
      'Future research track exploring automated bench-trace anomaly highlighting and guided calibration checks—not yet presented as live production automation.',
    icon: FlaskConical,
  },
];

export const AiEcosystemShowcase: React.FC<{
  theme: VisualThemeTokens;
  effects: VisualEffectsConfig;
}> = ({ theme, effects }) => {
  const { isLight } = useTheme();
  const animateFlow = effects.enabled && !effects.lowEffectsMode;

  return (
    <div className="space-y-8">
      {/* Connected Data Flow Diagram */}
      <div
        className="relative overflow-hidden rounded-2xl border p-6 sm:p-8"
        style={{
          borderColor: `${theme.secondaryColor}40`,
          backgroundColor: `${theme.bgBase}CC`,
        }}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-4 space-y-2.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold" style={{ color: theme.secondaryColor }}>
              <Sparkles className="h-4 w-4" />
              RAMTi Ecosystem Topology
            </div>
            <p className="text-sm leading-relaxed" style={{ color: theme.textSecondary }}>
              Four independent engineering applications linked through one central presentation hub—with clear distinction between active capabilities and ongoing research.
            </p>
          </div>

          <div className="lg:col-span-8">
            <svg
              viewBox="0 0 640 180"
              className="w-full h-auto"
              role="img"
              aria-label="Diagram connecting RAMTi Innovation Hub to four independent engineering platforms"
            >
              {/* Connecting lines */}
              <path
                d="M120 90 C210 90, 210 30, 310 30"
                fill="none"
                stroke={theme.secondaryColor}
                strokeWidth="1.6"
                strokeOpacity="0.6"
                className={animateFlow ? 'ramti-data-flow' : undefined}
              />
              <path
                d="M120 90 C210 90, 210 70, 310 70"
                fill="none"
                stroke={theme.primaryColor}
                strokeWidth="1.6"
                strokeOpacity="0.7"
                className={animateFlow ? 'ramti-data-flow' : undefined}
              />
              <path
                d="M120 90 C210 90, 210 110, 310 110"
                fill="none"
                stroke={theme.secondaryColor}
                strokeWidth="1.6"
                strokeOpacity="0.6"
                className={animateFlow ? 'ramti-data-flow' : undefined}
              />
              <path
                d="M120 90 C210 90, 210 150, 310 150"
                fill="none"
                stroke="#8B5CF6"
                strokeWidth="1.6"
                strokeOpacity="0.65"
                className={animateFlow ? 'ramti-data-flow' : undefined}
              />

              {/* Central Hub Node */}
              <rect x="10" y="58" width="128" height="64" rx="10" fill={theme.surfaceColor} stroke={theme.secondaryColor} strokeWidth="1.5" />
              <text x="74" y="86" textAnchor="middle" fill={theme.textPrimary} fontSize="13" fontWeight="700" fontStyle="italic">
                RAMTi Hub
              </text>
              <text x="74" y="106" textAnchor="middle" fill={theme.textSecondary} fontSize="10">
                Showcase & Search
              </text>

              {/* 4 Platform Nodes */}
              {[
                { y: 12, label: 'Auto Electric Lab Pro', sub: 'Production · Diagnostics', color: isLight ? '#047857' : '#34D399' },
                { y: 52, label: 'RAMTi Open Remap', sub: 'Early Access · 10 Users', color: isLight ? '#0369A1' : '#22D3EE' },
                { y: 92, label: 'RAMTi AutoSync', sub: 'Telemetry · DTC Lookup', color: isLight ? '#0B5ED7' : '#38BDF8' },
                { y: 132, label: 'Auto Electric Lab V1', sub: 'Academic · NC II / III', color: isLight ? '#6D28D9' : '#A78BFA' },
              ].map((node) => (
                <g key={node.label}>
                  <rect
                    x="312"
                    y={node.y}
                    width="318"
                    height="36"
                    rx="8"
                    fill={theme.surfaceColor}
                    stroke={node.color}
                    strokeOpacity={isLight ? '0.8' : '0.55'}
                    strokeWidth="1.2"
                  />
                  <circle cx="330" cy={node.y + 18} r="4" fill={node.color} />
                  <text x="344" y={node.y + 16} fill={theme.textPrimary} fontSize="11.5" fontWeight="600">
                    {node.label}
                  </text>
                  <text x="344" y={node.y + 29} fill={theme.textSecondary} fontSize="9.5">
                    {node.sub}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </div>
      </div>

      {/* Transparent Capability Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {AI_NODES.map((item) => {
          const Icon = item.icon;
          const tone = STATUS_DOT[item.tone];
          return (
            <div
              key={item.id}
              className="rounded-xl border p-6 flex flex-col gap-3"
              style={{
                borderColor: theme.borderColor,
                backgroundColor: theme.surfaceColor,
                borderRadius: `${theme.cardRadius}px`,
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border"
                  style={{ borderColor: `${theme.secondaryColor}40`, color: theme.secondaryColor }}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[10px] font-semibold ${
                    isLight
                      ? 'bg-slate-100 border-slate-300 text-slate-800'
                      : `${tone.bg} ${tone.border} ${tone.text}`
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
                  {item.status}
                </span>
              </div>
              <h3 className="font-display text-base font-bold" style={{ color: theme.textPrimary }}>
                {item.title}
              </h3>
              <p className="text-xs leading-relaxed" style={{ color: theme.textSecondary }}>
                {item.detail}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const ExecutivesShowcase: React.FC<{
  executives: VisualExecutiveProfile[];
  theme: VisualThemeTokens;
  isPreviewMode: boolean;
}> = ({ executives, theme, isPreviewMode }) => {
  const { playSound } = useSound();
  const { isLight } = useTheme();
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const visible = executives.filter((e) => e.visible);

  if (visible.length === 0 && !isPreviewMode) return null;

  const toggleExpand = (id: string) => {
    playSound('click');
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const gridClass =
    visible.length >= 3
      ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7 max-w-7xl mx-auto'
      : 'grid grid-cols-1 md:grid-cols-2 gap-8 max-w-5xl mx-auto';

  return (
    <div className={gridClass}>
      {visible.map((exec) => {
        const expanded = Boolean(expandedIds[exec.id]);
        const initials = exec.name
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((w) => w[0]?.toUpperCase() || '')
          .join('');

        return (
          <article
            key={exec.id}
            className="ramti-exec-frame rounded-2xl p-7 sm:p-8 flex flex-col items-center text-center"
            style={{ borderRadius: `${Math.max(14, theme.cardRadius)}px` }}
          >
            {/* Illuminated Avatar Ring (Monogram placeholder until Super Admin uploads real portrait) */}
            <div className="relative mb-5">
              <div className="ramti-avatar-ring rounded-full p-[3px]">
                <div className="h-32 w-32 sm:h-36 sm:w-36 rounded-full overflow-hidden bg-[#060B14] border-2 border-[#060B14] flex items-center justify-center">
                  {exec.avatarUrl ? (
                    <SafeImage
                      src={exec.avatarUrl}
                      alt={exec.name}
                      className="h-full w-full object-cover"
                      style={{
                        objectPosition: `${exec.focalX}% ${exec.focalY}%`,
                        transform: `scale(${exec.zoom})`,
                        transformOrigin: `${exec.focalX}% ${exec.focalY}%`,
                      }}
                    />
                  ) : (
                    <div className="h-full w-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0F2038] via-[#08111F] to-[#04070D]">
                      <span className="font-display italic text-3xl sm:text-4xl font-extrabold ramti-brand-silver tracking-tight">
                        {initials || 'RT'}
                      </span>
                      <span className="mt-1 text-[9px] uppercase tracking-[0.2em] text-[#7D94B4]">
                        {exec.roleBadge}
                      </span>
                    </div>
                  )}
                </div>
              </div>
              <span
                className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 rounded-full border px-3.5 py-0.5 text-[10px] font-bold tracking-[0.18em] uppercase shadow-lg whitespace-nowrap"
                style={{
                  borderColor: theme.secondaryColor,
                  backgroundColor: '#071222',
                  color: '#FFFFFF',
                }}
              >
                {exec.roleBadge}
              </span>
            </div>

            <h3 className="mt-3 font-display text-2xl sm:text-[26px] font-bold tracking-tight ramti-brand-silver">
              {exec.name}
            </h3>
            <p className="mt-1 text-sm font-semibold" style={{ color: theme.secondaryColor }}>
              {exec.designation}
            </p>
            <p className={`mt-0.5 text-xs ${isLight ? 'text-[#334155]' : 'text-[#94A8C4]'}`}>{exec.category}</p>

            <div className="metallic-hairline w-24 my-5" />

            <p className={`text-sm leading-relaxed max-w-md ${isLight ? 'text-[#1E293B]' : 'text-[#C8D7EC]'}`}>{exec.summary}</p>

            {exec.responsibilities && (
              <p className={`mt-3 text-[11px] font-medium tracking-wide ${isLight ? 'text-[#475569]' : 'text-[#8CA6C8]'}`}>
                {exec.responsibilities}
              </p>
            )}

            <button
              type="button"
              onClick={() => toggleExpand(exec.id)}
              className={`mt-6 inline-flex items-center gap-2 rounded-full border px-5 py-2 text-xs font-semibold transition-all ${
                isLight ? 'text-[#0F172A] hover:bg-slate-100' : 'text-white hover:bg-white/10'
              }`}
              style={{ borderColor: `${theme.secondaryColor}80` }}
            >
              <ShieldCheck className="h-3.5 w-3.5" style={{ color: theme.secondaryColor }} />
              {expanded ? 'Hide Credentials' : 'View Credentials'}
              {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>

            {expanded && (
              <div
                className={`mt-5 w-full rounded-xl border p-4 text-left space-y-3 ${
                  isLight ? 'border-[#CBD5E1] bg-[#F8FAFC]' : 'border-[#1F314D] bg-[#060B14]/85'
                }`}
              >
                <div
                  className="text-[10px] font-semibold uppercase tracking-wider"
                  style={{ color: theme.secondaryColor }}
                >
                  Verified Roles & Governance Notes
                </div>
                <ul className={`space-y-2 text-xs ${isLight ? 'text-[#1E293B]' : 'text-[#D3E0F2]'}`}>
                  {exec.credentials.map((cred, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span
                        className="mt-1.5 h-1.5 w-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: theme.secondaryColor }}
                      />
                      <span>{cred}</span>
                    </li>
                  ))}
                </ul>
                {exec.email && (
                  <a
                    href={`mailto:${exec.email}`}
                    className="inline-flex items-center gap-1.5 pt-2 text-xs font-medium hover:underline"
                    style={{ color: theme.secondaryColor }}
                  >
                    <Mail className="h-3.5 w-3.5" />
                    {exec.email}
                  </a>
                )}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
};
