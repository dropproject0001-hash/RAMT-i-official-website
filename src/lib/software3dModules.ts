export type SoftwareModuleId = 'ael-pro' | 'ra-remap' | 'autosync' | 'fuse-lab';

export interface Software3dModuleSpec {
  id: SoftwareModuleId;
  indexLabel: string;
  name: string;
  shortLabel: string;
  subtitle: string;
  tagline: string;
  primaryMetricLabel: string;
  primaryMetricValue: string;
  secondaryMetricLabel: string;
  secondaryMetricValue: string;
  accentHex: string;
  cameraPosition: [number, number, number];
  cameraTarget: [number, number, number];
  highlights: string[];
}

export const SOFTWARE_3D_MODULES: readonly Software3dModuleSpec[] = [
  {
    id: 'ael-pro',
    indexLabel: '01',
    name: 'Auto Electric Lab Pro Remastered',
    shortLabel: 'Lab Pro 3D',
    subtitle: '23-Pin Bench Harness · BTS141 MOSFET Thermal Rig',
    tagline:
      'Interactive 3D bench rig visualizing the 23-pin diagnostic loom, finned aluminum MOSFET heatsink thermal rail, and polycarbonate inspection shield.',
    primaryMetricLabel: 'Thermal Cutoff',
    primaryMetricValue: '85.0 °C',
    secondaryMetricLabel: 'CAN Impedance',
    secondaryMetricValue: '60.0 Ω',
    accentHex: '#c8371e',
    cameraPosition: [6.4, 5.2, 7.6],
    cameraTarget: [0, 0.25, 0],
    highlights: [
      '23-pin keyed continuity header',
      'Finned aluminum MOSFET heat dissipation stack',
      '4-layer protected fault-injection tray',
    ],
  },
  {
    id: 'ra-remap',
    indexLabel: '02',
    name: 'RA MTI Remap',
    shortLabel: 'Remap 3D Matrix',
    subtitle: '3D Ignition & Fuel Surface · SHA-256 Baseline Guard',
    tagline:
      'Volumetric 3D calibration matrix comparing live timing advance and boost targets against the locked factory baseline before CRC32 flash commit.',
    primaryMetricLabel: 'Hash Guard',
    primaryMetricValue: 'SHA-256',
    secondaryMetricLabel: 'Flash Check',
    secondaryMetricValue: 'CRC32 Verified',
    accentHex: '#2e8bff',
    cameraPosition: [6.2, 5.4, 7.4],
    cameraTarget: [0, 0.45, 0],
    highlights: [
      '10×10 volumetric timing & boost surface',
      'Pre-flash baseline comparison prism',
      'TriCore / SuperH boot-pin voltage interlock',
    ],
  },
  {
    id: 'autosync',
    indexLabel: '03',
    name: 'AutoSync Telemetry',
    shortLabel: 'AutoSync 3D Bus',
    subtitle: '100 Hz CAN-FD Acquisition · J1962 OBD-II Bridge',
    tagline:
      'Live 3D signal core modeling dual-bus CAN-FD transceiver packets, concentric telemetry rings, and synchronized PID frame arbitration.',
    primaryMetricLabel: 'Sample Rate',
    primaryMetricValue: '100 Hz',
    secondaryMetricLabel: 'Frame Latency',
    secondaryMetricValue: '< 10 ms',
    accentHex: '#15a374',
    cameraPosition: [6.0, 4.9, 7.5],
    cameraTarget: [0, 0.35, 0],
    highlights: [
      'Rotating differential CAN-H / CAN-L packet rings',
      'J1962 16-pin anodized OBD-II bridge core',
      'Real-time RPM & throttle load modulation',
    ],
  },
  {
    id: 'fuse-lab',
    indexLabel: '04',
    name: 'Fuse Lab — Live ECU Reading & Editing',
    shortLabel: 'Fuse Lab 3D',
    subtitle: 'Smart Junction Matrix · Live EEPROM Read/Write Bench',
    tagline:
      'Designed with Fuse Lab Engineer Sean Schultz (BMWnerd) — 3D smart fuse carrier paired with direct live ECU memory reading, hex editing, and rail current balancing.',
    primaryMetricLabel: 'ECU Bus',
    primaryMetricValue: 'CAN-FD + GPT',
    secondaryMetricLabel: 'Bench Protection',
    secondaryMetricValue: 'Current-Sensed',
    accentHex: '#e5a93c',
    cameraPosition: [6.5, 5.3, 7.5],
    cameraTarget: [0, 0.3, 0],
    highlights: [
      'Color-coded JCASE & mini blade current-sensed fuses',
      'Dual BMW & Italian ECU breakout harness interface',
      'Live EEPROM sector probe beam & CRC32 lock indicator',
    ],
  },
] as const;

export function getSoftware3dModule(id: SoftwareModuleId): Software3dModuleSpec {
  return SOFTWARE_3D_MODULES.find((m) => m.id === id) ?? SOFTWARE_3D_MODULES[0];
}

export function computeThermalGlowRatio(amperes: number): number {
  if (!Number.isFinite(amperes)) return 0;
  return Math.max(0, Math.min(1, (amperes - 5) / 40));
}

export function computeCalibrationBarHeight(
  rowIndex: number,
  colIndex: number,
  mapPreset: 'stock' | 'stage1' | 'track',
): number {
  const r = Math.max(0, Math.min(7, rowIndex));
  const c = Math.max(0, Math.min(7, colIndex));
  const base = 0.28 + (r / 7) * 0.85 + Math.sin((c / 7) * Math.PI * 0.85) * 0.42;
  if (mapPreset === 'stock') return Number(base.toFixed(3));
  if (mapPreset === 'stage1') return Number((base * 1.18 + 0.14).toFixed(3));
  return Number((base * 1.34 + 0.24).toFixed(3));
}
