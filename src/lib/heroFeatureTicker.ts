export interface HeroSoftwareFeatureItem {
  id: string;
  code: string;
  project: string;
  headline: string;
  spec: string;
  targetId: string;
}

export const HERO_SOFTWARE_FEATURES: HeroSoftwareFeatureItem[] = [
  {
    id: 'ael-pro',
    code: '01 · LAB PRO',
    project: 'Auto Electric Lab Pro Remastered',
    headline: '23-Pin Bench Continuity & BTS141 MOSFET Thermal Cutoff Simulation',
    spec: '85°C Auto-Throttle · 60 Ω CAN Termination · Interactive 3D Rig',
    targetId: 'system-ael',
  },
  {
    id: 'ra-remap',
    code: '02 · REMAP',
    project: 'RA MTI Remap Suite',
    headline: 'Deterministic ECU Calibration with Locked SHA-256 OEM Baselines',
    spec: 'BMW N55 / TriCore Maps · Mandatory Pre-Flash CRC32 Guard',
    targetId: 'system-remap',
  },
  {
    id: 'fuse-lab',
    code: '03 · FUSE LAB',
    project: 'Fuse Lab — Live ECU Reading & Editing',
    headline: 'Real-Time Blade Fuse Matrix & Live EEPROM Hex Buffer Modification',
    spec: 'Co-Engineered w/ Engr. Sean Schultz (BMWnerd) · Florida USA × PH',
    targetId: 'fuse-lab',
  },
  {
    id: 'autosync',
    code: '04 · AUTOSYNC',
    project: 'AutoSync Live OBD-II & CAN-FD Cockpit',
    headline: '100 Hz Multi-Channel Waveform Scrubbing & Decoded 0x7E8 Hex Stream',
    spec: '<10 ms Latency · Live Crosshair Frame Telemetry',
    targetId: 'telemetry',
  },
  {
    id: 'modules-3d',
    code: '05 · 3D TWIN',
    project: 'Interactive Live 3D Software Modules',
    headline: 'Explodable Three.js Inspection Rigs Across All Four RAMTi Platforms',
    spec: 'OrbitControls · Thermal Glow · Volumetric Calibration Matrix',
    targetId: 'modules-3d',
  },
];

export const HERO_MARQUEE_SEGMENTS: string[] = [
  'AUTO ELECTRIC LAB PRO REMASTERED — 23-PIN BENCH HARNESS & MOSFET THERMAL SIMULATION',
  'RA MTI REMAP — LOCKED SHA-256 OEM BASELINES & PRE-FLASH CRC32 VERIFICATION',
  'FUSE LAB LIVE ECU READING & EDITING — SMART BLADE FUSE TELEMETRY & LIVE HEX EDITOR',
  'AUTOSYNC TELEMETRY — 100 HZ OBD-II & CAN-FD 0x7E8 PACKET INSPECTION',
  'LIVE 3D HARDWARE & SOFTWARE MODULES — INTERACTIVE THREE.JS ORBIT & EXPLODE VIEWS',
  'MADE IN THE PHILIPPINES × FLORIDA USA COLLABORATION — RAMT-INNOVATIONS',
];

export function getNextHeroFeatureIndex(currentIndex: number, total: number): number {
  if (!Number.isFinite(total) || total <= 0) return 0;
  if (!Number.isFinite(currentIndex) || currentIndex < 0) return 0;
  return (Math.floor(currentIndex) + 1) % total;
}
