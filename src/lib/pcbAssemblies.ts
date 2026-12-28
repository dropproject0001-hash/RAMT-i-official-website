export type HardwareViewPreset = 'iso' | 'top' | 'mcu' | 'connector' | 'side';

export type SolderMaskFinish = 'obsidian' | 'emerald' | 'cobalt';

export type PcbComponentCategory =
  | 'mcu'
  | 'transceiver'
  | 'power'
  | 'connector'
  | 'sensor'
  | 'heatsink'
  | 'enclosure'
  | 'crystal'
  | 'diode'
  | 'capacitor';

export interface PcbComponentSpec {
  id: string;
  designator: string;
  name: string;
  partNumber: string;
  category: PcbComponentCategory;
  packageType: string;
  railOrBus: string;
  description: string;
  /** World X/Z offset relative to PCB center (board is 6.8 x 4.4 units). */
  position: [number, number];
  /** Footprint width (X), depth (Z), height (Y) in scene units. */
  size: [number, number, number];
  /** Optional Y-axis rotation in radians. */
  rotationY?: number;
  /** Optional accent tint for silkscreen highlight/selection ring. */
  accentHex?: string;
}

export interface PcbBoardProfile {
  slug: string;
  boardCode: string;
  boardTitle: string;
  subtitle: string;
  revision: string;
  layerCount: number;
  dimensionsMm: string;
  defaultFinish: SolderMaskFinish;
  enclosureLabel: string;
  primaryVoltage: string;
  busProtocol: string;
  components: PcbComponentSpec[];
  /** Paired trace paths connecting PCB pads as [x, z] waypoints. */
  traces: Array<{
    points: Array<[number, number]>;
    width?: number;
    linkedComponentId?: string;
    colorRole?: 'signal' | 'power' | 'ground';
  }>;
}

export interface SolderMaskTheme {
  id: SolderMaskFinish;
  label: string;
  swatchHex: string;
  maskHex: number;
  maskRoughness: number;
  traceHex: number;
  silkscreenHex: string;
  coreEdgeHex: number;
  boardLabelHex: string;
}

export const SOLDER_MASK_THEMES: Record<SolderMaskFinish, SolderMaskTheme> = {
  obsidian: {
    id: 'obsidian',
    label: 'Obsidian',
    swatchHex: '#182434',
    maskHex: 0x111a26,
    maskRoughness: 0.44,
    traceHex: 0x2c6db8,
    silkscreenHex: '#DCE5F2',
    coreEdgeHex: 0x4b4232,
    boardLabelHex: '#52A0FF',
  },
  emerald: {
    id: 'emerald',
    label: 'Lab Green',
    swatchHex: '#114232',
    maskHex: 0x0e3528,
    maskRoughness: 0.42,
    traceHex: 0x2a805f,
    silkscreenHex: '#E8F2EC',
    coreEdgeHex: 0x6b5c3e,
    boardLabelHex: '#6CE0A5',
  },
  cobalt: {
    id: 'cobalt',
    label: 'Cobalt',
    swatchHex: '#163564',
    maskHex: 0x0f2a52,
    maskRoughness: 0.4,
    traceHex: 0x387cd1,
    silkscreenHex: '#E8F0FA',
    coreEdgeHex: 0x5c5342,
    boardLabelHex: '#7FB8FF',
  },
};

export interface ExplodedLayerOffsets {
  enclosure: number;
  standoffs: number;
  pcb: number;
  traces: number;
  components: number;
  heatsink: number;
  shield: number;
}

export function clampExplodeFactor(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function computeExplodedLayerOffsets(explodeFactor: number): ExplodedLayerOffsets {
  const t = clampExplodeFactor(explodeFactor);
  return {
    enclosure: t === 0 ? 0 : -1.15 * t,
    standoffs: t === 0 ? 0 : -0.52 * t,
    pcb: 0,
    traces: 0.14 * t,
    components: 0.42 * t,
    heatsink: 1.05 * t,
    shield: 1.68 * t,
  };
}

export function getSolderMaskTheme(finish: SolderMaskFinish): SolderMaskTheme {
  return SOLDER_MASK_THEMES[finish] ?? SOLDER_MASK_THEMES.obsidian;
}

export interface CameraPresetPose {
  id: HardwareViewPreset;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export const CAMERA_PRESETS: Record<HardwareViewPreset, CameraPresetPose> = {
  iso: {
    id: 'iso',
    label: 'Iso',
    position: [7.4, 6.2, 8.9],
    target: [0, -0.22, 0.28],
  },
  top: {
    id: 'top',
    label: 'Top',
    position: [0.01, 9.8, 0.4],
    target: [0, 0.05, 0.38],
  },
  mcu: {
    id: 'mcu',
    label: 'MCU',
    position: [1.7, 2.75, 3.3],
    target: [-0.45, 0.25, 0.05],
  },
  connector: {
    id: 'connector',
    label: 'I/O',
    position: [5.5, 2.6, 2.9],
    target: [2.35, 0.25, 0.25],
  },
  side: {
    id: 'side',
    label: 'Side',
    position: [0.1, 1.55, 9.2],
    target: [0, 0.0, 0.35],
  },
};

export const CAMERA_PRESET_ORDER: HardwareViewPreset[] = ['iso', 'top', 'mcu', 'connector', 'side'];

/** Base shared hardware layout tuned cleanly to a 6.8 x 4.4 PCB footprint. */
function buildDiagnosticBoard(
  overrides: Pick<
    PcbBoardProfile,
    'slug' | 'boardCode' | 'boardTitle' | 'subtitle' | 'revision' | 'layerCount' | 'dimensionsMm' | 'defaultFinish' | 'enclosureLabel' | 'primaryVoltage' | 'busProtocol'
  >,
  labels: {
    mcuName: string;
    mcuPart: string;
    mcuDesc: string;
    transceiverName: string;
    transceiverPart: string;
    transceiverDesc: string;
    powerStageName: string;
    powerStagePart: string;
    powerStageDesc: string;
    connectorName: string;
    connectorPart: string;
    connectorDesc: string;
    sensorName?: string;
    sensorPart?: string;
    sensorDesc?: string;
  },
): PcbBoardProfile {
  const components: PcbComponentSpec[] = [
    {
      id: 'u1-mcu',
      designator: 'U1',
      name: labels.mcuName,
      partNumber: labels.mcuPart,
      category: 'mcu',
      packageType: 'LQFP-100 / QFN',
      railOrBus: '3.3V Core · SPI / CAN',
      description: labels.mcuDesc,
      position: [-0.45, -0.1],
      size: [1.32, 0.18, 1.32],
      accentHex: '#52A0FF',
    },
    {
      id: 'q1-driver',
      designator: 'Q1',
      name: labels.powerStageName,
      partNumber: labels.powerStagePart,
      category: 'heatsink',
      packageType: 'TO-263 D2PAK + Finned Sink',
      railOrBus: overrides.primaryVoltage,
      description: labels.powerStageDesc,
      position: [-2.15, -0.82],
      size: [1.18, 0.62, 1.08],
      accentHex: '#E5A93D',
    },
    {
      id: 'u2-can',
      designator: 'U2',
      name: labels.transceiverName,
      partNumber: labels.transceiverPart,
      category: 'transceiver',
      packageType: 'SOIC-8 Isolated',
      railOrBus: overrides.busProtocol,
      description: labels.transceiverDesc,
      position: [1.22, -0.78],
      size: [0.68, 0.14, 0.56],
      accentHex: '#4CD4B0',
    },
    {
      id: 'j1-io',
      designator: 'J1',
      name: labels.connectorName,
      partNumber: labels.connectorPart,
      category: 'connector',
      packageType: 'Keyed 2x12 Shrouded Header',
      railOrBus: `${overrides.primaryVoltage} · ${overrides.busProtocol}`,
      description: labels.connectorDesc,
      position: [2.62, 0.0],
      size: [0.92, 0.56, 2.55],
      accentHex: '#52A0FF',
    },
    {
      id: 'u3-reg',
      designator: 'L1 / U3',
      name: 'Regulated Buck Supply',
      partNumber: 'TPS54331 · 22µH Shielded',
      category: 'power',
      packageType: 'SMD Power Module',
      railOrBus: `${overrides.primaryVoltage} → 5.0V / 3.3V`,
      description: 'Wide-input automotive buck regulator with reverse-polarity protection, EMI filtering, and low-ripple logic rails.',
      position: [-2.05, 1.02],
      size: [0.88, 0.44, 0.88],
      accentHex: '#F0A243',
    },
    {
      id: 'd2-tvs',
      designator: 'D2',
      name: 'Flyback & ESD Clamp',
      partNumber: 'SMBJ36A TVS',
      category: 'diode',
      packageType: 'SMB DO-214AA',
      railOrBus: '36V Clamping Surge',
      description: 'High-speed transient voltage suppressor protecting injector drivers and ECU communication lines against load-dump spikes.',
      position: [-0.85, -1.42],
      size: [0.58, 0.18, 0.34],
      accentHex: '#E07A5F',
    },
    {
      id: 'u4-sense',
      designator: 'U4',
      name: labels.sensorName || 'Current & Voltage Sense',
      partNumber: labels.sensorPart || 'INA219 / Shunt 10mΩ',
      category: 'sensor',
      packageType: 'MSOP-10 Precision',
      railOrBus: 'I²C · 12-Bit ADC',
      description: labels.sensorDesc || 'Real-time rail current, battery voltage, and differential drop monitor feeding oscilloscope and diagnostic safety interlocks.',
      position: [0.88, 1.15],
      size: [0.66, 0.14, 0.6],
      accentHex: '#6EC8FF',
    },
    {
      id: 'y1-xtal',
      designator: 'Y1',
      name: 'Reference Clock Crystal',
      partNumber: '16.000 MHz HC-49S',
      category: 'crystal',
      packageType: 'Brushed Metal Can',
      railOrBus: '±20 ppm Timebase',
      description: 'Precision quartz reference supplying deterministic timing for CAN bit-sampling, PWM edges, and logic capture.',
      position: [-0.35, 1.28],
      size: [0.58, 0.24, 0.28],
      accentHex: '#C8D3E3',
    },
    {
      id: 'c1-bank',
      designator: 'C1 / C2',
      name: 'Bulk Filter Capacitors',
      partNumber: '470µF 50V Low-ESR',
      category: 'capacitor',
      packageType: 'Radial SMD Polymer Can',
      railOrBus: 'DC Rail Decoupling',
      description: 'High-temperature automotive electrolytic cans stabilizing cranking dips and high-frequency switching transients.',
      position: [-1.05, 1.32],
      size: [0.66, 0.56, 0.42],
      accentHex: '#9EB3CE',
    },
    {
      id: 'enc-chassis',
      designator: 'CH1',
      name: overrides.enclosureLabel,
      partNumber: '6061-T6 Anodized Base',
      category: 'enclosure',
      packageType: 'CNC Machined Housing',
      railOrBus: 'Chassis Ground · Thermal Path',
      description: 'Milled aluminum lower carrier with brass hex standoffs providing RF shielding, mechanical mounting, and thermal sinking.',
      position: [0, 0],
      size: [7.2, 0.34, 4.8],
      accentHex: '#7A8DA6',
    },
  ];

  const traces: PcbBoardProfile['traces'] = [
    // Differential CAN pair from connector to transceiver and MCU
    { points: [[2.15, -0.72], [1.65, -0.72], [1.56, -0.78]], linkedComponentId: 'u2-can', colorRole: 'signal', width: 0.045 },
    { points: [[2.15, -0.86], [1.65, -0.86], [1.56, -0.84]], linkedComponentId: 'u2-can', colorRole: 'signal', width: 0.045 },
    { points: [[0.86, -0.72], [0.45, -0.72], [0.22, -0.45]], linkedComponentId: 'u1-mcu', colorRole: 'signal', width: 0.04 },
    { points: [[0.86, -0.86], [0.4, -0.86], [0.14, -0.58]], linkedComponentId: 'u1-mcu', colorRole: 'signal', width: 0.04 },
    // Power rail from connector to buck regulator and driver stage
    { points: [[2.15, 0.92], [1.45, 0.92], [1.1, 1.15]], linkedComponentId: 'u4-sense', colorRole: 'power', width: 0.06 },
    { points: [[0.55, 1.15], [-0.08, 1.65], [-1.5, 1.65], [-2.05, 1.4]], linkedComponentId: 'u3-reg', colorRole: 'power', width: 0.065 },
    { points: [[-2.05, 0.56], [-2.05, 0.1], [-2.15, -0.24]], linkedComponentId: 'q1-driver', colorRole: 'power', width: 0.07 },
    // Driver flyback clamp trace
    { points: [[-1.56, -1.18], [-1.18, -1.18], [-0.85, -1.42]], linkedComponentId: 'd2-tvs', colorRole: 'power', width: 0.055 },
    { points: [[-1.55, -0.42], [-1.15, -0.42], [-1.1, -0.15]], linkedComponentId: 'u1-mcu', colorRole: 'signal', width: 0.04 },
    // Clock & sense traces to MCU
    { points: [[-0.35, 1.12], [-0.35, 0.58]], linkedComponentId: 'y1-xtal', colorRole: 'signal', width: 0.035 },
    { points: [[0.52, 1.15], [0.15, 0.95], [0.05, 0.56]], linkedComponentId: 'u4-sense', colorRole: 'signal', width: 0.038 },
    // Ground return bus
    { points: [[2.15, 0.42], [1.4, 0.42], [0.85, -0.05], [0.22, -0.05]], linkedComponentId: 'j1-io', colorRole: 'ground', width: 0.045 },
    { points: [[-1.05, 1.05], [-1.42, 0.65], [-1.42, 0.1]], linkedComponentId: 'c1-bank', colorRole: 'ground', width: 0.05 },
  ];

  return {
    ...overrides,
    components,
    traces,
  };
}

export const PROJECT_PCB_PROFILES: Record<string, PcbBoardProfile> = {
  'auto-electric-lab-remastered-executive-edition': buildDiagnosticBoard(
    {
      slug: 'auto-electric-lab-remastered-executive-edition',
      boardCode: 'RAMTI-LABPRO-X4',
      boardTitle: 'OpenDIAG ESP32-S3 & Injector Stage',
      subtitle: 'Flagship executive diagnostic board integrating 9 OBD protocols, BTS141 driver stage, and dual-channel sampling.',
      revision: 'REV 4.2',
      layerCount: 4,
      dimensionsMm: '118 × 76 mm',
      defaultFinish: 'obsidian',
      enclosureLabel: 'CNC Executive Diagnostic Base',
      primaryVoltage: '12V / 24V DC',
      busProtocol: 'ISO 11898 CAN · 500 kbps',
    },
    {
      mcuName: 'ESP32-S3 / RH850 Diagnostic Core',
      mcuPart: 'ESP32-S3-WROOM / SH7058',
      mcuDesc: 'Primary dual-core controller running protocol state machines, BLE/USB bridging, PWM generation, and 6.38 kHz logic edge capture.',
      transceiverName: 'Differential CAN Transceiver',
      transceiverPart: 'TJA1051T/3 · 500 kbps',
      transceiverDesc: 'Isolated ISO 11898 high-speed CAN transceiver bridging CAN_H / CAN_L differential bus lines to the logic monitor.',
      powerStageName: 'Injector MOSFET & Heatsink',
      powerStagePart: 'BTS141 Smart Low-Side',
      powerStageDesc: 'Protected automotive low-side driver stage modeled in PCB Vision (NET_INJ_1_LOW 12.58V DC) with thermal dissipation fins.',
      connectorName: 'Toyota / Denso ECU Header',
      connectorPart: '24-Pin Keyed Bench Socket',
      connectorDesc: 'High-retention keyed breakout connector supporting 82-pin ECU harness mapping, continuity probing, and 120Ω termination.',
    },
  ),
  autosync: buildDiagnosticBoard(
    {
      slug: 'autosync',
      boardCode: 'AUTOSYNC-CAN2',
      boardTitle: 'OBD-II Live Telemetry Dongle PCB',
      subtitle: 'Compact high-speed CAN and K-Line acquisition board engineered for low-latency cockpit telemetry.',
      revision: 'REV 2.8',
      layerCount: 4,
      dimensionsMm: '92 × 58 mm',
      defaultFinish: 'cobalt',
      enclosureLabel: 'Anodized OBD-II Cockpit Shell',
      primaryVoltage: '12V Vehicle Bus',
      busProtocol: 'ISO 15765-4 CAN · 11/29-bit',
    },
    {
      mcuName: 'Telemetry Acquisition MCU',
      mcuPart: 'STM32 / ESP32-S3 Dual-Core',
      mcuDesc: 'Handles deterministic PID polling, freeze-frame buffering, timestamp alignment, and low-latency BLE/USB streaming.',
      transceiverName: 'CAN + K-Line Front-End',
      transceiverPart: 'MCP2562FD / L9637D',
      transceiverDesc: 'Dual-bus automotive transceiver layer supporting modern 500 kbps CAN and legacy ISO 9141 / KWP2000 K-Line vehicles.',
      powerStageName: 'Load-Dump Input Filter',
      powerStagePart: 'PMOS Ideal Diode + Sink',
      powerStageDesc: 'Continuous voltage-monitored supply stage rejecting cranking transients and alternator ripple during road logging.',
      connectorName: 'J1962 OBD-II Edge Header',
      connectorPart: '16-Pin Pass-Through Array',
      connectorDesc: 'Reinforced automotive diagnostic bus interface carrying CAN_H, CAN_L, K-Line, switched ignition, and chassis grounds.',
    },
  ),
  'ra-mti-remap': buildDiagnosticBoard(
    {
      slug: 'ra-mti-remap',
      boardCode: 'RAMTI-FLASH-R3',
      boardTitle: 'Bench ECU Calibration Interface',
      subtitle: 'Voltage-stabilized bench flashing and checksum verification board with controlled boot/reset sequencing.',
      revision: 'REV 3.1',
      layerCount: 4,
      dimensionsMm: '112 × 74 mm',
      defaultFinish: 'obsidian',
      enclosureLabel: 'Shielded Calibration Bench Housing',
      primaryVoltage: '12V / 24V Regulated',
      busProtocol: 'CAN / JTAG / AUD Boot',
    },
    {
      mcuName: 'Calibration Sequencing Controller',
      mcuPart: 'ARM Cortex-M7 Supervisor',
      mcuDesc: 'Coordinates safe read/backup/write state gates, hardware checksum checks, and automatic recovery rollback triggers.',
      transceiverName: 'Isolated Flash Bus Transceiver',
      transceiverPart: 'ISO1042DWVR Reinforced',
      transceiverDesc: 'Galvanically isolated CAN-FD interface eliminating ground loops between workshop host PCs and powered ECUs.',
      powerStageName: 'Boot Voltage & Relay Stage',
      powerStagePart: 'High-Side Smart FET Bank',
      powerStageDesc: 'Precision-switched ignition and boot-pin power driver preventing brownouts during flash erase/write cycles.',
      connectorName: 'Bench Breakout Harness Header',
      connectorPart: '24-Pin Color-Keyed Loom',
      connectorDesc: 'Quick-latch multi-ECU harness port exposing boot, GPT, CAN, K-Line, and regulated bench supply rails.',
    },
  ),
  'auto-electric-lab': buildDiagnosticBoard(
    {
      slug: 'auto-electric-lab',
      boardCode: 'AEL-CORE-B2',
      boardTitle: 'Electrical Circuit Trainer Board',
      subtitle: 'Foundational relay, fuse, and sensor breakout PCB supporting repeatable starting and charging diagnostics.',
      revision: 'REV 2.4',
      layerCount: 2,
      dimensionsMm: '128 × 84 mm',
      defaultFinish: 'emerald',
      enclosureLabel: 'Insulated Lab Base Frame',
      primaryVoltage: '12V Regulated Bench',
      busProtocol: 'Analog / Relay Logic',
    },
    {
      mcuName: 'Fault Injection Logic Matrix',
      mcuPart: 'MCU Switch Controller',
      mcuDesc: 'Drives open-circuit, short-to-ground, and high-resistance drop relays cleanly without risking live vehicle harnesses.',
      transceiverName: 'Probe Continuity Interface',
      transceiverPart: 'Buffered Comparator Array',
      transceiverDesc: 'Reads virtual and physical DMM probe points across ignition, lighting, and relay coils with over-voltage clamping.',
      powerStageName: 'Relay & Load Driver Bank',
      powerStagePart: '4-Channel Protected FET',
      powerStageDesc: 'High-current automotive load switches simulating headlights, fuel pump, cooling fan, and starter solenoid draws.',
      connectorName: 'Banana & Harness Test Header',
      connectorPart: '24-Point Probing Rail',
      connectorDesc: 'Numbered test terminals designed for repeated multimeter, test-light, and oscilloscope clamp access.',
    },
  ),
  'auto-electric-lab-academic-version': buildDiagnosticBoard(
    {
      slug: 'auto-electric-lab-academic-version',
      boardCode: 'AEL-ACAD-C1',
      boardTitle: 'Classroom Fault-Practicum Board',
      subtitle: 'Ruggedized instructional PCB built for TESDA NC II-III and ASE A6 competency labs with safe interlocks.',
      revision: 'REV 1.9',
      layerCount: 2,
      dimensionsMm: '132 × 88 mm',
      defaultFinish: 'emerald',
      enclosureLabel: 'Classroom ESD Carrier Base',
      primaryVoltage: '12V Current-Limited',
      busProtocol: 'Guided Fault Bus',
    },
    {
      mcuName: 'Curriculum Lab Supervisor',
      mcuPart: 'Student Assessment MCU',
      mcuDesc: 'Executes instructor-locked fault scenarios across 12 structured competency modules with instant reset between cohorts.',
      transceiverName: 'Student Station Telemetry Link',
      transceiverPart: 'Isolated UART / CAN Node',
      transceiverDesc: 'Reports safe test-point measurements and interlock trips to the classroom lab dashboard.',
      powerStageName: 'Current-Limited Load Bank',
      powerStagePart: 'Resettable PTC + MOSFET',
      powerStageDesc: 'Short-circuit tolerant power stage engineered to withstand student mis-wiring without blown fuses.',
      connectorName: 'Color-Coded Lab Harness Port',
      connectorPart: '24-Terminal Keyed Header',
      connectorDesc: 'Clear silkscreen-indexed connectors guiding students through schematic-to-physical terminal tracing.',
    },
  ),
  ramp: buildDiagnosticBoard(
    {
      slug: 'ramp',
      boardCode: 'RAMP-PWR-M1',
      boardTitle: 'Modular Power & Interlock Backplane',
      subtitle: 'Interchangeable aluminum/carbon rig backplane distributing protected 12V/24V power and signal routing.',
      revision: 'REV 1.5',
      layerCount: 4,
      dimensionsMm: '140 × 90 mm',
      defaultFinish: 'obsidian',
      enclosureLabel: 'Modular Bay Chassis Plate',
      primaryVoltage: '12V / 24V Dual Rail',
      busProtocol: 'Backplane CAN + Interlock',
    },
    {
      mcuName: 'Power Supervisor Controller',
      mcuPart: 'RAMP Safety MCU',
      mcuDesc: 'Monitors bay interlocks, thermal limits, and automated test-runner sequencing across swapped hardware rigs.',
      transceiverName: 'Backplane Bus Transceiver',
      transceiverPart: 'Dual-Redundant CAN Node',
      transceiverDesc: 'Coordinates hot-swappable sensor and actuator modules with consistent frame arbitration.',
      powerStageName: 'High-Current Rail Switch',
      powerStagePart: 'Dual MOSFET + Extruded Sink',
      powerStageDesc: 'Distributes clean regulated current across bench rigs with hardware over-current trip protection.',
      connectorName: 'Blind-Mate Bay Interconnect',
      connectorPart: '24-Pin High-Current Socket',
      connectorDesc: 'Standardized aluminum-bay interface allowing rapid module swaps without manual re-wiring.',
    },
  ),
  ramti: buildDiagnosticBoard(
    {
      slug: 'ramti',
      boardCode: 'RAMTI-CORE-E1',
      boardTitle: 'RAMTI Ecosystem Reference Mainboard',
      subtitle: 'Unified reference hardware architecture interconnecting RA research, MTI interfacing, and AutoSync telemetry.',
      revision: 'REV 3.0',
      layerCount: 4,
      dimensionsMm: '124 × 80 mm',
      defaultFinish: 'obsidian',
      enclosureLabel: 'RAMTI CNC Reference Frame',
      primaryVoltage: '12V / 24V DC',
      busProtocol: 'Unified CAN / USB / BLE',
    },
    {
      mcuName: 'Core Ecosystem Processor',
      mcuPart: 'Dual-Core Embedded SoC',
      mcuDesc: 'Executes shared telemetry schemas, pinout maps, and diagnostic APIs across all linked RAMTI suites.',
      transceiverName: 'Multi-Protocol Bus Bridge',
      transceiverPart: 'CAN / K-Line / LIN Matrix',
      transceiverDesc: 'Standardized automotive network bridge serving Lab Pro, AutoSync, and Remap tools from one board design.',
      powerStageName: 'Protected Supply & Sink',
      powerStagePart: 'Automotive Power Front-End',
      powerStageDesc: 'Low-noise power conditioning engineered for workshop stability and long continuous test runs.',
      connectorName: 'Universal RAMTI Loom Header',
      connectorPart: '24-Pin Reference Socket',
      connectorDesc: 'Cross-compatible harness connector governed by the shared RAMTI pinout specification.',
    },
  ),
  ra: buildDiagnosticBoard(
    {
      slug: 'ra',
      boardCode: 'RA-DAQ-V1',
      boardTitle: 'Signal Acquisition & Validation Board',
      subtitle: 'High-linearity analog front-end designed for zero-fabrication waveform logging and correlation testing.',
      revision: 'REV 1.6',
      layerCount: 4,
      dimensionsMm: '110 × 70 mm',
      defaultFinish: 'cobalt',
      enclosureLabel: 'EMI-Shielded DAQ Enclosure',
      primaryVoltage: '12V Isolated DC',
      busProtocol: 'High-Speed SPI / CAN',
    },
    {
      mcuName: 'DSP Sampling Engine',
      mcuPart: 'High-Speed ADC Controller',
      mcuDesc: 'Streams synchronized differential voltage, current, and trigger timestamps for reproducible root-cause analysis.',
      transceiverName: 'Isolated Host Link',
      transceiverPart: 'ISO-CAN & USB Bridge',
      transceiverDesc: 'Transmits raw capture bursts cleanly with strict integrity checks and metadata tagging.',
      powerStageName: 'Ultra-Low-Noise Regulator',
      powerStagePart: 'LDO + Heatsink Shield',
      powerStageDesc: 'Separates analog reference rails from digital switching noise to keep waveform floor clean.',
      connectorName: 'Differential Probe Header',
      connectorPart: '24-Pin Shielded Input Array',
      connectorDesc: 'Matched-impedance input channels capturing oscilloscope traces, TPS/MAP sensors, and CAN frames.',
    },
  ),
  mti: buildDiagnosticBoard(
    {
      slug: 'mti',
      boardCode: 'MTI-COND-H2',
      boardTitle: 'Mechatronics Signal Conditioning PCB',
      subtitle: 'Ruggedized protection and isolation board bridging delicate automotive sensors to bench instrumentation.',
      revision: 'REV 2.1',
      layerCount: 4,
      dimensionsMm: '116 × 72 mm',
      defaultFinish: 'obsidian',
      enclosureLabel: 'Anodized Aluminum MTI Housing',
      primaryVoltage: '12V / 24V Surge-Rated',
      busProtocol: 'Isolated CAN / Sensor Bus',
    },
    {
      mcuName: 'Instrumentation Routing MCU',
      mcuPart: 'Industrial Real-Time Core',
      mcuDesc: 'Manages channel scaling, relay multiplexing, and hardware fault interlocks across mechanical test rigs.',
      transceiverName: 'Reinforced Bus Isolator',
      transceiverPart: '2.5 kVrms CAN Transceiver',
      transceiverDesc: 'Protects connected laptops and lab workstations from high-voltage inductive kicks and ground offsets.',
      powerStageName: 'Actuator Driver & Heatsink',
      powerStagePart: 'Protected H-Bridge / FET',
      powerStageDesc: 'Thermal-sunk driver stage powering bench solenoids, stepper valves, and PWM actuator tests.',
      connectorName: 'Keyed Breakout Loom Socket',
      connectorPart: '24-Pin Industrial Header',
      connectorDesc: 'High-cycle contact header designed for repeated mechatronic harness prototyping.',
    },
  ),
};

export function getPcbProfileForProject(
  slug: string,
  title: string,
  categoryName: string,
): PcbBoardProfile {
  if (PROJECT_PCB_PROFILES[slug]) {
    return PROJECT_PCB_PROFILES[slug];
  }
  const code = slug.toUpperCase().replace(/[^A-Z0-9]+/g, '-').slice(0, 14) || 'HUB-BOARD';
  return buildDiagnosticBoard(
    {
      slug,
      boardCode: `${code}-R1`,
      boardTitle: `${title} Control Board`,
      subtitle: `Interactive 3D hardware architecture overview for ${title} (${categoryName}).`,
      revision: 'REV 1.0',
      layerCount: 4,
      dimensionsMm: '114 × 74 mm',
      defaultFinish: 'obsidian',
      enclosureLabel: 'Anodized Engineering Base',
      primaryVoltage: '12V / 24V DC',
      busProtocol: 'CAN / Serial Bus',
    },
    {
      mcuName: 'Primary System Controller',
      mcuPart: 'Embedded Dual-Core MCU',
      mcuDesc: 'Executes core logic, telemetry polling, and hardware state validation for this platform.',
      transceiverName: 'Bus Communication Node',
      transceiverPart: 'Isolated CAN Transceiver',
      transceiverDesc: 'Bridges vehicle and bench communication signals with differential noise rejection.',
      powerStageName: 'Protected Power Stage',
      powerStagePart: 'Smart FET + Heatsink',
      powerStageDesc: 'Regulated load driver stage with thermal dissipation and transient protection.',
      connectorName: 'Keyed I/O Breakout Header',
      connectorPart: '24-Pin Harness Socket',
      connectorDesc: 'Standardized connector linking physical wiring looms, sensors, and diagnostic probes.',
    },
  );
}

export function findComponentById(
  profile: PcbBoardProfile,
  id: string | null,
): PcbComponentSpec | null {
  if (!id) return null;
  return profile.components.find((c) => c.id === id) ?? null;
}

export function getNextComponentId(
  profile: PcbBoardProfile,
  currentId: string | null,
  direction: 1 | -1,
): string {
  const list = profile.components;
  if (list.length === 0) return '';
  const idx = currentId ? list.findIndex((c) => c.id === currentId) : -1;
  if (idx === -1) return direction === 1 ? list[0].id : list[list.length - 1].id;
  const nextIdx = (idx + direction + list.length) % list.length;
  return list[nextIdx].id;
}
