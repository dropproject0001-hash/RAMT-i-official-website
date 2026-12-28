import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_TELEMETRY_POINTS,
  RPM_MAX,
  RPM_WARN_THRESHOLD,
  SENSOR_MAX,
  SENSOR_WARN_THRESHOLD,
  appendTelemetryPoint,
  computeTelemetryStats,
  evaluateTelemetryAlerts,
  formatRpm,
  formatSensorPct,
  generateTelemetrySample,
  seedInitialTelemetryBuffer,
} from './telemetrySim';

test('appendTelemetryPoint keeps rolling buffer capped at max points', () => {
  let buf = seedInitialTelemetryBuffer(10_000, 'cruise', 'throttle', 10, 250, () => 0.5);
  assert.equal(buf.length, 10);

  for (let i = 0; i < 60; i++) {
    buf = appendTelemetryPoint(buf, {
      timestamp: 10_000 + (i + 1) * 250,
      rpm: 2000 + i * 10,
      sensorVal: 40 + (i % 10),
    });
  }

  assert.equal(buf.length, MAX_TELEMETRY_POINTS);
  assert.equal(buf[0].rpm, 2100);
  assert.equal(buf[buf.length - 1].rpm, 2590);
});

test('generateTelemetrySample stays within RPM and sensor bounds across all presets', () => {
  const presets = [
    'idle',
    'cruise',
    'spirited',
    'redline',
    'wet_track',
    'hot_track',
    'endurance_race',
  ] as const;
  const sensors = ['throttle', 'coolant', 'boost', 'o2_trim'] as const;

  for (const preset of presets) {
    for (const sensor of sensors) {
      for (let tick = 0; tick < 25; tick++) {
        const pt = generateTelemetrySample(1_000 + tick * 250, tick, preset, sensor, () => 0.99);
        assert.ok(pt.rpm >= 0 && pt.rpm <= RPM_MAX, `RPM out of range for ${preset}/${sensor}: ${pt.rpm}`);
        assert.ok(
          pt.sensorVal >= 0 && pt.sensorVal <= SENSOR_MAX,
          `Sensor out of range for ${preset}/${sensor}: ${pt.sensorVal}`,
        );
      }
    }
  }
});

test('redline preset averages significantly higher RPM than idle preset', () => {
  const idleBuf = seedInitialTelemetryBuffer(5_000, 'idle', 'throttle', 40, 250, () => 0.5);
  const redlineBuf = seedInitialTelemetryBuffer(5_000, 'redline', 'throttle', 40, 250, () => 0.5);
  const idleStats = computeTelemetryStats(idleBuf);
  const redlineStats = computeTelemetryStats(redlineBuf);

  assert.ok(redlineStats.avgRpm > idleStats.avgRpm + 3500);
  assert.equal(idleStats.sampleCount, 40);
});

test('track condition presets distinguish wet, hot thermal stress, and endurance race pace', () => {
  const wetBuf = seedInitialTelemetryBuffer(8_000, 'wet_track', 'coolant', 40, 250, () => 0.5);
  const hotBuf = seedInitialTelemetryBuffer(8_000, 'hot_track', 'coolant', 40, 250, () => 0.5);
  const raceBuf = seedInitialTelemetryBuffer(8_000, 'endurance_race', 'throttle', 40, 250, () => 0.5);

  const wetStats = computeTelemetryStats(wetBuf);
  const hotStats = computeTelemetryStats(hotBuf);
  const raceStats = computeTelemetryStats(raceBuf);

  assert.ok(hotStats.peakSensor > 85, `Expected hot_track coolant peak > 85%, got ${hotStats.peakSensor}`);
  assert.ok(hotStats.peakSensor > wetStats.peakSensor + 20);
  assert.ok(raceStats.peakRpm > RPM_WARN_THRESHOLD, `Expected endurance_race peak > 7000 RPM, got ${raceStats.peakRpm}`);
});

test('computeTelemetryStats handles empty buffer safely', () => {
  const stats = computeTelemetryStats([]);
  assert.deepEqual(stats, {
    currentRpm: 0,
    peakRpm: 0,
    avgRpm: 0,
    currentSensor: 0,
    peakSensor: 0,
    sampleCount: 0,
  });
});

test('formatting helpers clamp values cleanly', () => {
  assert.equal(formatRpm(4210.7), '4,211');
  assert.equal(formatRpm(99999), '8,000');
  assert.equal(formatSensorPct(64.28), '64.3');
  assert.equal(formatSensorPct(-5), '0.0');
});

test('evaluateTelemetryAlerts flags RPM > 7000 and sensor > 85 strictly', () => {
  assert.equal(RPM_WARN_THRESHOLD, 7000);
  assert.equal(SENSOR_WARN_THRESHOLD, 85);

  const nullAlert = evaluateTelemetryAlerts(null);
  assert.equal(nullAlert.anyExceeded, false);
  assert.equal(nullAlert.severity, 'normal');

  const exactBoundary = evaluateTelemetryAlerts({ timestamp: 1, rpm: 7000, sensorVal: 85 });
  assert.equal(exactBoundary.rpmExceeded, false);
  assert.equal(exactBoundary.sensorExceeded, false);
  assert.equal(exactBoundary.anyExceeded, false);
  assert.equal(exactBoundary.severity, 'normal');

  const rpmOnly = evaluateTelemetryAlerts({ timestamp: 2, rpm: 7001, sensorVal: 60 });
  assert.equal(rpmOnly.rpmExceeded, true);
  assert.equal(rpmOnly.sensorExceeded, false);
  assert.equal(rpmOnly.anyExceeded, true);
  assert.equal(rpmOnly.severity, 'warning');

  const sensorOnly = evaluateTelemetryAlerts({ timestamp: 3, rpm: 4200, sensorVal: 85.1 });
  assert.equal(sensorOnly.rpmExceeded, false);
  assert.equal(sensorOnly.sensorExceeded, true);
  assert.equal(sensorOnly.anyExceeded, true);
  assert.equal(sensorOnly.severity, 'warning');

  const both = evaluateTelemetryAlerts({ timestamp: 4, rpm: 7650, sensorVal: 94.2 });
  assert.equal(both.rpmExceeded, true);
  assert.equal(both.sensorExceeded, true);
  assert.equal(both.severity, 'critical');
  assert.equal(both.rpmValue, 7650);
  assert.equal(both.sensorValue, 94.2);
});
