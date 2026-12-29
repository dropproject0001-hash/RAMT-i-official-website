import type { CSSProperties } from 'react';
import { GENERATED_BANNERS } from './seedData';

export type VisualSectionType =
  | 'hero'
  | 'four_platforms'
  | 'ai_ecosystem'
  | 'executives'
  | 'intro'
  | 'featured_projects'
  | 'portfolio_grid'
  | 'updates'
  | 'albums'
  | 'benchmarks'
  | 'hardware_3d'
  | 'tech_pillars'
  | 'about_cta'
  | 'custom_showcase'
  | 'custom_banner';

export type VisualBackgroundStyle =
  | 'canvas'
  | 'navy-gradient'
  | 'graphite'
  | 'carbon-weave'
  | 'custom';

export type VisualBorderStyle = 'none' | 'hairline' | 'metallic' | 'card';
export type VisualShadowStyle = 'none' | 'subtle' | 'elevated' | 'glow';
export type VisualPaddingY = 'compact' | 'standard' | 'spacious';
export type VisualMaxWidth = 'normal' | 'wide' | 'full';
export type VisualAlignment = 'left' | 'center' | 'split';
export type VisualButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost';
export type VisualButtonStyle = 'solid' | 'rounded' | 'pill' | 'outline';
export type VisualButtonHover = 'lift' | 'glow' | 'scale' | 'none';
export type VisualGradientStyle =
  | 'ramti-navy-cyan'
  | 'executive-blue'
  | 'obsidian-silver'
  | 'flat';
export type VisualFontDisplay = 'Archivo' | 'Barlow Condensed' | 'Outfit' | 'Manrope';
export type VisualFontBody = 'Manrope' | 'DM Sans' | 'Plus Jakarta Sans';
export type VisualCardLayout = 'bento' | 'grid-3' | 'grid-2';
export type VisualNavStyle = 'blur' | 'solid' | 'bordered';

export type VisualIconName =
  | 'none'
  | 'arrow-right'
  | 'arrow-up-right'
  | 'rocket'
  | 'images'
  | 'search'
  | 'mail'
  | 'cpu'
  | 'wrench'
  | 'layers'
  | 'book-open'
  | 'shield'
  | 'activity'
  | 'globe'
  | 'external-link'
  | 'home'
  | 'grid'
  | 'bell'
  | 'sparkles';

export interface VisualButtonConfig {
  id: string;
  label: string;
  href: string;
  icon: VisualIconName;
  variant: VisualButtonVariant;
  visible: boolean;
  isExternal: boolean;
  openInNewTab: boolean;
}

export interface VisualNavItemConfig {
  id: string;
  label: string;
  href: string;
  icon: VisualIconName;
  visible: boolean;
  isExternal: boolean;
  openInNewTab: boolean;
  isPrimaryCta?: boolean;
}

export interface VisualMediaConfig {
  url: string;
  originalUrl?: string;
  alt: string;
  objectFit: 'cover' | 'contain';
  focalX: number; // 0-100
  focalY: number; // 0-100
  zoom: number; // 1.0 - 2.0
  aspectRatio: 'auto' | '16/9' | '16/10' | '4/3' | '21/9';
  overlayColor: string;
  overlayOpacity: number; // 0 - 0.95
  captionDate?: string;
  captionTitle?: string;
  captionActionLabel?: string;
  captionActionHref?: string;
}

export interface VisualResponsiveVisibility {
  desktop: boolean;
  tablet: boolean;
  mobile: boolean;
}

export interface VisualSectionConfig {
  id: string;
  type: VisualSectionType;
  label: string;
  visible: boolean;
  kicker?: string;
  heading: string;
  headingAccent?: string;
  headingItalic?: boolean;
  subheading?: string;
  body?: string;
  alignment: VisualAlignment;
  paddingY: VisualPaddingY;
  maxWidth: VisualMaxWidth;
  columns: 1 | 2 | 3 | 4;
  backgroundStyle: VisualBackgroundStyle;
  customBgColor?: string;
  borderStyle: VisualBorderStyle;
  shadowStyle: VisualShadowStyle;
  responsive: VisualResponsiveVisibility;
  media?: VisualMediaConfig;
  buttons: VisualButtonConfig[];
}

export interface VisualBrandConfig {
  wordmark: string;
  wordmarkSubtitle: string;
  hubPrefix: string;
  hubAccent: string;
  logoUrl?: string;
  originalLogoUrl?: string;
  showWordmarkSubtitle: boolean;
  navStyle: VisualNavStyle;
  headerSticky: boolean;
  showMobileBottomNav: boolean;
  footerTagline: string;
  footerCopyright: string;
  footerShowAdminLink: boolean;
}

export interface VisualThemeTokens {
  primaryColor: string;
  secondaryColor: string;
  bgBase: string;
  surfaceColor: string;
  borderColor: string;
  textPrimary: string;
  textSecondary: string;
  gradientStyle: VisualGradientStyle;
  fontDisplay: VisualFontDisplay;
  fontBody: VisualFontBody;
  baseFontScale: number; // 0.9 - 1.15
  buttonStyle: VisualButtonStyle;
  buttonHoverEffect: VisualButtonHover;
  cardRadius: number; // 6 - 24
  cardShadow: VisualShadowStyle;
  cardLayout: VisualCardLayout;
}

export interface VisualEffectsConfig {
  enabled: boolean;
  lowEffectsMode: boolean;
  speed: number; // 0.5 - 1.8
  circuitGrid: boolean;
  ambientGlow: boolean;
  scanSweep: boolean;
  cardLightSweep: boolean;
  particles: boolean;
  parallax: boolean;
  buttonRipple: boolean;
}

export interface VisualSoundConfig {
  enabledByDefault: boolean; // Always false for visitors until enabled
  masterVolume: number; // 0 - 1
  interfaceSounds: boolean;
  systemSounds: boolean;
  showcaseSounds: boolean;
  ambience: boolean;
}

export interface VisualExecutiveProfile {
  id: 'owner' | 'partner' | string;
  roleBadge: 'OWNER' | 'CO-OWNER' | 'PARTNER' | 'EXECUTIVE';
  name: string;
  designation: string;
  category: string;
  summary: string;
  email: string;
  responsibilities: string;
  credentials: string[];
  avatarUrl: string;
  originalAvatarUrl?: string;
  focalX: number;
  focalY: number;
  zoom: number;
  visible: boolean;
}

export interface VisualSiteConfig {
  schemaVersion: 1;
  presetName: string;
  brand: VisualBrandConfig;
  theme: VisualThemeTokens;
  effects: VisualEffectsConfig;
  sound: VisualSoundConfig;
  executives: VisualExecutiveProfile[];
  navItems: VisualNavItemConfig[];
  sections: VisualSectionConfig[];
}

export interface VisualConfigDocRecord {
  id: 'draft' | 'published';
  schemaVersion: number;
  status: 'draft' | 'published';
  label: string;
  revisionNumber: number;
  configJson: string;
  updatedBy: string;
  updatedAt?: unknown;
  publishedAt?: unknown;
}

export interface VisualRevisionRecord {
  id: string;
  revisionNumber: number;
  label: string;
  summary: string;
  configJson: string;
  publishedBy: string;
  publishedByEmail: string;
  createdAt?: unknown;
}

export interface VisualThemePreset {
  id: string;
  name: string;
  description: string;
  theme: Partial<VisualThemeTokens>;
}

export const VISUAL_THEME_PRESETS: VisualThemePreset[] = [
  {
    id: 'ramti-navy-cyan',
    name: 'RAMTi Electric Cyan',
    description: 'Deep automotive navy with metallic silver and electric blue-cyan highlights.',
    theme: {
      primaryColor: '#2E8BFF',
      secondaryColor: '#22D3EE',
      bgBase: '#060B14',
      surfaceColor: '#0D1524',
      borderColor: '#1F314D',
      textPrimary: '#F4F8FD',
      textSecondary: '#94A8C4',
      gradientStyle: 'ramti-navy-cyan',
    },
  },
  {
    id: 'monza-red',
    name: 'Monza Red Supercar',
    description: 'Maranello Italian supercar racing crimson with high-contrast carmine surfaces.',
    theme: {
      primaryColor: '#EF4444',
      secondaryColor: '#F87171',
      bgBase: '#0B0708',
      surfaceColor: '#180F12',
      borderColor: '#3D1F26',
      textPrimary: '#FFF1F2',
      textSecondary: '#FDA4AF',
      gradientStyle: 'executive-blue',
    },
  },
  {
    id: 'high-voltage-amber',
    name: 'High-Voltage Amber',
    description: 'ECU dyno and calibration gold with dark carbon bronze weave surfaces.',
    theme: {
      primaryColor: '#F59E0B',
      secondaryColor: '#FBBF24',
      bgBase: '#0C0A06',
      surfaceColor: '#1A160F',
      borderColor: '#3E321F',
      textPrimary: '#FFFBEB',
      textSecondary: '#FDE68A',
      gradientStyle: 'obsidian-silver',
    },
  },
  {
    id: 'bavarian-ice-blue',
    name: 'Bavarian Ice Blue',
    description: 'BMW M specialist precision blue and cool alpine frost titanium slate.',
    theme: {
      primaryColor: '#3B82F6',
      secondaryColor: '#60A5FA',
      bgBase: '#070A11',
      surfaceColor: '#0F172A',
      borderColor: '#25334D',
      textPrimary: '#F0F6FF',
      textSecondary: '#93C5FD',
      gradientStyle: 'obsidian-silver',
    },
  },
];

export const INTERNAL_ROUTE_OPTIONS: Array<{ label: string; value: string }> = [
  { label: 'Home (/)', value: '/' },
  { label: 'All Projects (/projects)', value: '/projects' },
  { label: 'Innovations (/innovations)', value: '/innovations' },
  { label: 'Technology & Research (/technology)', value: '/technology' },
  { label: 'Gallery (/gallery)', value: '/gallery' },
  { label: 'Latest Updates (/updates)', value: '/updates' },
  { label: 'About (/about)', value: '/about' },
  { label: 'Contact (/contact)', value: '/contact' },
  { label: 'Executive Edition (/projects/auto-electric-lab-remastered-executive-edition)', value: '/projects/auto-electric-lab-remastered-executive-edition' },
  { label: 'RAMTi AutoSync (/projects/autosync)', value: '/projects/autosync' },
  { label: 'RA MTI Remap (/projects/ra-mti-remap)', value: '/projects/ra-mti-remap' },
  { label: 'Academic Edition (/projects/auto-electric-lab-academic-version)', value: '/projects/auto-electric-lab-academic-version' },
];

export const VISUAL_ICON_OPTIONS: Array<{ value: VisualIconName; label: string }> = [
  { value: 'none', label: 'No icon' },
  { value: 'arrow-right', label: 'Arrow Right' },
  { value: 'arrow-up-right', label: 'Arrow Up Right' },
  { value: 'rocket', label: 'Rocket' },
  { value: 'images', label: 'Images' },
  { value: 'search', label: 'Search' },
  { value: 'mail', label: 'Mail' },
  { value: 'cpu', label: 'CPU' },
  { value: 'wrench', label: 'Wrench' },
  { value: 'layers', label: 'Layers' },
  { value: 'book-open', label: 'Book Open' },
  { value: 'shield', label: 'Shield' },
  { value: 'activity', label: 'Activity' },
  { value: 'globe', label: 'Globe' },
  { value: 'external-link', label: 'External Link' },
  { value: 'home', label: 'Home' },
  { value: 'grid', label: 'Grid' },
  { value: 'bell', label: 'Bell' },
  { value: 'sparkles', label: 'Sparkles' },
];

export const MAX_VISUAL_CONFIG_JSON_LENGTH = 80000;
export const MAX_HISTORY_STATES = 30;

export const DEFAULT_EFFECTS_CONFIG: VisualEffectsConfig = {
  enabled: true,
  lowEffectsMode: false,
  speed: 1,
  circuitGrid: true,
  ambientGlow: true,
  scanSweep: true,
  cardLightSweep: true,
  particles: true,
  parallax: true,
  buttonRipple: true,
};

export const DEFAULT_SOUND_CONFIG: VisualSoundConfig = {
  enabledByDefault: false,
  masterVolume: 0.35,
  interfaceSounds: true,
  systemSounds: true,
  showcaseSounds: true,
  ambience: false,
};

export const DEFAULT_EXECUTIVES: VisualExecutiveProfile[] = [
  {
    id: 'owner',
    roleBadge: 'OWNER',
    name: 'Ruben Llego',
    designation: 'Owner / Software Head Engineer',
    category: 'RAMT-INNOVATIONS Founder · Autoelectrical Technician',
    summary:
      'Owner, Software Head Engineer, and Founder of RAMT-INNOVATIONS. Veteran Autoelectrical Technician leading software architecture for AutoElectro Lab Pro, RA MTI Remap, and RAMTi AutoSync.',
    email: '',
    responsibilities: 'Owner · Software Head Engineer · RAMT-INNOVATIONS Founder · Autoelectrical Technician',
    credentials: [
      'Owner & Software Head Engineer — RAMT-INNOVATIONS',
      'RAMT-INNOVATIONS Founder & Lead Autoelectrical Technician',
      'Architect of Auto Electro Lab Pro Remastered & V1 Academic Edition',
      'Lead Systems Engineer for RAMTi AutoSync telemetry & RA MTI Remap',
    ],
    avatarUrl: '',
    originalAvatarUrl: '',
    focalX: 50,
    focalY: 30,
    zoom: 1,
    visible: true,
  },
  {
    id: 'partner',
    roleBadge: 'CO-OWNER',
    name: 'Elnombre Dan-Ong',
    designation: 'Co-Owner / Financial Manager',
    category: 'Foundation Partner · Autoelectrical Technician · ECU Remapping & Repair',
    summary:
      'Co-Owner, Financial Manager, and Foundation Partner in RAMT-INNOVATIONS. Autoelectrical Technician and specialist expert in ECU remapping, calibration, and module repair.',
    email: '',
    responsibilities: 'Co-Owner · Financial Manager · Autoelectrical Technician · ECU Remapping & Repair',
    credentials: [
      'Co-Owner & Financial Manager — RAMT-INNOVATIONS',
      'Foundation Partner in RAMT-INNOVATIONS leadership & operations',
      'Autoelectrical Technician & Expert in ECU Remapping and Repair',
    ],
    avatarUrl: '',
    originalAvatarUrl: '',
    focalX: 50,
    focalY: 30,
    zoom: 1,
    visible: true,
  },
  {
    id: 'partner-bmw-nerd',
    roleBadge: 'CO-OWNER',
    name: 'Sean Schultz (BMWnerd)',
    designation: 'Co-Owner / Fuse Lab Engineer · BMWnerd',
    category: 'Florida Autoelectrical Mechanic · Italian Cars Expert',
    summary:
      'Co-Owner and Fuse Lab Engineer (BMWnerd) based in Florida, USA. Veteran Autoelectrical Mechanic recognized for deep expertise with Italian cars and BMW electrical systems.',
    email: '',
    responsibilities: 'Co-Owner · Fuse Lab Engineer · Florida Autoelectrical Mechanic (Italian Cars)',
    credentials: [
      'Co-Owner & Fuse Lab Engineer (BMWnerd) — RAMT-INNOVATIONS',
      'Florida Autoelectrical Mechanic & Diagnostic Specialist',
      'Expert with Italian Cars & BMW Electrical Systems',
    ],
    avatarUrl: '',
    originalAvatarUrl: '',
    focalX: 50,
    focalY: 30,
    zoom: 1,
    visible: true,
  },
];

export const FOUR_PLATFORMS_CATALOG = [
  {
    id: 'plat-01',
    code: 'PROJECT 01',
    title: 'Auto Electric Lab Pro Remastered',
    category: 'Professional Automotive Electrical Diagnostics & Engineering',
    statusLabel: 'Published · Operational',
    statusTone: 'emerald' as const,
    href: '/projects/auto-electric-lab-remastered-executive-edition',
    banner: GENERATED_BANNERS.executiveStudio,
    description:
      'Primary production platform supporting subscribed automotive technicians with live diagnostics, ECU bench workflows, and verified engineering tools.',
    highlights: [
      'Live diagnostic workflows & electrical analysis',
      'ECU bench testing & circuit simulation',
      'Verified OEM references & technical tools',
    ],
  },
  {
    id: 'plat-02',
    code: 'PROJECT 02',
    title: 'RAMTi Open Remap',
    category: 'ECU Remapping & Calibration Platform',
    statusLabel: 'Early Access · 10 Prototype Users',
    statusTone: 'cyan' as const,
    href: '/projects/ra-mti-remap',
    banner: GENERATED_BANNERS.ecuRemap,
    description:
      'Structured ECU calibration and remapping environment currently in active debugging, testing, and feature refinement with 10 early-access testers.',
    highlights: [
      'ECU calibration & baseline backup workflow',
      'Active 10-user prototype testing group',
      'Iterative debugging & calibration tooling',
    ],
  },
  {
    id: 'plat-03',
    code: 'PROJECT 03',
    title: 'RAMTi AutoSync',
    category: 'Automotive Live Monitoring & Telemetry',
    statusLabel: 'Live Monitoring & Telemetry',
    statusTone: 'blue' as const,
    href: '/projects/autosync',
    banner: GENERATED_BANNERS.autosync,
    description:
      'Real-time vehicle telemetry cockpit featuring customizable dashboard panels, DTC read/clear lookup, and live mileage monitoring.',
    highlights: [
      'Customizable live vehicle dashboard panels',
      'DTC lookup with read & clear code support',
      'Real-time data analysis & mileage tracking',
    ],
  },
  {
    id: 'plat-04',
    code: 'PROJECT 04',
    title: 'Auto Electric Lab Pro V1',
    category: 'Academic Automotive Engineering & Technical Education',
    statusLabel: 'Academic · Educational Edition',
    statusTone: 'violet' as const,
    href: '/projects/auto-electric-lab-academic-version',
    banner: GENERATED_BANNERS.academicLab,
    description:
      'First-generation educational foundation aligned with NC II and NC III automotive electrical curricula, tutorials, and interactive circuit labs.',
    highlights: [
      'NC II & NC III curriculum-aligned modules',
      'Automotive electrical tutorials & simulations',
      'Verified OEM reference learning foundation',
    ],
  },
];

export const DEFAULT_VISUAL_CONFIG: VisualSiteConfig = {
  schemaVersion: 1,
  presetName: 'RAMTi Electric Navy',
  brand: {
    wordmark: 'RAMTi',
    wordmarkSubtitle: 'Ruben Automotive Electrical Technology Innovation',
    hubPrefix: 'Innovation',
    hubAccent: 'Hub',
    logoUrl: '',
    originalLogoUrl: '',
    showWordmarkSubtitle: false,
    navStyle: 'blur',
    headerSticky: true,
    showMobileBottomNav: false,
    footerTagline:
      'Official public showcase for published automotive electrical laboratories, ECU calibration tools, live telemetry systems, and engineering research.',
    footerCopyright: 'All rights reserved.',
    footerShowAdminLink: true,
  },
  theme: {
    primaryColor: '#2E8BFF',
    secondaryColor: '#22D3EE',
    bgBase: '#060B14',
    surfaceColor: '#0D1524',
    borderColor: '#1F314D',
    textPrimary: '#F4F8FD',
    textSecondary: '#94A8C4',
    gradientStyle: 'ramti-navy-cyan',
    fontDisplay: 'Archivo',
    fontBody: 'Manrope',
    baseFontScale: 1,
    buttonStyle: 'rounded',
    buttonHoverEffect: 'glow',
    cardRadius: 12,
    cardShadow: 'elevated',
    cardLayout: 'bento',
  },
  effects: { ...DEFAULT_EFFECTS_CONFIG },
  sound: { ...DEFAULT_SOUND_CONFIG },
  executives: DEFAULT_EXECUTIVES.map((e) => ({ ...e, credentials: [...e.credentials] })),
  navItems: [
    { id: 'nav-projects', label: 'Projects', href: '/projects', icon: 'grid', visible: true, isExternal: false, openInNewTab: false },
    { id: 'nav-innovations', label: 'Innovations', href: '/innovations', icon: 'sparkles', visible: true, isExternal: false, openInNewTab: false },
    { id: 'nav-technology', label: 'Technology', href: '/technology', icon: 'cpu', visible: true, isExternal: false, openInNewTab: false },
    { id: 'nav-gallery', label: 'Gallery', href: '/gallery', icon: 'images', visible: true, isExternal: false, openInNewTab: false },
    { id: 'nav-updates', label: 'Updates', href: '/updates', icon: 'bell', visible: true, isExternal: false, openInNewTab: false },
    { id: 'nav-chat-hub', label: 'Chat Hub', href: '/chat-hub', icon: 'sparkles', visible: true, isExternal: false, openInNewTab: false },
    { id: 'nav-contact', label: 'Contact', href: '/contact', icon: 'mail', visible: true, isExternal: false, openInNewTab: false, isPrimaryCta: true },
  ],
  sections: [
    {
      id: 'sec-hero',
      type: 'hero',
      label: 'Hero Banner',
      visible: true,
      kicker: 'RAMTi Innovation Hub · Automotive Engineering & Software',
      heading: 'Automotive engineering,',
      headingAccent: 'built from first principles.',
      headingItalic: false,
      subheading:
        'Central headquarters for electrical diagnostic laboratories, ECU calibration suites, live telemetry systems, and applied engineering research.',
      alignment: 'split',
      paddingY: 'standard',
      maxWidth: 'wide',
      columns: 2,
      backgroundStyle: 'navy-gradient',
      borderStyle: 'hairline',
      shadowStyle: 'elevated',
      responsive: { desktop: true, tablet: true, mobile: true },
      media: {
        url: GENERATED_BANNERS.hero,
        originalUrl: GENERATED_BANNERS.hero,
        alt: 'RAMTi Innovation Hub engineering laboratory',
        objectFit: 'cover',
        focalX: 50,
        focalY: 50,
        zoom: 1,
        aspectRatio: '16/10',
        overlayColor: '#07090D',
        overlayOpacity: 0.48,
        captionDate: 'December 2026',
        captionTitle: 'Technical Collaboration & Inquiries Open',
        captionActionLabel: 'Read Notice',
        captionActionHref: '/contact',
      },
      buttons: [
        { id: 'btn-hero-projects', label: 'Explore Projects', href: '/projects', icon: 'arrow-right', variant: 'primary', visible: true, isExternal: false, openInNewTab: false },
        { id: 'btn-hero-gallery', label: 'View Gallery', href: '/gallery', icon: 'images', variant: 'secondary', visible: true, isExternal: false, openInNewTab: false },
        { id: 'btn-hero-search', label: 'Search & AI', href: '#search', icon: 'search', variant: 'outline', visible: true, isExternal: false, openInNewTab: false },
      ],
    },
    {
      id: 'sec-four-platforms',
      type: 'four_platforms',
      label: 'Four RAMTi Platforms',
      visible: true,
      kicker: 'Independent Applications · One Engineering Vision',
      heading: 'Four Specialized',
      headingAccent: 'RAMTi Platforms.',
      headingItalic: true,
      subheading:
        'Each platform operates as an independent application connected through its authorized destination inside the Innovation Hub.',
      alignment: 'left',
      paddingY: 'standard',
      maxWidth: 'wide',
      columns: 2,
      backgroundStyle: 'canvas',
      borderStyle: 'metallic',
      shadowStyle: 'elevated',
      responsive: { desktop: true, tablet: true, mobile: true },
      buttons: [
        { id: 'btn-plat-all', label: 'Explore Full Portfolio', href: '/projects', icon: 'arrow-right', variant: 'ghost', visible: true, isExternal: false, openInNewTab: false },
      ],
    },
    {
      id: 'sec-ai-ecosystem',
      type: 'ai_ecosystem',
      label: 'AI Innovation Ecosystem',
      visible: true,
      kicker: 'AI-Assisted Engineering',
      heading: 'Connected Intelligence Across',
      headingAccent: 'Automotive Workflows.',
      subheading:
        'Transparent view of implemented AI-assisted tooling versus experimental roadmap capabilities across the RAMTi platforms.',
      alignment: 'left',
      paddingY: 'standard',
      maxWidth: 'wide',
      columns: 3,
      backgroundStyle: 'navy-gradient',
      borderStyle: 'hairline',
      shadowStyle: 'subtle',
      responsive: { desktop: true, tablet: true, mobile: true },
      buttons: [
        { id: 'btn-ai-search', label: 'Open Hub Search & AI', href: '#search', icon: 'sparkles', variant: 'primary', visible: true, isExternal: false, openInNewTab: false },
        { id: 'btn-ai-tech', label: 'View Technology Stack', href: '/technology', icon: 'cpu', variant: 'outline', visible: true, isExternal: false, openInNewTab: false },
      ],
    },
    {
      id: 'sec-executives',
      type: 'executives',
      label: 'Executive Leadership',
      visible: true,
      kicker: 'Official Credentials & Governance',
      heading: 'Ownership &',
      headingAccent: 'Strategic Partnership.',
      subheading:
        'Verified leadership profiles stewarding system architecture, innovation strategy, and ecosystem governance.',
      alignment: 'center',
      paddingY: 'standard',
      maxWidth: 'wide',
      columns: 2,
      backgroundStyle: 'graphite',
      borderStyle: 'metallic',
      shadowStyle: 'elevated',
      responsive: { desktop: true, tablet: true, mobile: true },
      buttons: [],
    },
    {
      id: 'sec-intro',
      type: 'intro',
      label: 'Hub Introduction',
      visible: true,
      heading: 'Nine integrated platforms across diagnostics, calibration, and telemetry.',
      body: 'Every project in this portfolio is architected to solve concrete challenges in automotive electronics, hands-on technical education, and precision engine management. Only reviewed, approved releases appear publicly—internal schematics, field notes, and ongoing builds remain strictly managed inside Private Headquarters.',
      alignment: 'split',
      paddingY: 'standard',
      maxWidth: 'wide',
      columns: 2,
      backgroundStyle: 'canvas',
      borderStyle: 'metallic',
      shadowStyle: 'none',
      responsive: { desktop: true, tablet: true, mobile: true },
      buttons: [],
    },
    {
      id: 'sec-featured',
      type: 'featured_projects',
      label: 'Featured Innovations',
      visible: true,
      kicker: 'Flagship Platforms',
      heading: 'Featured Innovations',
      subheading: 'Flagship automotive diagnostic, telemetry, and ECU calibration suites.',
      alignment: 'left',
      paddingY: 'standard',
      maxWidth: 'wide',
      columns: 3,
      backgroundStyle: 'canvas',
      borderStyle: 'none',
      shadowStyle: 'none',
      responsive: { desktop: true, tablet: true, mobile: true },
      buttons: [
        { id: 'btn-feat-all', label: 'All innovations', href: '/innovations', icon: 'arrow-right', variant: 'ghost', visible: true, isExternal: false, openInNewTab: false },
      ],
    },
    {
      id: 'sec-portfolio',
      type: 'portfolio_grid',
      label: 'Project Portfolio Grid',
      visible: true,
      heading: 'Project Portfolio',
      subheading: 'Published initiatives across electrical labs, platforms, telemetry, and tuning.',
      alignment: 'left',
      paddingY: 'standard',
      maxWidth: 'wide',
      columns: 3,
      backgroundStyle: 'graphite',
      borderStyle: 'hairline',
      shadowStyle: 'none',
      responsive: { desktop: true, tablet: true, mobile: true },
      buttons: [
        { id: 'btn-port-all', label: 'Browse all projects', href: '/projects', icon: 'arrow-right', variant: 'ghost', visible: true, isExternal: false, openInNewTab: false },
      ],
    },
    {
      id: 'sec-updates',
      type: 'updates',
      label: 'Recent Development Updates',
      visible: true,
      heading: 'Recent Development Updates',
      subheading: 'Milestones, release notes, and research entries from active tracks.',
      alignment: 'left',
      paddingY: 'standard',
      maxWidth: 'wide',
      columns: 1,
      backgroundStyle: 'canvas',
      borderStyle: 'none',
      shadowStyle: 'none',
      responsive: { desktop: true, tablet: true, mobile: true },
      buttons: [
        { id: 'btn-upd-all', label: 'All updates', href: '/updates', icon: 'arrow-right', variant: 'ghost', visible: true, isExternal: false, openInNewTab: false },
      ],
    },
    {
      id: 'sec-albums',
      type: 'albums',
      label: 'Featured Photo Albums',
      visible: true,
      heading: 'Featured Photo Albums',
      subheading: 'Approved studio visuals, official emblems, and hardware prototypes.',
      alignment: 'left',
      paddingY: 'standard',
      maxWidth: 'wide',
      columns: 3,
      backgroundStyle: 'graphite',
      borderStyle: 'hairline',
      shadowStyle: 'none',
      responsive: { desktop: true, tablet: true, mobile: true },
      buttons: [
        { id: 'btn-alb-open', label: 'Open Gallery', href: '/gallery', icon: 'arrow-right', variant: 'ghost', visible: true, isExternal: false, openInNewTab: false },
      ],
    },
    {
      id: 'sec-benchmarks',
      type: 'benchmarks',
      label: 'Lab & Diagnostic Benchmarks',
      visible: true,
      heading: 'Technology & Research',
      subheading: 'Core engineering disciplines connecting software labs and physical automotive systems.',
      alignment: 'left',
      paddingY: 'standard',
      maxWidth: 'wide',
      columns: 4,
      backgroundStyle: 'canvas',
      borderStyle: 'none',
      shadowStyle: 'none',
      responsive: { desktop: true, tablet: true, mobile: true },
      buttons: [],
    },
    {
      id: 'sec-hardware-3d',
      type: 'hardware_3d',
      label: '3D Hardware Showcase',
      visible: true,
      kicker: 'Interactive Hardware Showcase',
      heading: 'Inspect every board in 3D with exploded layers.',
      subheading:
        'Orbit CNC enclosures, finned MOSFET heatsinks, keyed 24-pin connectors, and raised copper traces directly inside every project detail page.',
      alignment: 'split',
      paddingY: 'compact',
      maxWidth: 'wide',
      columns: 2,
      backgroundStyle: 'canvas',
      borderStyle: 'card',
      shadowStyle: 'elevated',
      responsive: { desktop: true, tablet: true, mobile: true },
      media: {
        url: GENERATED_BANNERS.mtiMechatronics,
        originalUrl: GENERATED_BANNERS.mtiMechatronics,
        alt: 'CNC machined anodized automotive ECU enclosure and keyed multi-pin connector',
        objectFit: 'cover',
        focalX: 50,
        focalY: 50,
        zoom: 1,
        aspectRatio: '16/10',
        overlayColor: '#0F141C',
        overlayOpacity: 0.2,
      },
      buttons: [
        {
          id: 'btn-3d-launch',
          label: 'Launch 3D PCB Inspector',
          href: '/projects/auto-electric-lab-remastered-executive-edition',
          icon: 'arrow-right',
          variant: 'ghost',
          visible: true,
          isExternal: false,
          openInNewTab: false,
        },
      ],
    },
    {
      id: 'sec-pillars',
      type: 'tech_pillars',
      label: 'Technology Pillars',
      visible: true,
      heading: 'Core Engineering Pillars',
      alignment: 'left',
      paddingY: 'compact',
      maxWidth: 'wide',
      columns: 2,
      backgroundStyle: 'canvas',
      borderStyle: 'none',
      shadowStyle: 'none',
      responsive: { desktop: true, tablet: true, mobile: true },
      buttons: [],
    },
    {
      id: 'sec-about-cta',
      type: 'about_cta',
      label: 'About & Contact Callout',
      visible: true,
      heading: 'Engineering discipline meets real-world diagnostics.',
      body: 'Personal Innovation Hub serves as the unified record for active inventions, research prototypes, and deployed automotive software suites. Built around repeatable testing, clear documentation, and long-term maintainability, the platform connects academic training tools with executive-grade workshop software and hardware calibration modules.',
      alignment: 'split',
      paddingY: 'standard',
      maxWidth: 'wide',
      columns: 2,
      backgroundStyle: 'carbon-weave',
      borderStyle: 'hairline',
      shadowStyle: 'none',
      responsive: { desktop: true, tablet: true, mobile: true },
      buttons: [
        { id: 'btn-cta-inquiry', label: 'Send an Inquiry', href: '/contact', icon: 'mail', variant: 'primary', visible: true, isExternal: false, openInNewTab: false },
        { id: 'btn-cta-about', label: 'About the Hub', href: '/about', icon: 'arrow-right', variant: 'ghost', visible: true, isExternal: false, openInNewTab: false },
      ],
    },
  ],
};

export interface SectionTemplate {
  type: VisualSectionType;
  label: string;
  description: string;
  create: () => VisualSectionConfig;
}

function makeUid(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  return `${prefix}-${rand}`;
}

export const SECTION_TEMPLATES: SectionTemplate[] = [
  {
    type: 'custom_banner',
    label: 'Spotlight Banner',
    description: 'Full-width editorial headline with background photo and CTA buttons.',
    create: () => ({
      id: makeUid('sec'),
      type: 'custom_banner',
      label: 'Spotlight Banner',
      visible: true,
      kicker: 'Engineering Release',
      heading: 'Next-generation diagnostic bench architecture.',
      headingAccent: 'Now in early access.',
      subheading: 'Built for precision automotive workshops and university research labs.',
      alignment: 'center',
      paddingY: 'spacious',
      maxWidth: 'wide',
      columns: 1,
      backgroundStyle: 'navy-gradient',
      borderStyle: 'metallic',
      shadowStyle: 'elevated',
      responsive: { desktop: true, tablet: true, mobile: true },
      media: {
        url: GENERATED_BANNERS.executiveStudio,
        originalUrl: GENERATED_BANNERS.executiveStudio,
        alt: 'Executive automotive electrical lab bench',
        objectFit: 'cover',
        focalX: 50,
        focalY: 50,
        zoom: 1,
        aspectRatio: '21/9',
        overlayColor: '#060B14',
        overlayOpacity: 0.65,
      },
      buttons: [
        { id: makeUid('btn'), label: 'Explore Platforms', href: '/projects', icon: 'arrow-right', variant: 'primary', visible: true, isExternal: false, openInNewTab: false },
      ],
    }),
  },
  {
    type: 'custom_showcase',
    label: 'Split Media Showcase',
    description: 'Two-column feature block with editable photo, copy, and action link.',
    create: () => ({
      id: makeUid('sec'),
      type: 'custom_showcase',
      label: 'Feature Showcase',
      visible: true,
      kicker: 'Research Track',
      heading: 'Signal integrity verified under real load.',
      body: 'Combine high-speed CAN sniffing, dual-channel oscilloscope traces, and deterministic bench power control in one unified engineering workspace.',
      alignment: 'split',
      paddingY: 'standard',
      maxWidth: 'wide',
      columns: 2,
      backgroundStyle: 'graphite',
      borderStyle: 'card',
      shadowStyle: 'subtle',
      responsive: { desktop: true, tablet: true, mobile: true },
      media: {
        url: GENERATED_BANNERS.raSignalDaq,
        originalUrl: GENERATED_BANNERS.raSignalDaq,
        alt: 'Macro oscilloscope probes measuring PCB pads',
        objectFit: 'cover',
        focalX: 50,
        focalY: 50,
        zoom: 1,
        aspectRatio: '16/10',
        overlayColor: '#07090D',
        overlayOpacity: 0.15,
      },
      buttons: [
        { id: makeUid('btn'), label: 'View Technology', href: '/technology', icon: 'arrow-right', variant: 'outline', visible: true, isExternal: false, openInNewTab: false },
      ],
    }),
  },
  {
    type: 'hardware_3d',
    label: '3D Hardware Callout',
    description: 'Promote the interactive 3D PCB inspection viewer on project pages.',
    create: () => ({
      id: makeUid('sec'),
      type: 'hardware_3d',
      label: '3D Hardware Showcase',
      visible: true,
      kicker: 'Interactive 3D Twin',
      heading: 'Explore layered PCB hardware in real time.',
      subheading: 'Rotate CNC enclosures, inspect MOSFET heatsinks, and isolate raised traces.',
      alignment: 'split',
      paddingY: 'compact',
      maxWidth: 'wide',
      columns: 2,
      backgroundStyle: 'canvas',
      borderStyle: 'card',
      shadowStyle: 'elevated',
      responsive: { desktop: true, tablet: true, mobile: true },
      media: {
        url: GENERATED_BANNERS.mtiMechatronics,
        originalUrl: GENERATED_BANNERS.mtiMechatronics,
        alt: 'CNC machined ECU enclosure',
        objectFit: 'cover',
        focalX: 50,
        focalY: 50,
        zoom: 1,
        aspectRatio: '16/10',
        overlayColor: '#0F141C',
        overlayOpacity: 0.2,
      },
      buttons: [
        { id: makeUid('btn'), label: 'Launch 3D Viewer', href: '/projects/auto-electric-lab-remastered-executive-edition', icon: 'cpu', variant: 'primary', visible: true, isExternal: false, openInNewTab: false },
      ],
    }),
  },
  {
    type: 'about_cta',
    label: 'Call to Action Strip',
    description: 'Conversion section with headline, summary, and contact buttons.',
    create: () => ({
      id: makeUid('sec'),
      type: 'about_cta',
      label: 'Contact Callout',
      visible: true,
      heading: 'Ready to collaborate on automotive diagnostics?',
      body: 'Reach out directly for academic licensing, workshop deployments, or custom ECU research.',
      alignment: 'split',
      paddingY: 'standard',
      maxWidth: 'wide',
      columns: 2,
      backgroundStyle: 'carbon-weave',
      borderStyle: 'hairline',
      shadowStyle: 'none',
      responsive: { desktop: true, tablet: true, mobile: true },
      buttons: [
        { id: makeUid('btn'), label: 'Contact Headquarters', href: '/contact', icon: 'mail', variant: 'primary', visible: true, isExternal: false, openInNewTab: false },
      ],
    }),
  },
  {
    type: 'four_platforms',
    label: 'Four RAMTi Platforms Grid',
    description: '2×2 independent platform showcase with statuses and authorized destinations.',
    create: () => ({
      id: makeUid('sec'),
      type: 'four_platforms',
      label: 'Four RAMTi Platforms',
      visible: true,
      kicker: 'Independent Applications',
      heading: 'Four Specialized',
      headingAccent: 'RAMTi Platforms.',
      headingItalic: true,
      subheading: 'Each platform runs independently with its own authorized destination.',
      alignment: 'left',
      paddingY: 'standard',
      maxWidth: 'wide',
      columns: 2,
      backgroundStyle: 'canvas',
      borderStyle: 'metallic',
      shadowStyle: 'elevated',
      responsive: { desktop: true, tablet: true, mobile: true },
      buttons: [],
    }),
  },
  {
    type: 'ai_ecosystem',
    label: 'AI Innovation Ecosystem',
    description: 'Animated connected-data map contrasting active AI features with planned R&D.',
    create: () => ({
      id: makeUid('sec'),
      type: 'ai_ecosystem',
      label: 'AI Innovation Ecosystem',
      visible: true,
      kicker: 'AI-Assisted Engineering',
      heading: 'Connected Intelligence Across',
      headingAccent: 'Automotive Workflows.',
      subheading: 'Honest overview of implemented AI capabilities and planned experiments.',
      alignment: 'left',
      paddingY: 'standard',
      maxWidth: 'wide',
      columns: 3,
      backgroundStyle: 'navy-gradient',
      borderStyle: 'hairline',
      shadowStyle: 'subtle',
      responsive: { desktop: true, tablet: true, mobile: true },
      buttons: [
        { id: makeUid('btn'), label: 'Open Hub Search & AI', href: '#search', icon: 'sparkles', variant: 'primary', visible: true, isExternal: false, openInNewTab: false },
      ],
    }),
  },
  {
    type: 'executives',
    label: 'Executive Leadership',
    description: 'Equal-weight Ownership & Strategic Partnership credential cards.',
    create: () => ({
      id: makeUid('sec'),
      type: 'executives',
      label: 'Executive Leadership',
      visible: true,
      kicker: 'Official Credentials & Governance',
      heading: 'Ownership &',
      headingAccent: 'Strategic Partnership.',
      subheading: 'Verified leadership guiding RAMTi architecture and innovation.',
      alignment: 'center',
      paddingY: 'standard',
      maxWidth: 'wide',
      columns: 2,
      backgroundStyle: 'graphite',
      borderStyle: 'metallic',
      shadowStyle: 'elevated',
      responsive: { desktop: true, tablet: true, mobile: true },
      buttons: [],
    }),
  },
];

// ─── Pure Sanitizers & Normalization ────────────────────────────────

export function sanitizeHexColor(value: string | undefined, fallback: string): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed.toUpperCase() : fallback;
}

export function sanitizeVisualHref(raw: string | undefined, fallback = '/'): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  if (trimmed === '#search' || (trimmed.startsWith('#') && /^#[a-zA-Z0-9\-_]+$/.test(trimmed))) {
    return trimmed;
  }
  if (trimmed.startsWith('/')) {
    return trimmed.startsWith('//') ? fallback : trimmed;
  }
  if (/^mailto:[^@\s]+@[^@\s]+\.[^@\s]+$/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.min(max, Math.max(min, num));
}

export function cloneVisualConfig(cfg: VisualSiteConfig): VisualSiteConfig {
  return JSON.parse(JSON.stringify(cfg)) as VisualSiteConfig;
}

export function normalizeVisualConfig(input: unknown): VisualSiteConfig {
  const base = cloneVisualConfig(DEFAULT_VISUAL_CONFIG);
  if (!input || typeof input !== 'object') return base;
  const raw = input as Partial<VisualSiteConfig>;

  const brandRaw = (raw.brand && typeof raw.brand === 'object' ? raw.brand : {}) as Partial<VisualBrandConfig>;
  const themeRaw = (raw.theme && typeof raw.theme === 'object' ? raw.theme : {}) as Partial<VisualThemeTokens>;

  const normalized: VisualSiteConfig = {
    schemaVersion: 1,
    presetName: typeof raw.presetName === 'string' && raw.presetName.trim() ? raw.presetName.slice(0, 80) : base.presetName,
    brand: {
      wordmark: typeof brandRaw.wordmark === 'string' && brandRaw.wordmark.trim() ? brandRaw.wordmark.slice(0, 60) : base.brand.wordmark,
      wordmarkSubtitle: typeof brandRaw.wordmarkSubtitle === 'string' ? brandRaw.wordmarkSubtitle.slice(0, 120) : base.brand.wordmarkSubtitle,
      hubPrefix: typeof brandRaw.hubPrefix === 'string' ? brandRaw.hubPrefix.slice(0, 40) : base.brand.hubPrefix,
      hubAccent: typeof brandRaw.hubAccent === 'string' ? brandRaw.hubAccent.slice(0, 40) : base.brand.hubAccent,
      logoUrl: typeof brandRaw.logoUrl === 'string' ? brandRaw.logoUrl.slice(0, 1000) : '',
      originalLogoUrl: typeof brandRaw.originalLogoUrl === 'string' ? brandRaw.originalLogoUrl.slice(0, 1000) : '',
      showWordmarkSubtitle: Boolean(brandRaw.showWordmarkSubtitle),
      navStyle: brandRaw.navStyle === 'solid' || brandRaw.navStyle === 'bordered' ? brandRaw.navStyle : 'blur',
      headerSticky: brandRaw.headerSticky !== false,
      showMobileBottomNav: Boolean(brandRaw.showMobileBottomNav),
      footerTagline: typeof brandRaw.footerTagline === 'string' ? brandRaw.footerTagline.slice(0, 400) : base.brand.footerTagline,
      footerCopyright: typeof brandRaw.footerCopyright === 'string' ? brandRaw.footerCopyright.slice(0, 120) : base.brand.footerCopyright,
      footerShowAdminLink: brandRaw.footerShowAdminLink !== false,
    },
    theme: {
      primaryColor: sanitizeHexColor(themeRaw.primaryColor, base.theme.primaryColor),
      secondaryColor: sanitizeHexColor(themeRaw.secondaryColor, base.theme.secondaryColor),
      bgBase: sanitizeHexColor(themeRaw.bgBase, base.theme.bgBase),
      surfaceColor: sanitizeHexColor(themeRaw.surfaceColor, base.theme.surfaceColor),
      borderColor: sanitizeHexColor(themeRaw.borderColor, base.theme.borderColor),
      textPrimary: sanitizeHexColor(themeRaw.textPrimary, base.theme.textPrimary),
      textSecondary: sanitizeHexColor(themeRaw.textSecondary, base.theme.textSecondary),
      gradientStyle:
        themeRaw.gradientStyle === 'ramti-navy-cyan' ||
        themeRaw.gradientStyle === 'executive-blue' ||
        themeRaw.gradientStyle === 'obsidian-silver' ||
        themeRaw.gradientStyle === 'flat'
          ? themeRaw.gradientStyle
          : base.theme.gradientStyle,
      fontDisplay:
        themeRaw.fontDisplay === 'Archivo' ||
        themeRaw.fontDisplay === 'Barlow Condensed' ||
        themeRaw.fontDisplay === 'Outfit' ||
        themeRaw.fontDisplay === 'Manrope'
          ? themeRaw.fontDisplay
          : base.theme.fontDisplay,
      fontBody:
        themeRaw.fontBody === 'Manrope' ||
        themeRaw.fontBody === 'DM Sans' ||
        themeRaw.fontBody === 'Plus Jakarta Sans'
          ? themeRaw.fontBody
          : base.theme.fontBody,
      baseFontScale: clampNum(themeRaw.baseFontScale, 0.9, 1.15, 1),
      buttonStyle:
        themeRaw.buttonStyle === 'solid' ||
        themeRaw.buttonStyle === 'rounded' ||
        themeRaw.buttonStyle === 'pill' ||
        themeRaw.buttonStyle === 'outline'
          ? themeRaw.buttonStyle
          : base.theme.buttonStyle,
      buttonHoverEffect:
        themeRaw.buttonHoverEffect === 'lift' ||
        themeRaw.buttonHoverEffect === 'glow' ||
        themeRaw.buttonHoverEffect === 'scale' ||
        themeRaw.buttonHoverEffect === 'none'
          ? themeRaw.buttonHoverEffect
          : base.theme.buttonHoverEffect,
      cardRadius: Math.round(clampNum(themeRaw.cardRadius, 6, 24, 12)),
      cardShadow:
        themeRaw.cardShadow === 'none' ||
        themeRaw.cardShadow === 'subtle' ||
        themeRaw.cardShadow === 'elevated' ||
        themeRaw.cardShadow === 'glow'
          ? themeRaw.cardShadow
          : base.theme.cardShadow,
      cardLayout:
        themeRaw.cardLayout === 'bento' ||
        themeRaw.cardLayout === 'grid-3' ||
        themeRaw.cardLayout === 'grid-2'
          ? themeRaw.cardLayout
          : base.theme.cardLayout,
    },
    effects: {
      enabled: (raw.effects as Partial<VisualEffectsConfig> | undefined)?.enabled !== false,
      lowEffectsMode: Boolean((raw.effects as Partial<VisualEffectsConfig> | undefined)?.lowEffectsMode),
      speed: clampNum((raw.effects as Partial<VisualEffectsConfig> | undefined)?.speed, 0.5, 1.8, 1),
      circuitGrid: (raw.effects as Partial<VisualEffectsConfig> | undefined)?.circuitGrid !== false,
      ambientGlow: (raw.effects as Partial<VisualEffectsConfig> | undefined)?.ambientGlow !== false,
      scanSweep: (raw.effects as Partial<VisualEffectsConfig> | undefined)?.scanSweep !== false,
      cardLightSweep: (raw.effects as Partial<VisualEffectsConfig> | undefined)?.cardLightSweep !== false,
      particles: (raw.effects as Partial<VisualEffectsConfig> | undefined)?.particles !== false,
      parallax: (raw.effects as Partial<VisualEffectsConfig> | undefined)?.parallax !== false,
      buttonRipple: (raw.effects as Partial<VisualEffectsConfig> | undefined)?.buttonRipple !== false,
    },
    sound: {
      enabledByDefault: false, // Always off by default for visitors per autoplay/UX policy
      masterVolume: clampNum((raw.sound as Partial<VisualSoundConfig> | undefined)?.masterVolume, 0, 1, 0.35),
      interfaceSounds: (raw.sound as Partial<VisualSoundConfig> | undefined)?.interfaceSounds !== false,
      systemSounds: (raw.sound as Partial<VisualSoundConfig> | undefined)?.systemSounds !== false,
      showcaseSounds: (raw.sound as Partial<VisualSoundConfig> | undefined)?.showcaseSounds !== false,
      ambience: Boolean((raw.sound as Partial<VisualSoundConfig> | undefined)?.ambience),
    },
    executives: (() => {
      if (!Array.isArray(raw.executives) || raw.executives.length === 0) {
        return base.executives;
      }
      const normalized: VisualExecutiveProfile[] = raw.executives.slice(0, 6).map((exec, idx) => {
        const fallback = base.executives[idx] || base.executives[0];
        return {
          id: typeof exec?.id === 'string' && exec.id.trim() ? exec.id.slice(0, 40) : `exec-${idx}`,
          roleBadge:
            exec?.roleBadge === 'OWNER' ||
            exec?.roleBadge === 'CO-OWNER' ||
            exec?.roleBadge === 'PARTNER' ||
            exec?.roleBadge === 'EXECUTIVE'
              ? exec.roleBadge
              : idx === 0
              ? 'OWNER'
              : 'CO-OWNER',
          name: typeof exec?.name === 'string' && exec.name.trim() ? exec.name.slice(0, 80) : fallback.name,
          designation:
            typeof exec?.designation === 'string' ? exec.designation.slice(0, 100) : fallback.designation,
          category:
            typeof exec?.category === 'string' ? exec.category.slice(0, 100) : fallback.category,
          summary: typeof exec?.summary === 'string' ? exec.summary.slice(0, 600) : fallback.summary,
          email: typeof exec?.email === 'string' ? exec.email.slice(0, 140) : '',
          responsibilities:
            typeof exec?.responsibilities === 'string'
              ? exec.responsibilities.slice(0, 200)
              : fallback.responsibilities,
          credentials: Array.isArray(exec?.credentials)
            ? exec.credentials
                .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
                .slice(0, 10)
                .map((c) => c.slice(0, 220))
            : fallback.credentials,
          avatarUrl: typeof exec?.avatarUrl === 'string' ? exec.avatarUrl.slice(0, 1000) : '',
          originalAvatarUrl:
            typeof exec?.originalAvatarUrl === 'string' ? exec.originalAvatarUrl.slice(0, 1000) : '',
          focalX: clampNum(exec?.focalX, 0, 100, 50),
          focalY: clampNum(exec?.focalY, 0, 100, 30),
          zoom: clampNum(exec?.zoom, 1, 2.2, 1),
          visible: exec?.visible !== false,
        };
      });

      const canonicalOwner = base.executives.find((e) => e.id === 'owner') || DEFAULT_EXECUTIVES[0];
      const canonicalPartner = base.executives.find((e) => e.id === 'partner') || DEFAULT_EXECUTIVES[1];
      const canonicalBmwNerd = base.executives.find((e) => e.id === 'partner-bmw-nerd') || DEFAULT_EXECUTIVES[2];

      const existingOwner = normalized.find((e) => e.id === 'owner');
      const existingPartner = normalized.find(
        (e) => e.id === 'partner' || e.id === 'partner-elnombre' || /dan[\s-]*ong|mine\s*ong|elnombre/i.test(e.name)
      );
      const existingBmw = normalized.find(
        (e) => e.id === 'partner-bmw-nerd' || /sean\s*schultz|bmw\s*nerd/i.test(e.name)
      );

      const isLegacyOwner =
        !existingOwner ||
        /owner,\s*architect\s*&\s*developer|owner\s*&\s*head\s*developer/i.test(existingOwner.designation);
      const isLegacyPartner =
        !existingPartner ||
        /dan\s+ong|mine\s+ong/i.test(existingPartner.name) ||
        /investor\s*&\s*co-owner|strategic\s*partner/i.test(existingPartner.designation);
      const isLegacyBmw =
        !existingBmw ||
        /^(sean\s+schultz\s*\(bmw\s+nerd\)|bmw\s+nerd)$/i.test(existingBmw.name.trim()) ||
        /pioneer\s+technician|technical\s+partner/i.test(existingBmw.designation);

      const ownerCard: VisualExecutiveProfile = isLegacyOwner
        ? {
            ...canonicalOwner,
            credentials: [...canonicalOwner.credentials],
            avatarUrl: existingOwner?.avatarUrl || '',
            originalAvatarUrl: existingOwner?.originalAvatarUrl || '',
            focalX: existingOwner?.focalX ?? 50,
            focalY: existingOwner?.focalY ?? 30,
            zoom: existingOwner?.zoom ?? 1,
            email: existingOwner?.email || '',
            visible: existingOwner?.visible !== false,
          }
        : existingOwner;

      const partnerCard: VisualExecutiveProfile = isLegacyPartner
        ? {
            ...canonicalPartner,
            credentials: [...canonicalPartner.credentials],
            avatarUrl: existingPartner?.avatarUrl || '',
            originalAvatarUrl: existingPartner?.originalAvatarUrl || '',
            focalX: existingPartner?.focalX ?? 50,
            focalY: existingPartner?.focalY ?? 30,
            zoom: existingPartner?.zoom ?? 1,
            email: existingPartner?.email || '',
            visible: existingPartner?.visible !== false,
          }
        : existingPartner;

      const bmwCard: VisualExecutiveProfile = isLegacyBmw
        ? {
            ...canonicalBmwNerd,
            credentials: [...canonicalBmwNerd.credentials],
            avatarUrl: existingBmw?.avatarUrl || '',
            originalAvatarUrl: existingBmw?.originalAvatarUrl || '',
            focalX: existingBmw?.focalX ?? 50,
            focalY: existingBmw?.focalY ?? 30,
            zoom: existingBmw?.zoom ?? 1,
            email: existingBmw?.email || '',
            visible: existingBmw?.visible !== false,
          }
        : existingBmw;

      return [ownerCard, partnerCard, bmwCard];
    })(),
    navItems: (() => {
      const normalized = Array.isArray(raw.navItems) && raw.navItems.length > 0
        ? raw.navItems.slice(0, 12).map((item, idx) => ({
            id: typeof item?.id === 'string' && item.id.trim() ? item.id.slice(0, 60) : `nav-${idx}`,
            label: typeof item?.label === 'string' && item.label.trim() ? item.label.slice(0, 40) : 'Link',
            href: sanitizeVisualHref(item?.href, '/'),
            icon: (item?.icon || 'none') as VisualIconName,
            visible: item?.visible !== false,
            isExternal: Boolean(item?.isExternal),
            openInNewTab: Boolean(item?.openInNewTab),
            isPrimaryCta: Boolean(item?.isPrimaryCta),
          }))
        : base.navItems;
      if (!normalized.some((i) => i.href === '/chat-hub' || i.id === 'nav-chat-hub')) {
        const chatItem: VisualNavItemConfig = {
          id: 'nav-chat-hub',
          label: 'Chat Hub',
          href: '/chat-hub',
          icon: 'sparkles',
          visible: true,
          isExternal: false,
          openInNewTab: false,
        };
        const ctaIdx = normalized.findIndex((i) => i.isPrimaryCta);
        if (ctaIdx >= 0) {
          return [...normalized.slice(0, ctaIdx), chatItem, ...normalized.slice(ctaIdx)];
        }
        return [...normalized, chatItem];
      }
      return normalized;
    })(),
    sections: Array.isArray(raw.sections) && raw.sections.length > 0
      ? raw.sections.slice(0, 24).map((sec, idx) => ({
          id: typeof sec?.id === 'string' && sec.id.trim() ? sec.id.slice(0, 64) : `sec-${idx}`,
          type: (sec?.type || 'custom_showcase') as VisualSectionType,
          label: typeof sec?.label === 'string' && sec.label.trim() ? sec.label.slice(0, 80) : `Section ${idx + 1}`,
          visible: sec?.visible !== false,
          kicker: typeof sec?.kicker === 'string' ? sec.kicker.slice(0, 120) : undefined,
          heading: typeof sec?.heading === 'string' ? sec.heading.slice(0, 200) : '',
          headingAccent: typeof sec?.headingAccent === 'string' ? sec.headingAccent.slice(0, 120) : undefined,
          headingItalic: Boolean(sec?.headingItalic),
          subheading: typeof sec?.subheading === 'string' ? sec.subheading.slice(0, 500) : undefined,
          body: typeof sec?.body === 'string' ? sec.body.slice(0, 2000) : undefined,
          alignment: sec?.alignment === 'center' || sec?.alignment === 'split' ? sec.alignment : 'left',
          paddingY: sec?.paddingY === 'compact' || sec?.paddingY === 'spacious' ? sec.paddingY : 'standard',
          maxWidth: sec?.maxWidth === 'normal' || sec?.maxWidth === 'full' ? sec.maxWidth : 'wide',
          columns:
            sec?.columns === 1 || sec?.columns === 2 || sec?.columns === 3 || sec?.columns === 4
              ? sec.columns
              : 2,
          backgroundStyle:
            sec?.backgroundStyle === 'navy-gradient' ||
            sec?.backgroundStyle === 'graphite' ||
            sec?.backgroundStyle === 'carbon-weave' ||
            sec?.backgroundStyle === 'custom'
              ? sec.backgroundStyle
              : 'canvas',
          customBgColor: sec?.customBgColor ? sanitizeHexColor(sec.customBgColor, base.theme.bgBase) : undefined,
          borderStyle:
            sec?.borderStyle === 'none' || sec?.borderStyle === 'metallic' || sec?.borderStyle === 'card'
              ? sec.borderStyle
              : 'hairline',
          shadowStyle:
            sec?.shadowStyle === 'subtle' || sec?.shadowStyle === 'elevated' || sec?.shadowStyle === 'glow'
              ? sec.shadowStyle
              : 'none',
          responsive: {
            desktop: sec?.responsive?.desktop !== false,
            tablet: sec?.responsive?.tablet !== false,
            mobile: sec?.responsive?.mobile !== false,
          },
          media: sec?.media
            ? {
                url: typeof sec.media.url === 'string' ? sec.media.url.slice(0, 1000) : '',
                originalUrl: typeof sec.media.originalUrl === 'string' ? sec.media.originalUrl.slice(0, 1000) : undefined,
                alt: typeof sec.media.alt === 'string' ? sec.media.alt.slice(0, 240) : 'Section media',
                objectFit: sec.media.objectFit === 'contain' ? 'contain' : 'cover',
                focalX: clampNum(sec.media.focalX, 0, 100, 50),
                focalY: clampNum(sec.media.focalY, 0, 100, 50),
                zoom: clampNum(sec.media.zoom, 1, 2, 1),
                aspectRatio:
                  sec.media.aspectRatio === '16/9' ||
                  sec.media.aspectRatio === '16/10' ||
                  sec.media.aspectRatio === '4/3' ||
                  sec.media.aspectRatio === '21/9'
                    ? sec.media.aspectRatio
                    : 'auto',
                overlayColor: sanitizeHexColor(sec.media.overlayColor, '#07090D'),
                overlayOpacity: clampNum(sec.media.overlayOpacity, 0, 0.95, 0.4),
                captionDate: typeof sec.media.captionDate === 'string' ? sec.media.captionDate.slice(0, 60) : undefined,
                captionTitle: typeof sec.media.captionTitle === 'string' ? sec.media.captionTitle.slice(0, 140) : undefined,
                captionActionLabel: typeof sec.media.captionActionLabel === 'string' ? sec.media.captionActionLabel.slice(0, 40) : undefined,
                captionActionHref: sec.media.captionActionHref ? sanitizeVisualHref(sec.media.captionActionHref, '/contact') : undefined,
              }
            : undefined,
          buttons: Array.isArray(sec?.buttons)
            ? sec.buttons.slice(0, 6).map((btn, bIdx) => ({
                id: typeof btn?.id === 'string' && btn.id.trim() ? btn.id.slice(0, 60) : `btn-${idx}-${bIdx}`,
                label: typeof btn?.label === 'string' ? btn.label.slice(0, 48) : 'Button',
                href: sanitizeVisualHref(btn?.href, '/'),
                icon: (btn?.icon || 'none') as VisualIconName,
                variant:
                  btn?.variant === 'secondary' || btn?.variant === 'outline' || btn?.variant === 'ghost'
                    ? btn.variant
                    : 'primary',
                visible: btn?.visible !== false,
                isExternal: Boolean(btn?.isExternal),
                openInNewTab: Boolean(btn?.openInNewTab),
              }))
            : [],
        }))
      : base.sections,
  };

  return normalized;
}

export function parseVisualConfigJson(json?: string | null): VisualSiteConfig {
  if (!json) return cloneVisualConfig(DEFAULT_VISUAL_CONFIG);
  try {
    return normalizeVisualConfig(JSON.parse(json));
  } catch {
    return cloneVisualConfig(DEFAULT_VISUAL_CONFIG);
  }
}

export function serializeVisualConfig(cfg: VisualSiteConfig): string {
  const clean = normalizeVisualConfig(cfg);
  const str = JSON.stringify(clean);
  if (str.length > MAX_VISUAL_CONFIG_JSON_LENGTH) {
    throw new Error('Visual configuration exceeds maximum allowed size (80 KB). Remove unused custom sections.');
  }
  return str;
}

// ─── Section Array Manipulation Helpers ─────────────────────────────

export function moveSectionByIndex(
  sections: VisualSectionConfig[],
  fromIndex: number,
  toIndex: number,
): VisualSectionConfig[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= sections.length ||
    toIndex >= sections.length ||
    fromIndex === toIndex
  ) {
    return sections;
  }
  const next = sections.slice();
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function duplicateSectionById(
  sections: VisualSectionConfig[],
  sectionId: string,
): { sections: VisualSectionConfig[]; newId: string | null } {
  const idx = sections.findIndex((s) => s.id === sectionId);
  if (idx === -1) return { sections, newId: null };
  const copy = JSON.parse(JSON.stringify(sections[idx])) as VisualSectionConfig;
  const newId = makeUid('sec');
  copy.id = newId;
  copy.label = `${copy.label} (Copy)`.slice(0, 80);
  copy.buttons = copy.buttons.map((b) => ({ ...b, id: makeUid('btn') }));
  const next = sections.slice();
  next.splice(idx + 1, 0, copy);
  return { sections: next, newId };
}

export function removeSectionById(
  sections: VisualSectionConfig[],
  sectionId: string,
): VisualSectionConfig[] {
  if (sections.length <= 1) return sections;
  return sections.filter((s) => s.id !== sectionId);
}

// ─── Bounded Undo / Redo History Engine ─────────────────────────────

export interface VisualHistoryState {
  past: VisualSiteConfig[];
  present: VisualSiteConfig;
  future: VisualSiteConfig[];
}

export function createHistoryState(initial: VisualSiteConfig): VisualHistoryState {
  return { past: [], present: cloneVisualConfig(initial), future: [] };
}

export function pushHistoryState(
  state: VisualHistoryState,
  next: VisualSiteConfig,
  maxDepth = MAX_HISTORY_STATES,
): VisualHistoryState {
  const past = [...state.past, cloneVisualConfig(state.present)].slice(-maxDepth);
  return {
    past,
    present: cloneVisualConfig(next),
    future: [],
  };
}

export function undoHistory(state: VisualHistoryState): VisualHistoryState {
  if (state.past.length === 0) return state;
  const previous = state.past[state.past.length - 1];
  return {
    past: state.past.slice(0, -1),
    present: cloneVisualConfig(previous),
    future: [cloneVisualConfig(state.present), ...state.future].slice(0, MAX_HISTORY_STATES),
  };
}

export function redoHistory(state: VisualHistoryState): VisualHistoryState {
  if (state.future.length === 0) return state;
  const [next, ...rest] = state.future;
  return {
    past: [...state.past, cloneVisualConfig(state.present)].slice(-MAX_HISTORY_STATES),
    present: cloneVisualConfig(next),
    future: rest,
  };
}

export function buildVisualCssVariables(cfg: VisualSiteConfig): CSSProperties {
  const t = cfg.theme;
  return {
    ['--ramti-primary' as string]: t.primaryColor,
    ['--ramti-secondary' as string]: t.secondaryColor,
    ['--ramti-bg' as string]: t.bgBase,
    ['--ramti-surface' as string]: t.surfaceColor,
    ['--ramti-border' as string]: t.borderColor,
    ['--ramti-text' as string]: t.textPrimary,
    ['--ramti-muted' as string]: t.textSecondary,
    ['--ramti-card-radius' as string]: `${t.cardRadius}px`,
    ['--ramti-font-display' as string]: `"${t.fontDisplay}", system-ui, sans-serif`,
    ['--ramti-font-body' as string]: `"${t.fontBody}", system-ui, sans-serif`,
    ['--ramti-font-scale' as string]: String(t.baseFontScale),
    ['--ramti-fx-speed' as string]: String(cfg.effects?.enabled ? cfg.effects.speed : 0.001),
  };
}
