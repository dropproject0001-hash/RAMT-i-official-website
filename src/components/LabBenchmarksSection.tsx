import React from 'react';
import { CountUpNumber } from './CountUpNumber';

export interface BenchmarkMetricItem {
  label: string;
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  detail: string;
  useGrouping?: boolean;
}

export const HUB_LAB_BENCHMARKS: BenchmarkMetricItem[] = [
  {
    label: 'Mapped OEM Cavities',
    value: 2464,
    detail: 'Dual-OEM connector correlation across 17 verified hardware profiles',
  },
  {
    label: 'OBD-II & CAN Protocols',
    value: 9,
    detail: 'J1850 PWM/VPW, K-Line, KWP2000 & ISO 15765-4 CAN 11/29-bit',
  },
  {
    label: 'High-Speed CAN Rate',
    value: 500,
    suffix: ' kbps',
    detail: 'Continuous live polling across 23 standardized telemetry PIDs',
  },
  {
    label: 'Logic Edge Sampling',
    value: 6.38,
    decimals: 2,
    suffix: ' kHz',
    detail: 'Differential PWM and CAN bus binary state transition capture',
  },
];

export const PROJECT_LAB_BENCHMARKS: Record<string, BenchmarkMetricItem[]> = {
  'auto-electric-lab-remastered-executive-edition': [
    { label: 'Mapped OEM Cavities', value: 2464, detail: 'Verified across 6 automaker families' },
    { label: 'Cross-Profile Match', value: 96.2, decimals: 1, suffix: '%', detail: 'Zero-Fabrication pinout validation' },
    { label: 'Logic Sampling Rate', value: 6.38, decimals: 2, suffix: ' kHz', detail: 'Dual-channel PWM & CAN state monitor' },
    { label: 'Curriculum Lab Modules', value: 12, detail: 'LAB-01 through LAB-12 progression' },
  ],
  autosync: [
    { label: 'High-Speed CAN Bus', value: 500, suffix: ' kbps', detail: 'ISO 15765-4 11/29-bit framing' },
    { label: 'Live Telemetry PIDs', value: 23, detail: 'Continuous cockpit sensor polling' },
    { label: 'Supported Bus Protocols', value: 9, detail: 'CAN, K-Line, KWP2000 & J1850' },
    { label: 'Fleet Voltage Ceiling', value: 24, suffix: 'V', detail: '12V passenger & 24V commercial rigs' },
  ],
  'ra-mti-remap': [
    { label: 'Pre-Flash Stock Backup', value: 100, suffix: '%', detail: 'Mandatory baseline verification gate' },
    { label: 'Bench Voltage Ceiling', value: 24, suffix: 'V', detail: 'Regulated 12V / 24V programming supply' },
    { label: 'Validation Stages', value: 4, detail: 'Read, compare, safe write & log sign-off' },
    { label: 'Dual-Layer Audit', value: 2, detail: 'RA analytics + MTI hardware gate' },
  ],
  'auto-electric-lab': [
    { label: 'Regulated Bench Rail', value: 12, suffix: 'V', detail: 'Main fuse, ignition & ground buses' },
    { label: 'Core Fault Modes', value: 3, detail: 'Open, short-to-ground & high resistance' },
    { label: 'Primary Circuit Suites', value: 4, detail: 'Starting, charging, relay & lighting' },
    { label: 'ECU Breakout Pins', value: 16, detail: 'Interactive DMM probing topology' },
  ],
  'auto-electric-lab-academic-version': [
    { label: 'Guided Lab Modules', value: 12, detail: 'Progressive schematic & bench practicum' },
    { label: 'Competency Frameworks', value: 3, detail: 'TESDA NC II-III, ASE A6 & OEM L1-L3' },
    { label: 'Diagnostic Scenarios', value: 2080, detail: 'Structured fault & DTC training library' },
    { label: 'Safety Verification', value: 100, suffix: '%', detail: 'Pre-energization instructor check' },
  ],
  ramp: [
    { label: 'Dual-Rail Bench Ceiling', value: 24, suffix: 'V', detail: 'Over-current & interlock protected DC' },
    { label: 'Architecture Layers', value: 4, detail: 'Power, bays, signal bus & test runner' },
    { label: 'CAN Bus Termination', value: 120, suffix: ' Ω', detail: 'Differential signal integrity load' },
    { label: 'Interlock Coverage', value: 100, suffix: '%', detail: 'Protected bench harness switching' },
  ],
  ramti: [
    { label: 'Integrated Platforms', value: 9, detail: 'Labs, hardware, telemetry & remapping' },
    { label: 'Verified OEM Profiles', value: 17, detail: 'Standardized diagnostic reference sets' },
    { label: 'Directory Plugins', value: 96, detail: 'Deduplicated OEM metadata connectors' },
    { label: 'Automaker Families', value: 6, detail: 'Cross-referenced pinout matrices' },
  ],
  ra: [
    { label: 'Source Correlation', value: 96.2, decimals: 1, suffix: '%', detail: 'Cross-checked OEM wiring & CAN specs' },
    { label: 'Reference OEM Baselines', value: 17, detail: 'Structured hardware & pinout profiles' },
    { label: 'Verification Gates', value: 4, detail: 'Intake, signal, hypothesis & release' },
    { label: 'Unverified Claims', value: 0, detail: 'Strict Zero-Fabrication policy' },
  ],
  mti: [
    { label: 'Socket Pinout Matrix', value: 82, suffix: ' pins', detail: 'Toyota & Denso continuity test grids' },
    { label: 'Isolation Ceiling', value: 24, suffix: 'V', detail: 'Over-voltage & reverse-polarity shield' },
    { label: 'CAN Load Impedance', value: 120, suffix: ' Ω', detail: 'Precision differential bus termination' },
    { label: 'Host Interfaces', value: 2, detail: 'Simultaneous USB-C & BLE links' },
  ],
};

interface LabBenchmarksSectionProps {
  title?: string;
  subtitle?: string;
  metrics?: BenchmarkMetricItem[];
  compact?: boolean;
}

export const LabBenchmarksSection: React.FC<LabBenchmarksSectionProps> = ({
  title = 'Lab & Diagnostic Benchmarks',
  subtitle = 'Verified instrumentation capacities measured across published software workstations and bench hardware.',
  metrics = HUB_LAB_BENCHMARKS,
  compact = false,
}) => {
  return (
    <section
      className={
        compact
          ? 'executive-surface rounded-xl p-6 sm:p-8'
          : 'border-t border-[#252D3C] pt-14'
      }
      aria-label={title}
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div className="max-w-2xl">
          <h2 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[#F1F5FA]">
            {title}
          </h2>
          <p className="mt-1.5 text-sm text-[#93A0B4]">{subtitle}</p>
        </div>
        <div className="text-xs font-mono-nums text-[#7E8DA3] whitespace-nowrap shrink-0">
          Verified Engineering Metrics
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 border-t border-[#252D3C] pt-7">
        {metrics.map((metric, idx) => (
          <div
            key={metric.label}
            className="flex flex-col justify-between gap-2 pb-2 sm:pb-0"
          >
            <div>
              <div className="text-xs font-medium text-[#52A0FF]">{metric.label}</div>
              <div className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight text-[#F1F5FA]">
                <CountUpNumber
                  value={metric.value}
                  decimals={metric.decimals || 0}
                  prefix={metric.prefix || ''}
                  suffix={metric.suffix || ''}
                  useGrouping={metric.useGrouping ?? true}
                  durationMs={950 + idx * 120}
                />
              </div>
            </div>
            <p className="text-xs leading-relaxed text-[#93A0B4]">{metric.detail}</p>
          </div>
        ))}
      </div>
    </section>
  );
};
