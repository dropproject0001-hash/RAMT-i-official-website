import React from 'react';
import { ArrowRight } from 'lucide-react';

interface ArchitectureNode {
  stage: string;
  title: string;
  detail: string;
}

interface ArchitectureBlueprint {
  heading: string;
  summary: string;
  nodes: ArchitectureNode[];
  footerNote: string;
}

const BLUEPRINTS: Record<string, ArchitectureBlueprint> = {
  'auto-electric-lab-remastered-executive-edition': {
    heading: 'Executive Diagnostic Architecture',
    summary: 'End-to-end hardware, protocol, and simulation pipeline connecting physical vehicle ECUs to the lab workstation.',
    nodes: [
      { stage: '01', title: 'Hardware Interface', detail: 'OpenDIAG ESP32-S3 adapter · 9 OBD protocols · 12V/24V BLE & USB bridge' },
      { stage: '02', title: 'Signal Acquisition', detail: 'Dual-channel oscilloscope, PWM/CAN logic monitor, and live PID polling' },
      { stage: '03', title: 'OEM Knowledge Layer', detail: 'Dual-OEM connector pinouts, 2,464 mapped cavities, and PCB Vision net traces' },
      { stage: '04', title: 'Executive Workstation', detail: '3D Digital Twin bench, fault injection drills, and repair manual lookups' },
    ],
    footerNote: 'Unified desktop and mobile PWA architecture aligned with TESDA NC II-III & ASE A6 diagnostics.',
  },
  autosync: {
    heading: 'Live Telemetry Pipeline',
    summary: 'Low-latency acquisition path from the vehicle OBD-II port to the cockpit monitoring console and session logs.',
    nodes: [
      { stage: '01', title: 'OBD-II / CAN Port', detail: 'ISO 15765-4 CAN (11/29-bit, 250/500 kbps) and legacy K-Line polling' },
      { stage: '02', title: 'Protocol Decoder', detail: 'PID normalization, scaling formulas, and transient dropout buffering' },
      { stage: '03', title: 'Live Cockpit UI', detail: 'Tabular numeric gauges, trim deltas, and real-time DTC scanner alerts' },
      { stage: '04', title: 'Session Archive', detail: 'Timestamped pre/post calibration logs synced with RA MTI Remap reviews' },
    ],
    footerNote: 'Designed for continuous road logging and clean side-by-side baseline verification.',
  },
  'ra-mti-remap': {
    heading: 'ECU Calibration & Verification Flow',
    summary: 'Revision-controlled tuning workflow ensuring every binary adjustment is backed up and validated before release.',
    nodes: [
      { stage: '01', title: 'Baseline Read', detail: 'Checksum verification, full stock image backup, and hardware ID record' },
      { stage: '02', title: 'Map Comparison', detail: 'Structured fuel, ignition, boost, and torque-limiter table inspection' },
      { stage: '03', title: 'Safe Write & Rollback', detail: 'Bench/OBD voltage-monitored flash sequence with recovery checkpoint' },
      { stage: '04', title: 'Telemetry Sign-Off', detail: 'Post-flash AutoSync live log audit confirming safe AFR and load limits' },
    ],
    footerNote: 'Strict revision discipline connecting RA research evidence with MTI hardware interfacing.',
  },
  'auto-electric-lab': {
    heading: 'Core Circuit Simulation Architecture',
    summary: 'Modular electrical bench model guiding technicians from component fundamentals to systematic fault isolation.',
    nodes: [
      { stage: '01', title: 'Power Supply Model', detail: 'Regulated 12V battery rail, main fuses, ignition switch, and ground buses' },
      { stage: '02', title: 'Subsystem Modules', detail: 'Starting, charging, relay logic, lighting, and sensor reference circuits' },
      { stage: '03', title: 'Fault Injection Engine', detail: 'Open-circuit, short-to-ground, and high-resistance drop scenarios' },
      { stage: '04', title: 'Diagnostic Verification', detail: 'Virtual DMM probing sequence reinforcing root-cause elimination' },
    ],
    footerNote: 'Forms the shared simulation core for Academic and Remastered Executive editions.',
  },
  'auto-electric-lab-academic-version': {
    heading: 'Curriculum & Assessment Structure',
    summary: 'Instructional delivery model turning automotive electrical diagnostics into repeatable classroom labs.',
    nodes: [
      { stage: '01', title: 'Concept Brief', detail: 'Clear learning outcomes and standardized automotive wiring terminology' },
      { stage: '02', title: 'Guided Circuit Lab', detail: 'Step-by-step schematic walkthrough before energization on real rigs' },
      { stage: '03', title: 'Fault Practicum', detail: 'Controlled open/short fault scenarios with structured probe checkpoints' },
      { stage: '04', title: 'Readiness Sign-Off', detail: 'Instructor review rubric verifying mastery before live-vehicle work' },
    ],
    footerNote: 'Engineered for technical schools, training centers, and university automotive labs.',
  },
  ramp: {
    heading: 'Modular Hardware Platform Stack',
    summary: 'Unified physical and electrical backbone bridging bench power rigs, interchangeable bays, and automated testing.',
    nodes: [
      { stage: '01', title: 'Power Rail Core', detail: 'Protected DC supply distribution with current sensing and interlock safety' },
      { stage: '02', title: 'Interchangeable Bays', detail: 'Standardized aluminum/carbon mounting plates for rapid rig swaps' },
      { stage: '03', title: 'Signal Routing Bus', detail: 'Shielded loom headers connecting sensors, actuators, and breakouts' },
      { stage: '04', title: 'Automated Test Runner', detail: 'Repeatable RAMTI validation routines capturing repeatable bench outcomes' },
    ],
    footerNote: 'Active R&D platform built for cross-compatibility across future hardware builds.',
  },
  ramti: {
    heading: 'Ecosystem Integration Map',
    summary: 'Central architecture uniting research methodology, hardware instrumentation, live monitoring, and training labs.',
    nodes: [
      { stage: '01', title: 'RA Research Layer', detail: 'Signal modeling, structured datasets, and reproducible test protocols' },
      { stage: '02', title: 'MTI Hardware Layer', detail: 'CNC enclosures, signal conditioning boards, and bench adapters' },
      { stage: '03', title: 'AutoSync & Remap', detail: 'Live OBD-II telemetry capture feeding revision-controlled ECU tuning' },
      { stage: '04', title: 'Auto Electric Labs', detail: 'Core, Academic, and Executive software suites built on shared standards' },
    ],
    footerNote: 'Governs naming, visual ergonomics, and technical documentation across the Personal Innovation Hub.',
  },
  ra: {
    heading: 'Evidence & Validation Pipeline',
    summary: 'Structured analytical methodology transforming raw vehicle observations into repeatable calibration decisions.',
    nodes: [
      { stage: '01', title: 'Field Observation', detail: 'Standardized symptom intake, DTC freeze frames, and baseline conditions' },
      { stage: '02', title: 'Signal Capture', detail: 'Oscilloscope waveforms and CAN frames logged against reference specs' },
      { stage: '03', title: 'Hypothesis Check', detail: 'Correlation analysis separating mechanical, harness, and ECU root causes' },
      { stage: '04', title: 'Verified Standard', detail: 'Approved findings archived into manuals and calibration checklists' },
    ],
    footerNote: 'Zero-guesswork research framework directly supporting RA MTI Remap and Electrical Lab documentation.',
  },
  mti: {
    heading: 'Mechatronics & Interface Architecture',
    summary: 'Physical engineering layer connecting delicate automotive bus signals to workshop-grade diagnostic software.',
    nodes: [
      { stage: '01', title: 'Mechanical Housing', detail: 'Anodized aluminum and carbon enclosures engineered for bay durability' },
      { stage: '02', title: 'Connector Standards', detail: 'Keyed bench breakout harnesses reducing pin damage during repeat probing' },
      { stage: '03', title: 'Signal Conditioning', detail: 'Over-voltage protection, differential CAN transceivers, and clean grounding' },
      { stage: '04', title: 'Software Handshake', detail: 'Plug-ready USB and BLE links serving AutoSync, Lab Pro, and Remap tools' },
    ],
    footerNote: 'Bridges physical sensor rigs and embedded microcontrollers with software diagnostic workstations.',
  },
};

interface ProjectArchitectureDiagramProps {
  slug: string;
  title: string;
  categoryName: string;
  specsCount?: number;
}

export const ProjectArchitectureDiagram: React.FC<ProjectArchitectureDiagramProps> = ({
  slug,
  title,
  categoryName,
}) => {
  const blueprint: ArchitectureBlueprint = BLUEPRINTS[slug] || {
    heading: 'System Architecture Flow',
    summary: `Core four-stage engineering pipeline for ${title} within the ${categoryName} track.`,
    nodes: [
      { stage: '01', title: 'Input & Interface', detail: 'Vehicle bus, sensor array, or user diagnostic entry point' },
      { stage: '02', title: 'Processing Layer', detail: 'Protocol parsing, circuit logic modeling, and signal validation' },
      { stage: '03', title: 'Control & Verification', detail: 'Repeatable test checkpoints and structured engineering logs' },
      { stage: '04', title: 'Operator Output', detail: 'High-contrast instrumentation, reports, and archived documentation' },
    ],
    footerNote: 'Structured to align with Personal Innovation Hub documentation and revision standards.',
  };

  return (
    <section className="rounded-xl border border-[#252D3C] bg-[#0B0E14] p-6 sm:p-8">
      <div className="max-w-2xl mb-8">
        <div className="text-xs font-medium text-[#52A0FF]">Architecture Blueprint</div>
        <h2 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-[#F1F5FA]">
          {blueprint.heading}
        </h2>
        <p className="mt-2 text-sm text-[#93A0B4] leading-relaxed">
          {blueprint.summary}
        </p>
      </div>

      {/* Connected 4-stage horizontal signal diagram */}
      <div className="relative">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6 items-stretch">
          {blueprint.nodes.map((node, idx) => (
            <div key={node.stage} className="relative flex flex-col">
              <div className="flex-1 rounded-lg border border-[#252D3C] bg-[#11151D] p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="font-mono-nums text-xs text-[#52A0FF]">{node.stage}</span>
                    {idx < blueprint.nodes.length - 1 && (
                      <ArrowRight
                        className="hidden lg:block h-3.5 w-3.5 text-[#3F4D63]"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <h3 className="font-display text-base font-semibold text-[#F1F5FA]">
                    {node.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#93A0B4]">
                    {node.detail}
                  </p>
                </div>
                <div className="mt-5 h-px w-full bg-gradient-to-r from-[#2E8BFF]/40 via-[#252D3C] to-transparent" />
              </div>
              {idx < blueprint.nodes.length - 1 && (
                <div className="hidden lg:flex absolute -right-4 top-1/2 -translate-y-1/2 z-10 h-2 w-2 rounded-full bg-[#2E8BFF]/70" aria-hidden="true" />
              )}
            </div>
          ))}
        </div>
      </div>

      <p className="mt-6 pt-4 border-t border-[#1D2432] text-xs text-[#7E8DA3]">
        {blueprint.footerNote}
      </p>
    </section>
  );
};
