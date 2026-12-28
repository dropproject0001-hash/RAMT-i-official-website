export type DrivePresetId =
  | 'idle'
  | 'cruise'
  | 'spirited'
  | 'redline'
  | 'wet_track'
  | 'hot_track'
  | 'endurance_race';

export type SensorChannelId = 'throttle' | 'coolant' | 'boost' | 'o2_trim';

export interface TelemetryPoint {
  timestamp: number;
  rpm: number;
  sensorVal: number; // Normalized 0 - 100 (%)
}

export interface DrivePresetConfig {
  id: DrivePresetId;
  label: string;
  shortLabel: string;
  description: string;
  baseRpm: number;
  rpmSwing: number;
  rpmFrequency: number;
  jitterRpm: number;
  shiftPhase: number;
  /** Optional normalized sensor offset (%) to simulate traction/thermal stress. */
  sensorBias?: number;
  /** Short category tag for quick-switch toolbar labeling. */
  group?: 'drive' | 'track';
}

export interface SensorChannelConfig {
  id: SensorChannelId;
  label: string;
  shortLabel: string;
  unit: string;
  description: string;
  baseOffset: number;
  rpmWeight: number;
  waveAmp: number;
  wavePhase: number;
  nominalMax: number;
}

export interface TelemetryStats {
  currentRpm: number;
  peakRpm: number;
  avgRpm: number;
  currentSensor: number;
  peakSensor: number;
  sampleCount: number;
}

export const MAX_TELEMETRY_POINTS = 50;
export const TELEMETRY_INTERVAL_MS = 250;
export const RPM_MAX = 8000;
export const SENSOR_MAX = 100;
export const RPM_WARN_THRESHOLD = 7000;
export const SENSOR_WARN_THRESHOLD = 85;

export interface TelemetryAlertState {
  rpmExceeded: boolean;
  sensorExceeded: boolean;
  anyExceeded: boolean;
  rpmValue: number;
  sensorValue: number;
  severity: 'normal' | 'warning' | 'critical';
}

export const DRIVE_PRESETS: Record<DrivePresetId, DrivePresetConfig> = {
  idle: {
    id: 'idle',
    label: 'Warm Idle',
    shortLabel: 'Idle',
    description: 'Steady closed-loop idle with light accessory load oscillation.',
    baseRpm: 880,
    rpmSwing: 110,
    rpmFrequency: 0.45,
    jitterRpm: 35,
    shiftPhase: 0,
  },
  cruise: {
    id: 'cruise',
    label: 'City Cruise',
    shortLabel: 'Cruise',
    description: 'Simulated 2nd-to-4th gear urban load with gentle throttle transitions.',
    baseRpm: 2650,
    rpmSwing: 920,
    rpmFrequency: 0.28,
    jitterRpm: 85,
    shiftPhase: 0.7,
  },
  spirited: {
    id: 'spirited',
    label: 'Spirited Pull',
    shortLabel: 'Pull',
    description: 'Dynamic acceleration sweeps with pronounced load and shift drops.',
    baseRpm: 4600,
    rpmSwing: 1850,
    rpmFrequency: 0.36,
    jitterRpm: 140,
    shiftPhase: 1.4,
  },
  redline: {
    id: 'redline',
    label: 'Redline Test',
    shortLabel: 'Redline',
    description: 'High-RPM dyno pull envelope approaching simulated limiter zone.',
    baseRpm: 6300,
    rpmSwing: 1480,
    rpmFrequency: 0.42,
    jitterRpm: 165,
    shiftPhase: 2.1,
    sensorBias: 6,
    group: 'drive',
  },
  wet_track: {
    id: 'wet_track',
    label: 'Wet Track',
    shortLabel: 'Wet',
    description: 'Low-grip surface with modulated mid-range throttle and traction-control dips.',
    baseRpm: 3650,
    rpmSwing: 1120,
    rpmFrequency: 0.31,
    jitterRpm: 195,
    shiftPhase: 1.05,
    sensorBias: -8,
    group: 'track',
  },
  hot_track: {
    id: 'hot_track',
    label: 'Hot Track',
    shortLabel: 'Hot',
    description: 'High ambient heat soak pushing thermal and sensor load near the 85% limit.',
    baseRpm: 5450,
    rpmSwing: 1220,
    rpmFrequency: 0.34,
    jitterRpm: 130,
    shiftPhase: 1.7,
    sensorBias: 28,
    group: 'track',
  },
  endurance_race: {
    id: 'endurance_race',
    label: 'Endurance Race',
    shortLabel: 'Race',
    description: 'Sustained full-load circuit pace with rapid upshifts past 7,000 RPM.',
    baseRpm: 6550,
    rpmSwing: 1320,
    rpmFrequency: 0.48,
    jitterRpm: 185,
    shiftPhase: 2.6,
    sensorBias: 18,
    group: 'track',
  },
};

export const DRIVE_PRESET_LIST: DrivePresetConfig[] = [
  DRIVE_PRESETS.idle,
  DRIVE_PRESETS.cruise,
  DRIVE_PRESETS.spirited,
  DRIVE_PRESETS.redline,
  DRIVE_PRESETS.wet_track,
  DRIVE_PRESETS.hot_track,
  DRIVE_PRESETS.endurance_race,
];

export const TRACK_PRESET_LIST: DrivePresetConfig[] = [
  DRIVE_PRESETS.wet_track,
  DRIVE_PRESETS.hot_track,
  DRIVE_PRESETS.endurance_race,
];

export const SENSOR_CHANNELS: Record<SensorChannelId, SensorChannelConfig> = {
  throttle: {
    id: 'throttle',
    label: 'Throttle Position',
    shortLabel: 'Throttle',
    unit: '% TPS',
    description: 'Normalized electronic throttle plate aperture.',
    baseOffset: 8,
    rpmWeight: 0.88,
    waveAmp: 9,
    wavePhase: 0.25,
    nominalMax: 100,
  },
  coolant: {
    id: 'coolant',
    label: 'Coolant Thermal Load',
    shortLabel: 'Coolant',
    unit: '% Load',
    description: 'Normalized thermal headroom relative to thermostat target.',
    baseOffset: 44,
    rpmWeight: 0.42,
    waveAmp: 4.5,
    wavePhase: 1.15,
    nominalMax: 100,
  },
  boost: {
    id: 'boost',
    label: 'Manifold Pressure (MAP)',
    shortLabel: 'Boost / MAP',
    unit: '% kPa',
    description: 'Normalized intake manifold pressure across vacuum and boost.',
    baseOffset: 16,
    rpmWeight: 0.82,
    waveAmp: 11,
    wavePhase: -0.35,
    nominalMax: 100,
  },
  o2_trim: {
    id: 'o2_trim',
    label: 'O2 Closed-Loop Trim',
    shortLabel: 'O2 Trim',
    unit: '% Rich/Lean',
    description: 'Simulated upstream oxygen sensor switching waveform (50% = stoich).',
    baseOffset: 38,
    rpmWeight: 0.22,
    waveAmp: 22,
    wavePhase: 2.3,
    nominalMax: 100,
  },
};

export const SENSOR_CHANNEL_LIST: SensorChannelConfig[] = [
  SENSOR_CHANNELS.throttle,
  SENSOR_CHANNELS.boost,
  SENSOR_CHANNELS.coolant,
  SENSOR_CHANNELS.o2_trim,
];

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function appendTelemetryPoint(
  buffer: TelemetryPoint[],
  point: TelemetryPoint,
  maxPoints = MAX_TELEMETRY_POINTS,
): TelemetryPoint[] {
  const safeMax = Math.max(2, Math.floor(maxPoints));
  const next = [...buffer, point];
  if (next.length > safeMax) {
    return next.slice(next.length - safeMax);
  }
  return next;
}

/**
 * Generates a realistic, correlated simulated sample for engine RPM (0-8000)
 * and a normalized secondary sensor channel (0-100%).
 */
export function generateTelemetrySample(
  timestamp: number,
  tick: number,
  presetId: DrivePresetId,
  sensorId: SensorChannelId,
  randomFn: () => number = Math.random,
): TelemetryPoint {
  const preset = DRIVE_PRESETS[presetId] ?? DRIVE_PRESETS.cruise;
  const sensor = SENSOR_CHANNELS[sensorId] ?? SENSOR_CHANNELS.throttle;

  const t = tick * 0.25;
  const primaryWave = Math.sin(t * preset.rpmFrequency * Math.PI * 2 + preset.shiftPhase);
  const secondaryHarmonic = Math.sin(t * preset.rpmFrequency * Math.PI * 4.2 + preset.shiftPhase * 0.5) * 0.28;
  const noise = (randomFn() - 0.5) * 2 * preset.jitterRpm;

  const rawRpm = preset.baseRpm + (primaryWave + secondaryHarmonic) * preset.rpmSwing + noise;
  const rpm = Math.round(clamp(rawRpm, 550, RPM_MAX));

  const rpmRatio = rpm / RPM_MAX;
  const sensorWave =
    sensorId === 'o2_trim'
      ? Math.sin(t * 1.9 + sensor.wavePhase) * sensor.waveAmp
      : Math.sin(t * preset.rpmFrequency * Math.PI * 2 + sensor.wavePhase) * sensor.waveAmp;
  const sensorNoise = (randomFn() - 0.5) * (sensorId === 'coolant' ? 1.8 : 4.2);

  const rawSensor =
    sensor.baseOffset +
    (preset.sensorBias ?? 0) +
    rpmRatio * 72 * sensor.rpmWeight +
    sensorWave +
    sensorNoise;
  const sensorVal = Number(clamp(rawSensor, 2, SENSOR_MAX).toFixed(1));

  return { timestamp, rpm, sensorVal };
}

export function seedInitialTelemetryBuffer(
  nowMs: number,
  presetId: DrivePresetId,
  sensorId: SensorChannelId,
  count = 24,
  intervalMs = TELEMETRY_INTERVAL_MS,
  randomFn: () => number = Math.random,
): TelemetryPoint[] {
  const safeCount = Math.max(2, Math.min(MAX_TELEMETRY_POINTS, Math.floor(count)));
  const points: TelemetryPoint[] = [];
  for (let i = 0; i < safeCount; i++) {
    const ts = nowMs - (safeCount - 1 - i) * intervalMs;
    points.push(generateTelemetrySample(ts, i, presetId, sensorId, randomFn));
  }
  return points;
}

export function computeTelemetryStats(buffer: TelemetryPoint[]): TelemetryStats {
  if (buffer.length === 0) {
    return {
      currentRpm: 0,
      peakRpm: 0,
      avgRpm: 0,
      currentSensor: 0,
      peakSensor: 0,
      sampleCount: 0,
    };
  }
  let peakRpm = 0;
  let sumRpm = 0;
  let peakSensor = 0;
  for (const pt of buffer) {
    if (pt.rpm > peakRpm) peakRpm = pt.rpm;
    if (pt.sensorVal > peakSensor) peakSensor = pt.sensorVal;
    sumRpm += pt.rpm;
  }
  const last = buffer[buffer.length - 1];
  return {
    currentRpm: Math.round(last.rpm),
    peakRpm: Math.round(peakRpm),
    avgRpm: Math.round(sumRpm / buffer.length),
    currentSensor: Number(last.sensorVal.toFixed(1)),
    peakSensor: Number(peakSensor.toFixed(1)),
    sampleCount: buffer.length,
  };
}

export function evaluateTelemetryAlerts(
  point: TelemetryPoint | null | undefined,
  rpmThreshold = RPM_WARN_THRESHOLD,
  sensorThreshold = SENSOR_WARN_THRESHOLD,
): TelemetryAlertState {
  if (!point) {
    return {
      rpmExceeded: false,
      sensorExceeded: false,
      anyExceeded: false,
      rpmValue: 0,
      sensorValue: 0,
      severity: 'normal',
    };
  }
  const rpmValue = Math.round(clamp(point.rpm, 0, RPM_MAX));
  const sensorValue = Number(clamp(point.sensorVal, 0, SENSOR_MAX).toFixed(1));
  const rpmExceeded = rpmValue > rpmThreshold;
  const sensorExceeded = sensorValue > sensorThreshold;
  const anyExceeded = rpmExceeded || sensorExceeded;
  const severity: TelemetryAlertState['severity'] =
    rpmExceeded && sensorExceeded ? 'critical' : anyExceeded ? 'warning' : 'normal';
  return {
    rpmExceeded,
    sensorExceeded,
    anyExceeded,
    rpmValue,
    sensorValue,
    severity,
  };
}

export function formatRpm(value: number): string {
  return Math.round(clamp(value, 0, RPM_MAX)).toLocaleString('en-US');
}

export function formatSensorPct(value: number): string {
  return clamp(value, 0, SENSOR_MAX).toFixed(1);
}
