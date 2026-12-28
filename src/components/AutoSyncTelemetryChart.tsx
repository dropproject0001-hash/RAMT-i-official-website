import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import * as d3 from 'd3';
import {
  AlertTriangle,
  ArrowRight,
  CloudRain,
  Flag,
  Flame,
  Gauge,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { useSound } from '../contexts/SoundContext';
import { useTheme } from '../contexts/ThemeContext';
import {
  DRIVE_PRESETS,
  DRIVE_PRESET_LIST,
  MAX_TELEMETRY_POINTS,
  RPM_MAX,
  RPM_WARN_THRESHOLD,
  SENSOR_CHANNELS,
  SENSOR_CHANNEL_LIST,
  SENSOR_MAX,
  SENSOR_WARN_THRESHOLD,
  TELEMETRY_INTERVAL_MS,
  appendTelemetryPoint,
  computeTelemetryStats,
  evaluateTelemetryAlerts,
  formatRpm,
  formatSensorPct,
  generateTelemetrySample,
  seedInitialTelemetryBuffer,
  type DrivePresetId,
  type SensorChannelId,
  type TelemetryPoint,
} from '../lib/telemetrySim';

interface AutoSyncTelemetryChartProps {
  variant?: 'compact' | 'full';
  isPreviewMode?: boolean;
}

export const AutoSyncTelemetryChart: React.FC<AutoSyncTelemetryChartProps> = ({
  variant = 'full',
  isPreviewMode = false,
}) => {
  const { playSound } = useSound();
  const { isLight } = useTheme();
  const isCompact = variant === 'compact';

  const palette = useMemo(
    () =>
      isLight
        ? {
            rpm: '#047857', // Deep emerald-teal for crisp daylight contrast
            sensor: '#BE123C', // Deep crimson
            rpmWarn: '#C2410C', // High-contrast burnt orange
            sensorWarn: '#B91C1C', // High-contrast red
            grid: '#CBD5E1',
            axisLine: '#94A3B8',
            axisText: '#334155',
            dotStroke: '#FFFFFF',
            hoverLine: '#475569',
            gradOpacity: 0.14,
          }
        : {
            rpm: '#00ffcc',
            sensor: '#ff3366',
            rpmWarn: '#fb923c',
            sensorWarn: '#fb7185',
            grid: '#1E293B',
            axisLine: '#252D3C',
            axisText: '#7F90A8',
            dotStroke: '#07090D',
            hoverLine: '#94A3B8',
            gradOpacity: 0.16,
          },
    [isLight],
  );

  const [preset, setPreset] = useState<DrivePresetId>('cruise');
  const [sensor, setSensor] = useState<SensorChannelId>('throttle');
  const [isStreaming, setIsStreaming] = useState(true);
  const [containerWidth, setContainerWidth] = useState(isCompact ? 760 : 960);
  const [hoverPoint, setHoverPoint] = useState<TelemetryPoint | null>(null);
  const [data, setData] = useState<TelemetryPoint[]>(() =>
    seedInitialTelemetryBuffer(Date.now(), 'cruise', 'throttle', isCompact ? 28 : 34),
  );

  const stageRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const tickRef = useRef<number>(isCompact ? 28 : 34);
  const latestDataRef = useRef<TelemetryPoint[]>(data);
  const hoverLineRef = useRef<SVGLineElement | null>(null);
  const hoverRpmDotRef = useRef<SVGCircleElement | null>(null);
  const hoverSensorDotRef = useRef<SVGCircleElement | null>(null);

  latestDataRef.current = data;

  const activePreset = DRIVE_PRESETS[preset];
  const activeSensor = SENSOR_CHANNELS[sensor];
  const stats = useMemo(() => computeTelemetryStats(data), [data]);
  const latestPoint = data[data.length - 1] ?? null;
  const alertState = useMemo(() => evaluateTelemetryAlerts(latestPoint), [latestPoint]);

  // Trigger optional throttled warning tone while streaming and threshold is breached.
  // SoundContext stays strictly OFF until the visitor enables audio.
  useEffect(() => {
    if (!isStreaming || !alertState.anyExceeded) return;
    playSound('threshold-alert');
  }, [isStreaming, alertState.anyExceeded, alertState.rpmValue, alertState.sensorValue, playSound]);

  // Responsive container width tracking via ResizeObserver
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateWidth = () => {
      const next = Math.max(280, Math.floor(el.getBoundingClientRect().width));
      setContainerWidth(next);
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Honor prefers-reduced-motion on initial load without blocking manual resume
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setIsStreaming(false);
    }
  }, []);

  // 250ms simulated telemetry stream loop with clean unmount cleanup
  useEffect(() => {
    if (!isStreaming) return;
    const id = window.setInterval(() => {
      tickRef.current += 1;
      const sample = generateTelemetrySample(Date.now(), tickRef.current, preset, sensor);
      setData((prev) => appendTelemetryPoint(prev, sample, MAX_TELEMETRY_POINTS));
    }, TELEMETRY_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [isStreaming, preset, sensor]);

  // Render D3 scales, axes, gridlines, threshold lines, and monotone curves
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const totalWidth = Math.max(280, containerWidth);
    const isNarrow = totalWidth < 520;
    const margin = {
      top: 18,
      right: isNarrow ? 44 : 58,
      bottom: 30,
      left: isNarrow ? 48 : 60,
    };
    const chartHeight = isCompact ? (isNarrow ? 220 : 250) : isNarrow ? 260 : 340;
    const innerWidth = Math.max(120, totalWidth - margin.left - margin.right);
    const innerHeight = chartHeight - margin.top - margin.bottom;

    const svg = d3.select(svgEl);
    svg
      .attr('width', totalWidth)
      .attr('height', chartHeight)
      .attr('viewBox', `0 0 ${totalWidth} ${chartHeight}`);

    // Initialize structural groups once
    let defs = svg.select<SVGDefsElement>('defs');
    if (defs.empty()) {
      defs = svg.append('defs');
      const grad = defs
        .append('linearGradient')
        .attr('id', `autosync-rpm-grad-${variant}`)
        .attr('x1', '0%')
        .attr('y1', '0%')
        .attr('x2', '0%')
        .attr('y2', '100%');
      grad.append('stop').attr('class', 'grad-top').attr('offset', '0%');
      grad.append('stop').attr('class', 'grad-bottom').attr('offset', '100%');
    }

    // Update gradient stops whenever theme palette changes
    defs
      .select(`#autosync-rpm-grad-${variant} stop.grad-top`)
      .attr('stop-color', palette.rpm)
      .attr('stop-opacity', palette.gradOpacity);
    defs
      .select(`#autosync-rpm-grad-${variant} stop.grad-bottom`)
      .attr('stop-color', palette.rpm)
      .attr('stop-opacity', 0);

    let rootG = svg.select<SVGGElement>('g.chart-root');
    if (rootG.empty()) {
      rootG = svg.append('g').attr('class', 'chart-root');
      rootG.append('g').attr('class', 'grid-lines');
      rootG.append('g').attr('class', 'threshold-guides');
      rootG.append('g').attr('class', 'x-axis');
      rootG.append('g').attr('class', 'y-axis-rpm');
      rootG.append('g').attr('class', 'y-axis-sensors');
      rootG.append('path').attr('class', 'area-rpm');
      rootG.append('path').attr('class', 'line-rpm');
      rootG.append('path').attr('class', 'line-sensor');
      rootG.append('line').attr('class', 'hover-line');
      rootG.append('circle').attr('class', 'hover-dot-rpm');
      rootG.append('circle').attr('class', 'hover-dot-sensor');
      rootG.append('rect').attr('class', 'pointer-overlay');
    }

    rootG.attr('transform', `translate(${margin.left},${margin.top})`);

    const now = Date.now();
    const xExtent =
      data.length >= 2
        ? (d3.extent(data, (d) => new Date(d.timestamp)) as [Date, Date])
        : ([new Date(now - 5000), new Date(now)] as [Date, Date]);

    const xScale = d3.scaleTime().domain(xExtent).range([0, innerWidth]);
    const yRpmScale = d3.scaleLinear().domain([0, RPM_MAX]).range([innerHeight, 0]);
    const ySensorScale = d3.scaleLinear().domain([0, SENSOR_MAX]).range([innerHeight, 0]);

    // Gridlines
    const gridTicks = yRpmScale.ticks(4);
    const gridSel = rootG
      .select<SVGGElement>('g.grid-lines')
      .selectAll<SVGLineElement, number>('line')
      .data(gridTicks, (d) => String(d));
    gridSel
      .join('line')
      .attr('x1', 0)
      .attr('x2', innerWidth)
      .attr('y1', (d) => yRpmScale(d))
      .attr('y2', (d) => yRpmScale(d))
      .attr('stroke', palette.grid)
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', '3 4');

    // Threshold warning guide lines (7,000 RPM & 85% sensor)
    const thresholdSpecs = [
      {
        id: 'rpm-warn',
        y: yRpmScale(RPM_WARN_THRESHOLD),
        color: palette.rpmWarn,
        active: alertState.rpmExceeded,
        label: isNarrow ? '7k RPM' : '7,000 RPM WARN',
        anchor: 'start' as const,
        lx: 6,
        ly: yRpmScale(RPM_WARN_THRESHOLD) - 5,
      },
      {
        id: 'sensor-warn',
        y: ySensorScale(SENSOR_WARN_THRESHOLD),
        color: palette.sensorWarn,
        active: alertState.sensorExceeded,
        label: isNarrow ? '85% MAX' : '85% LIMIT',
        anchor: 'end' as const,
        lx: innerWidth - 6,
        ly: ySensorScale(SENSOR_WARN_THRESHOLD) + 12,
      },
    ];

    const guideG = rootG.select<SVGGElement>('g.threshold-guides');
    guideG
      .selectAll<SVGLineElement, (typeof thresholdSpecs)[number]>('line.threshold-line')
      .data(thresholdSpecs, (d) => d.id)
      .join('line')
      .attr('class', (d) => `threshold-line threshold-line-${d.id}`)
      .attr('x1', 0)
      .attr('x2', innerWidth)
      .attr('y1', (d) => d.y)
      .attr('y2', (d) => d.y)
      .attr('stroke', (d) => d.color)
      .attr('stroke-width', (d) => (d.active ? 2 : 1.35))
      .attr('stroke-dasharray', '6 4')
      .attr('stroke-opacity', (d) => (d.active ? 1 : 0.78));

    guideG
      .selectAll<SVGTextElement, (typeof thresholdSpecs)[number]>('text.threshold-label')
      .data(thresholdSpecs, (d) => d.id)
      .join('text')
      .attr('class', (d) => `threshold-label threshold-label-${d.id}`)
      .attr('x', (d) => d.lx)
      .attr('y', (d) => d.ly)
      .attr('text-anchor', (d) => d.anchor)
      .attr('fill', (d) => d.color)
      .attr('font-family', 'JetBrains Mono, ui-monospace, monospace')
      .attr('font-size', '9.5px')
      .attr('font-weight', (d) => (d.active ? '700' : '600'))
      .text((d) => d.label);

    // Axes
    const xAxis = d3
      .axisBottom<Date>(xScale)
      .ticks(isNarrow ? 3 : 5)
      .tickFormat((d) => d3.timeFormat('%M:%S')(d));
    const yAxisRpm = d3
      .axisLeft<number>(yRpmScale)
      .ticks(4)
      .tickFormat((d) => (d === 0 ? '0' : `${(d / 1000).toFixed(0)}k`));
    const yAxisSensors = d3
      .axisRight<number>(ySensorScale)
      .ticks(4)
      .tickFormat((d) => `${d}%`);

    const xAxisG = rootG
      .select<SVGGElement>('g.x-axis')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(xAxis);
    xAxisG.selectAll('path, line').attr('stroke', palette.axisLine);
    xAxisG
      .selectAll('text')
      .attr('fill', palette.axisText)
      .attr('font-family', 'JetBrains Mono, ui-monospace, monospace')
      .attr('font-size', '10px');

    const yRpmG = rootG.select<SVGGElement>('g.y-axis-rpm').call(yAxisRpm);
    yRpmG.selectAll('path, line').attr('stroke', palette.axisLine);
    yRpmG
      .selectAll('text')
      .attr('fill', palette.rpm)
      .attr('font-family', 'JetBrains Mono, ui-monospace, monospace')
      .attr('font-size', '10px');

    const ySensorG = rootG
      .select<SVGGElement>('g.y-axis-sensors')
      .attr('transform', `translate(${innerWidth},0)`)
      .call(yAxisSensors);
    ySensorG.selectAll('path, line').attr('stroke', palette.axisLine);
    ySensorG
      .selectAll('text')
      .attr('fill', palette.sensor)
      .attr('font-family', 'JetBrains Mono, ui-monospace, monospace')
      .attr('font-size', '10px');

    // Area + Curves
    const rpmArea = d3
      .area<TelemetryPoint>()
      .x((d) => xScale(new Date(d.timestamp)))
      .y0(innerHeight)
      .y1((d) => yRpmScale(d.rpm))
      .curve(d3.curveMonotoneX);

    const rpmLine = d3
      .line<TelemetryPoint>()
      .x((d) => xScale(new Date(d.timestamp)))
      .y((d) => yRpmScale(d.rpm))
      .curve(d3.curveMonotoneX);

    const sensorLine = d3
      .line<TelemetryPoint>()
      .x((d) => xScale(new Date(d.timestamp)))
      .y((d) => ySensorScale(d.sensorVal))
      .curve(d3.curveMonotoneX);

    rootG
      .select<SVGPathElement>('path.area-rpm')
      .datum(data)
      .attr('fill', `url(#autosync-rpm-grad-${variant})`)
      .attr('d', rpmArea);

    rootG
      .select<SVGPathElement>('path.line-rpm')
      .datum(data)
      .attr('fill', 'none')
      .attr('stroke', alertState.rpmExceeded ? palette.rpmWarn : palette.rpm)
      .attr('stroke-width', alertState.rpmExceeded ? 2.5 : 2)
      .attr('stroke-linejoin', 'round')
      .attr('stroke-linecap', 'round')
      .attr('d', rpmLine);

    rootG
      .select<SVGPathElement>('path.line-sensor')
      .datum(data)
      .attr('fill', 'none')
      .attr('stroke', alertState.sensorExceeded ? palette.sensorWarn : palette.sensor)
      .attr('stroke-width', alertState.sensorExceeded ? 2.4 : 2)
      .attr('stroke-dasharray', '5 3')
      .attr('stroke-linejoin', 'round')
      .attr('d', sensorLine);

    // Store hover primitives in refs
    const hoverLine = rootG
      .select<SVGLineElement>('line.hover-line')
      .attr('y1', 0)
      .attr('y2', innerHeight)
      .attr('stroke', palette.hoverLine)
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', '3 3')
      .attr('opacity', 0);
    hoverLineRef.current = hoverLine.node();

    const dotRpm = rootG
      .select<SVGCircleElement>('circle.hover-dot-rpm')
      .attr('r', 4)
      .attr('fill', palette.rpm)
      .attr('stroke', palette.dotStroke)
      .attr('stroke-width', 1.5)
      .attr('opacity', 0);
    hoverRpmDotRef.current = dotRpm.node();

    const dotSensor = rootG
      .select<SVGCircleElement>('circle.hover-dot-sensor')
      .attr('r', 4)
      .attr('fill', palette.sensor)
      .attr('stroke', palette.dotStroke)
      .attr('stroke-width', 1.5)
      .attr('opacity', 0);
    hoverSensorDotRef.current = dotSensor.node();

    const bisect = d3.bisector<TelemetryPoint, number>((d) => d.timestamp).left;

    rootG
      .select<SVGRectElement>('rect.pointer-overlay')
      .attr('width', innerWidth)
      .attr('height', innerHeight)
      .attr('fill', 'transparent')
      .style('cursor', 'crosshair')
      .on('pointermove', (event: PointerEvent) => {
        const pts = latestDataRef.current;
        if (pts.length === 0) return;
        const [mx] = d3.pointer(event);
        const hoveredTime = xScale.invert(mx).getTime();
        const idx = bisect(pts, hoveredTime, 1);
        const d0 = pts[idx - 1];
        const d1 = pts[idx];
        const closest =
          !d1 ? d0 : !d0 ? d1 : hoveredTime - d0.timestamp > d1.timestamp - hoveredTime ? d1 : d0;
        if (!closest) return;

        const cx = xScale(new Date(closest.timestamp));
        hoverLine.attr('x1', cx).attr('x2', cx).attr('opacity', 0.8);
        dotRpm.attr('cx', cx).attr('cy', yRpmScale(closest.rpm)).attr('opacity', 1);
        dotSensor.attr('cx', cx).attr('cy', ySensorScale(closest.sensorVal)).attr('opacity', 1);
        setHoverPoint(closest);
      })
      .on('pointerleave', () => {
        hoverLine.attr('opacity', 0);
        dotRpm.attr('opacity', 0);
        dotSensor.attr('opacity', 0);
        setHoverPoint(null);
      });
  }, [data, containerWidth, isCompact, variant, palette, alertState.rpmExceeded, alertState.sensorExceeded]);

  const handlePresetChange = (nextPreset: DrivePresetId) => {
    playSound('diagnostic-click');
    setPreset(nextPreset);
  };

  const handleSensorChange = (nextSensor: SensorChannelId) => {
    playSound('diagnostic-click');
    setSensor(nextSensor);
  };

  const handleToggleStream = () => {
    playSound('diagnostic-click');
    setIsStreaming((prev) => !prev);
  };

  const handleResetBuffer = () => {
    playSound('diagnostic-click');
    tickRef.current = 4;
    setData(seedInitialTelemetryBuffer(Date.now(), preset, sensor, 4));
    setHoverPoint(null);
  };

  const displayPoint = hoverPoint ?? latestPoint;
  const displayAlerts = evaluateTelemetryAlerts(displayPoint);

  return (
    <section
      aria-label="RAMTi AutoSync live simulated telemetry console"
      data-testid={isCompact ? 'autosync-telemetry-compact' : 'autosync-telemetry-full'}
      data-alert-active={alertState.anyExceeded ? 'true' : 'false'}
      className={`rounded-xl border overflow-hidden transition-colors ${
        alertState.anyExceeded
          ? isLight
            ? 'border-red-600 ramti-threshold-flash bg-white'
            : 'border-rose-500/80 ramti-threshold-flash bg-[#0B0F17]'
          : isLight
            ? 'border-[#C5D2E3] bg-white shadow-sm'
            : 'border-[#252D3C] bg-[#0B0F17]'
      }`}
    >
      {/* Top Telemetry Ribbon */}
      <div
        className={`flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b px-4 sm:px-6 py-3.5 ${
          isLight ? 'border-[#CBD5E1] bg-[#EEF3F9]' : 'border-[#1E2738] bg-[#0E131D]'
        }`}
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 min-w-0">
          <h3
            className={`font-display text-sm sm:text-base font-semibold tracking-tight whitespace-nowrap ${
              isLight ? 'text-[#0F172A]' : 'text-[#F1F5FA]'
            }`}
          >
            AutoSync Live Telemetry
          </h3>
          <span className={isLight ? 'text-[#94A3B8]' : 'text-[#4A5A73]'} aria-hidden="true">·</span>
          <span
            className={`text-xs font-medium whitespace-nowrap ${
              isLight ? 'text-[#334155]' : 'text-[#94A8C4]'
            }`}
          >
            Simulated Demo Stream
          </span>
          <span className={isLight ? 'text-[#94A3B8]' : 'text-[#4A5A73]'} aria-hidden="true">·</span>
          <span
            className={`inline-flex items-center gap-1.5 font-mono-nums text-xs font-semibold whitespace-nowrap ${
              isStreaming
                ? isLight
                  ? 'text-[#047857]'
                  : 'text-[#00ffcc]'
                : isLight
                  ? 'text-[#B45309]'
                  : 'text-amber-400'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isStreaming
                  ? isLight
                    ? 'bg-[#047857]'
                    : 'bg-[#00ffcc]'
                  : isLight
                    ? 'bg-[#B45309]'
                    : 'bg-amber-400'
              }`}
              aria-hidden="true"
            />
            {isStreaming ? 'Streaming' : 'Paused'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleToggleStream}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              isLight
                ? 'border-[#B6C5D8] bg-white text-[#0F172A] hover:border-[#0B5ED7]'
                : 'border-[#252D3C] bg-[#131926] text-[#E8ECF2] hover:border-[#00ffcc]/60'
            }`}
            aria-label={isStreaming ? 'Pause telemetry stream' : 'Resume telemetry stream'}
          >
            {isStreaming ? (
              <Pause className={`h-3.5 w-3.5 ${isLight ? 'text-[#047857]' : 'text-[#00ffcc]'}`} />
            ) : (
              <Play className={`h-3.5 w-3.5 ${isLight ? 'text-[#047857]' : 'text-[#00ffcc]'}`} />
            )}
            {isStreaming ? 'Pause' : 'Resume'}
          </button>
          <button
            type="button"
            onClick={handleResetBuffer}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              isLight
                ? 'border-[#B6C5D8] bg-white text-[#334155] hover:text-[#0F172A] hover:border-[#64748B]'
                : 'border-[#252D3C] bg-[#131926] text-[#93A0B4] hover:text-white hover:border-[#3A475E]'
            }`}
            aria-label="Reset telemetry buffer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
          {isCompact && !isPreviewMode && (
            <Link
              to="/projects/autosync"
              onClick={() => playSound('diagnostic-click')}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                isLight
                  ? 'border-[#0B5ED7]/45 bg-[#0B5ED7]/10 text-[#0B5ED7] hover:bg-[#0B5ED7] hover:text-white'
                  : 'border-[#2E8BFF]/45 bg-[#2E8BFF]/12 text-[#7BC0FF] hover:text-white hover:bg-[#2E8BFF]/22'
              }`}
            >
              Full Console
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>

      {/* Live Threshold Flash Alert Banner */}
      {alertState.anyExceeded && (
        <div
          role="alert"
          data-testid="telemetry-threshold-alert"
          className={`flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-2.5 text-xs font-semibold border-b ramti-threshold-banner ${
            alertState.severity === 'critical'
              ? isLight
                ? 'bg-red-100 border-red-400 text-red-900'
                : 'bg-rose-500/20 border-rose-500/50 text-rose-100'
              : isLight
                ? 'bg-amber-100 border-amber-400 text-amber-950'
                : 'bg-orange-500/18 border-orange-400/45 text-orange-100'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {alertState.rpmExceeded && alertState.sensorExceeded
                ? `CRITICAL LIMIT EXCEEDED: RPM ${formatRpm(alertState.rpmValue)} (> 7,000) & ${activeSensor.shortLabel} ${formatSensorPct(alertState.sensorValue)}% (> 85%)`
                : alertState.rpmExceeded
                  ? `RPM THRESHOLD EXCEEDED: ${formatRpm(alertState.rpmValue)} RPM (Limit 7,000 RPM)`
                  : `SENSOR LIMIT EXCEEDED: ${activeSensor.shortLabel} ${formatSensorPct(alertState.sensorValue)}% (Limit 85%)`}
            </span>
          </span>
          <span className="font-mono-nums text-[11px] uppercase tracking-wide">
            {alertState.severity === 'critical' ? 'Dual Alert' : 'Warning'}
          </span>
        </div>
      )}

      {/* Controls Strip: Drive Mode Presets + Secondary Sensor Selector */}
      <div
        className={`flex flex-col md:flex-row md:items-center justify-between gap-3 border-b px-4 sm:px-6 py-3 ${
          isLight ? 'border-[#CBD5E1] bg-[#F8FAFC]' : 'border-[#1E2738]/80 bg-[#0A0E15]'
        }`}
      >
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          <span
            className={`text-[11px] font-semibold whitespace-nowrap shrink-0 mr-1 ${
              isLight ? 'text-[#334155]' : 'text-[#7F90A8]'
            }`}
          >
            Drive Mode
          </span>
          <div
            className={`inline-flex items-center gap-1 rounded-lg p-1 border ${
              isLight ? 'bg-[#E2E8F0] border-[#CBD5E1]' : 'bg-[#111722] border-[#1E2738]'
            }`}
          >
            {DRIVE_PRESET_LIST.filter((item) => item.group !== 'track').map((item) => {
              const active = item.id === preset;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handlePresetChange(item.id)}
                  aria-pressed={active}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? isLight
                        ? 'bg-[#047857] text-white shadow-sm'
                        : 'bg-[#00ffcc]/15 text-[#00ffcc]'
                      : isLight
                        ? 'text-[#334155] hover:text-[#0F172A]'
                        : 'text-[#93A0B4] hover:text-white'
                  }`}
                >
                  {isCompact ? item.shortLabel : item.label}
                </button>
              );
            })}
          </div>
        </div>

        <label
          className={`flex items-center gap-2 text-xs font-medium shrink-0 ${
            isLight ? 'text-[#334155]' : 'text-[#7F90A8]'
          }`}
        >
          <span className="whitespace-nowrap">Sensor Channel</span>
          <select
            value={sensor}
            onChange={(e) => handleSensorChange(e.target.value as SensorChannelId)}
            aria-label="Secondary sensor channel"
            className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold focus:outline-none ${
              isLight
                ? 'border-[#B6C5D8] bg-white text-[#0F172A] focus:border-[#0B5ED7]'
                : 'border-[#252D3C] bg-[#111722] text-[#E8ECF2] focus:border-[#ff3366]/70'
            }`}
          >
            {SENSOR_CHANNEL_LIST.map((ch) => (
              <option key={ch.id} value={ch.id}>
                {ch.label} ({ch.unit})
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Responsive D3 Chart Stage */}
      <div className={`px-3 sm:px-5 pt-3 pb-2 ${isLight ? 'bg-white' : 'bg-[#070A10]'}`}>
        <div ref={stageRef} className="w-full overflow-hidden">
          <svg
            ref={svgRef}
            className="block w-full select-none"
            role="img"
            aria-label={`Dual-axis D3 telemetry chart showing simulated engine RPM (0 to 8000, warn above 7000) and ${activeSensor.label} (0 to 100 percent, limit 85 percent)`}
          />
        </div>
        <div
          className={`mt-1 flex flex-wrap items-center justify-between gap-2 px-2 pb-1 text-[11px] font-mono-nums ${
            isLight ? 'text-[#334155]' : 'text-[#7F90A8]'
          }`}
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className={`inline-flex items-center gap-1.5 ${isLight ? 'text-[#0F172A]' : 'text-[#C8D3E3]'}`}>
              <span className="inline-block h-0.5 w-4" style={{ backgroundColor: palette.rpm }} aria-hidden="true" />
              Engine RPM (left)
            </span>
            <span className={`inline-flex items-center gap-1.5 ${isLight ? 'text-[#0F172A]' : 'text-[#C8D3E3]'}`}>
              <span
                className="inline-block h-0.5 w-4 border-t-2 border-dashed"
                style={{ borderColor: palette.sensor }}
                aria-hidden="true"
              />
              {activeSensor.shortLabel} % (right)
            </span>
            <span className="inline-flex items-center gap-1.5" style={{ color: palette.rpmWarn }}>
              <span
                className="inline-block h-0.5 w-4 border-t-2 border-dashed"
                style={{ borderColor: palette.rpmWarn }}
                aria-hidden="true"
              />
              7,000 RPM Warn
            </span>
            <span className="inline-flex items-center gap-1.5" style={{ color: palette.sensorWarn }}>
              <span
                className="inline-block h-0.5 w-4 border-t-2 border-dashed"
                style={{ borderColor: palette.sensorWarn }}
                aria-hidden="true"
              />
              85% Limit
            </span>
          </div>
          <span>
            {hoverPoint
              ? `Hover · ${d3.timeFormat('%H:%M:%S')(new Date(hoverPoint.timestamp))}`
              : `Buffer ${stats.sampleCount}/${MAX_TELEMETRY_POINTS} pts · ${TELEMETRY_INTERVAL_MS} ms`}
          </span>
        </div>
      </div>

      {/* Tabular Readout Strip */}
      <div
        className={`grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 border-t ${
          isLight
            ? 'divide-[#CBD5E1] border-[#CBD5E1] bg-[#F8FAFC]'
            : 'divide-[#1E2738] border-[#1E2738] bg-[#0B0F17]'
        }`}
      >
        <div
          className={`px-4 sm:px-5 py-3.5 ${
            displayAlerts.rpmExceeded
              ? isLight
                ? 'bg-orange-50'
                : 'bg-orange-500/10'
              : ''
          }`}
        >
          <div className={`text-[11px] font-semibold ${isLight ? 'text-[#334155]' : 'text-[#7F90A8]'}`}>
            {hoverPoint ? 'Selected RPM' : 'Current RPM'}
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span
              className="font-mono-nums text-xl sm:text-2xl font-bold"
              style={{ color: displayAlerts.rpmExceeded ? palette.rpmWarn : palette.rpm }}
            >
              {formatRpm(displayPoint?.rpm ?? 0)}
            </span>
            <span className={`font-mono-nums text-[11px] ${isLight ? 'text-[#475569]' : 'text-[#7F90A8]'}`}>
              RPM
            </span>
          </div>
        </div>

        <div
          className={`px-4 sm:px-5 py-3.5 ${
            displayAlerts.sensorExceeded
              ? isLight
                ? 'bg-red-50'
                : 'bg-rose-500/10'
              : ''
          }`}
        >
          <div className={`text-[11px] font-semibold ${isLight ? 'text-[#334155]' : 'text-[#7F90A8]'}`}>
            {activeSensor.shortLabel}
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span
              className="font-mono-nums text-xl sm:text-2xl font-bold"
              style={{ color: displayAlerts.sensorExceeded ? palette.sensorWarn : palette.sensor }}
            >
              {formatSensorPct(displayPoint?.sensorVal ?? 0)}
            </span>
            <span className={`font-mono-nums text-[11px] ${isLight ? 'text-[#475569]' : 'text-[#7F90A8]'}`}>
              {activeSensor.unit}
            </span>
          </div>
        </div>

        <div className="px-4 sm:px-5 py-3.5">
          <div className={`text-[11px] font-semibold ${isLight ? 'text-[#334155]' : 'text-[#7F90A8]'}`}>
            Window Peak RPM
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span
              className={`font-mono-nums text-xl sm:text-2xl font-bold ${
                isLight ? 'text-[#0F172A]' : 'text-[#E8ECF2]'
              }`}
            >
              {formatRpm(stats.peakRpm)}
            </span>
            <span className={`font-mono-nums text-[11px] ${isLight ? 'text-[#475569]' : 'text-[#7F90A8]'}`}>
              avg {formatRpm(stats.avgRpm)}
            </span>
          </div>
        </div>

        <div className="px-4 sm:px-5 py-3.5">
          <div className={`text-[11px] font-semibold ${isLight ? 'text-[#334155]' : 'text-[#7F90A8]'}`}>
            Active Profile
          </div>
          <div
            className={`mt-1 text-sm font-bold truncate ${
              isLight ? 'text-[#0F172A]' : 'text-[#E8ECF2]'
            }`}
          >
            {activePreset.label}
          </div>
          {!isCompact && (
            <p className={`mt-0.5 text-[11px] line-clamp-1 ${isLight ? 'text-[#475569]' : 'text-[#7F90A8]'}`}>
              {activePreset.description}
            </p>
          )}
        </div>
      </div>

      {/* Floating Quick-Switch Track Condition Preset Toolbar */}
      <div
        className={`px-3 sm:px-5 py-3 border-t ${
          isCompact
            ? isLight
              ? 'border-[#CBD5E1] bg-[#EEF3F9]/85'
              : 'border-[#1E2738] bg-[#080C13]/90'
            : `sticky bottom-3 z-20 border-transparent bg-transparent pointer-events-none`
        }`}
      >
        <div
          data-testid="telemetry-quick-switch-toolbar"
          role="toolbar"
          aria-label="Quick-switch track condition presets"
          className={`pointer-events-auto mx-auto flex max-w-full items-center gap-2 rounded-2xl border px-2.5 py-2 backdrop-blur-xl shadow-lg ${
            isLight
              ? 'border-[#B6C5D8] bg-white/92 shadow-slate-900/10'
              : 'border-[#253247] bg-[#0D131E]/90 shadow-black/50'
          }`}
        >
          <span
            className={`hidden md:inline-flex items-center gap-1.5 pl-1 pr-2 text-[11px] font-semibold uppercase tracking-[0.14em] whitespace-nowrap shrink-0 border-r ${
              isLight ? 'border-[#CBD5E1] text-[#334155]' : 'border-[#252D3C] text-[#93A0B4]'
            }`}
          >
            <Gauge className={`h-3.5 w-3.5 ${isLight ? 'text-[#0B5ED7]' : 'text-[#22D3EE]'}`} aria-hidden="true" />
            Quick Switch
          </span>

          <div className="flex flex-1 items-center gap-1 overflow-x-auto no-scrollbar">
            {DRIVE_PRESET_LIST.map((item) => {
              const active = item.id === preset;
              const isTrack = item.group === 'track';
              const showDividerBefore = item.id === 'wet_track';
              return (
                <React.Fragment key={item.id}>
                  {showDividerBefore && (
                    <span
                      aria-hidden="true"
                      className={`mx-1 h-5 w-px shrink-0 ${isLight ? 'bg-[#CBD5E1]' : 'bg-[#252D3C]'}`}
                    />
                  )}
                  <button
                    type="button"
                    data-testid={`quick-preset-${item.id}`}
                    onClick={() => handlePresetChange(item.id)}
                    aria-pressed={active}
                    title={`${item.label} — ${item.description}`}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 border ${
                      active
                        ? item.id === 'endurance_race' || item.id === 'redline'
                          ? isLight
                            ? 'border-red-600 bg-red-600 text-white shadow-sm'
                            : 'border-rose-400/70 bg-rose-500/20 text-rose-100'
                          : item.id === 'hot_track'
                            ? isLight
                              ? 'border-orange-600 bg-orange-600 text-white shadow-sm'
                              : 'border-orange-400/70 bg-orange-500/20 text-orange-100'
                            : item.id === 'wet_track'
                              ? isLight
                                ? 'border-sky-600 bg-sky-600 text-white shadow-sm'
                                : 'border-sky-400/70 bg-sky-500/20 text-sky-100'
                              : isLight
                                ? 'border-[#047857] bg-[#047857] text-white shadow-sm'
                                : 'border-[#00ffcc]/60 bg-[#00ffcc]/15 text-[#00ffcc]'
                        : isLight
                          ? isTrack
                            ? 'border-[#CBD5E1] bg-[#F8FAFC] text-[#0F172A] hover:border-[#0B5ED7] hover:bg-[#EFF6FF]'
                            : 'border-transparent text-[#334155] hover:bg-[#E2E8F0] hover:text-[#0F172A]'
                          : isTrack
                            ? 'border-[#253247] bg-[#131B29] text-[#E8ECF2] hover:border-[#22D3EE]/50'
                            : 'border-transparent text-[#93A0B4] hover:bg-[#172030] hover:text-white'
                    }`}
                  >
                    {item.id === 'wet_track' && <CloudRain className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                    {item.id === 'hot_track' && <Flame className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                    {item.id === 'endurance_race' && <Flag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                    <span>{item.shortLabel}</span>
                  </button>
                </React.Fragment>
              );
            })}
          </div>

          <div
            className={`flex items-center gap-1 pl-2 border-l shrink-0 ${
              isLight ? 'border-[#CBD5E1]' : 'border-[#252D3C]'
            }`}
          >
            <button
              type="button"
              onClick={handleToggleStream}
              aria-label={isStreaming ? 'Pause stream' : 'Resume stream'}
              title={isStreaming ? 'Pause stream' : 'Resume stream'}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-xl border transition-colors ${
                isLight
                  ? 'border-[#CBD5E1] bg-[#F8FAFC] text-[#0F172A] hover:border-[#0B5ED7]'
                  : 'border-[#252D3C] bg-[#131926] text-[#E8ECF2] hover:border-[#00ffcc]/60'
              }`}
            >
              {isStreaming ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={handleResetBuffer}
              aria-label="Reset trace"
              title="Reset trace"
              className={`inline-flex h-8 w-8 items-center justify-center rounded-xl border transition-colors ${
                isLight
                  ? 'border-[#CBD5E1] bg-[#F8FAFC] text-[#334155] hover:border-[#64748B] hover:text-[#0F172A]'
                  : 'border-[#252D3C] bg-[#131926] text-[#93A0B4] hover:border-[#3A475E] hover:text-white'
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
