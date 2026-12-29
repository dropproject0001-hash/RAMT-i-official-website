export type FuseLabTargetId = 'bmw-mevd17' | 'alfa-marelli' | 'ferrari-med9';

export interface FuseCircuitRow {
  slot: string;
  label: string;
  ratingAmps: number;
  liveAmps: number;
  voltage: number;
  status: 'nominal' | 'elevated' | 'isolated';
}

export interface EcuHexSector {
  address: string;
  label: string;
  stockBytes: number[];
}

export interface CalibrationCell {
  rpmLabel: string;
  load40: number;
  load70: number;
  load100: number;
}

export interface FuseLabVehicleProfile {
  id: FuseLabTargetId;
  name: string;
  ecuName: string;
  architecture: string;
  protocol: string;
  specialistNote: string;
  stockOffsetByte: number;
  circuits: FuseCircuitRow[];
  sectors: EcuHexSector[];
  stockMatrix: CalibrationCell[];
}

export const FUSE_LAB_TARGETS: readonly FuseLabVehicleProfile[] = [
  {
    id: 'bmw-mevd17',
    name: 'BMW N55 TwinPower Turbo',
    ecuName: 'Bosch MEVD17.2',
    architecture: 'Infineon TriCore TC1797 · 4 MB Internal Flash',
    protocol: 'ISO 15765 CAN-FD + GPT Bench',
    specialistNote: 'Tuned & validated by Fuse Lab Engr. Sean Schultz (BMWnerd)',
    stockOffsetByte: 0x1a,
    circuits: [
      { slot: 'F14', label: 'DME Main +12V Supply', ratingAmps: 20, liveAmps: 6.4, voltage: 13.8, status: 'nominal' },
      { slot: 'F22', label: 'High-Pressure Fuel Rail PWM', ratingAmps: 25, liveAmps: 11.2, voltage: 13.7, status: 'nominal' },
      { slot: 'F31', label: 'Ignition Coil Bank 1–6', ratingAmps: 30, liveAmps: 14.8, voltage: 13.6, status: 'nominal' },
      { slot: 'F08', label: 'PT-CAN / OBD-II Gateway', ratingAmps: 10, liveAmps: 1.9, voltage: 13.8, status: 'nominal' },
      { slot: 'F41', label: 'Electric Water Pump & Fan', ratingAmps: 40, liveAmps: 18.5, voltage: 13.5, status: 'elevated' },
    ],
    sectors: [
      { address: '0x04A100', label: 'IGN_ADV_PART_LOAD', stockBytes: [0x14, 0x18, 0x1c, 0x21, 0x25, 0x28, 0x2a, 0x2c] },
      { address: '0x04A108', label: 'BOOST_CEILING_KPA', stockBytes: [0x6e, 0x74, 0x7c, 0x84, 0x8b, 0x90, 0x94, 0x96] },
      { address: '0x04A110', label: 'WGDC_FEEDFORWARD', stockBytes: [0x38, 0x42, 0x4c, 0x54, 0x5d, 0x62, 0x66, 0x68] },
    ],
    stockMatrix: [
      { rpmLabel: '2,500 RPM', load40: 14.5, load70: 11.0, load100: 8.5 },
      { rpmLabel: '4,500 RPM', load40: 19.0, load70: 15.5, load100: 12.0 },
      { rpmLabel: '6,200 RPM', load40: 23.5, load70: 19.5, load100: 15.5 },
    ],
  },
  {
    id: 'alfa-marelli',
    name: 'Alfa Romeo Giulia / Giulietta',
    ecuName: 'Magneti Marelli 10JA',
    architecture: 'Freescale MPC5674F · Italian CAN Bench',
    protocol: 'CAN-C 500 kbps · Boot-Mode Read/Edit',
    specialistNote: 'Italian Cars Autoelectrical Bench Profile — Florida Fuse Lab',
    stockOffsetByte: 0x2c,
    circuits: [
      { slot: 'F11', label: 'ECM Battery +30 Feed', ratingAmps: 15, liveAmps: 4.8, voltage: 13.7, status: 'nominal' },
      { slot: 'F17', label: 'MultiAir Solenoid Actuator', ratingAmps: 20, liveAmps: 9.6, voltage: 13.6, status: 'nominal' },
      { slot: 'F29', label: 'Direct Injector High-Side', ratingAmps: 25, liveAmps: 12.1, voltage: 13.6, status: 'nominal' },
      { slot: 'F05', label: 'Body Computer C-CAN', ratingAmps: 7.5, liveAmps: 1.4, voltage: 13.8, status: 'nominal' },
      { slot: 'F33', label: 'Lambda & MAF Sensor Heater', ratingAmps: 15, liveAmps: 7.9, voltage: 13.7, status: 'nominal' },
    ],
    sectors: [
      { address: '0x082400', label: 'MULTIAIR_LIFT_PROFILE', stockBytes: [0x22, 0x26, 0x2b, 0x31, 0x36, 0x3b, 0x3f, 0x42] },
      { address: '0x082408', label: 'TORQUE_REQ_LIMITER', stockBytes: [0x78, 0x80, 0x88, 0x91, 0x98, 0x9e, 0xa2, 0xa4] },
      { address: '0x082410', label: 'TARGET_LAMBDA_WOT', stockBytes: [0x52, 0x50, 0x4e, 0x4b, 0x49, 0x47, 0x46, 0x45] },
    ],
    stockMatrix: [
      { rpmLabel: '2,500 RPM', load40: 13.0, load70: 10.5, load100: 7.5 },
      { rpmLabel: '4,500 RPM', load40: 18.0, load70: 14.5, load100: 11.0 },
      { rpmLabel: '6,200 RPM', load40: 21.5, load70: 18.0, load100: 14.0 },
    ],
  },
  {
    id: 'ferrari-med9',
    name: 'Ferrari F430 / Maserati V8',
    ecuName: 'Bosch MED9.6 Dual-Bank',
    architecture: 'Master + Slave PowerPC MPC562 · Synchronized Flash',
    protocol: 'Dual K-Line + CAN Bench Matrix',
    specialistNote: 'Dual-bank checksum sync validated for Italian exotic harnesses',
    stockOffsetByte: 0x3f,
    circuits: [
      { slot: 'F09', label: 'Master ECM Bank A (+15)', ratingAmps: 20, liveAmps: 6.9, voltage: 13.9, status: 'nominal' },
      { slot: 'F10', label: 'Slave ECM Bank B (+15)', ratingAmps: 20, liveAmps: 6.8, voltage: 13.9, status: 'nominal' },
      { slot: 'F24', label: 'Dual Fuel Pump Relay', ratingAmps: 30, liveAmps: 15.2, voltage: 13.7, status: 'nominal' },
      { slot: 'F38', label: 'Drive-by-Wire Throttle Bodies', ratingAmps: 15, liveAmps: 5.4, voltage: 13.8, status: 'nominal' },
      { slot: 'F44', label: 'Cooling Fan Stepper Matrix', ratingAmps: 40, liveAmps: 22.1, voltage: 13.5, status: 'elevated' },
    ],
    sectors: [
      { address: '0x0C1000', label: 'V8_IGN_BANK_SYNC', stockBytes: [0x1c, 0x20, 0x25, 0x2a, 0x2f, 0x33, 0x36, 0x38] },
      { address: '0x0C1008', label: 'DBW_PEDAL_MAP_RACE', stockBytes: [0x30, 0x3c, 0x48, 0x56, 0x64, 0x72, 0x7e, 0x88] },
      { address: '0x0C1010', label: 'EXHAUST_VALVE_RPM', stockBytes: [0x44, 0x4a, 0x50, 0x58, 0x60, 0x68, 0x70, 0x76] },
    ],
    stockMatrix: [
      { rpmLabel: '3,000 RPM', load40: 16.0, load70: 13.0, load100: 10.5 },
      { rpmLabel: '5,500 RPM', load40: 22.0, load70: 18.5, load100: 15.5 },
      { rpmLabel: '8,000 RPM', load40: 27.5, load70: 24.0, load100: 20.5 },
    ],
  },
] as const;

export function getFuseLabTarget(id: FuseLabTargetId): FuseLabVehicleProfile {
  return FUSE_LAB_TARGETS.find((t) => t.id === id) ?? FUSE_LAB_TARGETS[0];
}

export function formatByteHex(byteVal: number): string {
  const clamped = Math.max(0, Math.min(255, Math.round(byteVal)));
  return clamped.toString(16).toUpperCase().padStart(2, '0');
}

/** Deterministic IEEE 802.3 CRC-32 checksum over the byte sequence so Live Edit immediately updates checksums. */
export function computeBytesCrc32(bytes: number[]): string {
  let crc = 0xffffffff;
  for (const b of bytes) {
    crc ^= b & 0xff;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 1) !== 0 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).toUpperCase().padStart(8, '0');
}

export function flattenSectorsBytes(sectors: Array<{ bytes: number[] }>): number[] {
  return sectors.flatMap((s) => s.bytes);
}

export function countModifiedBytes(
  stockSectors: readonly EcuHexSector[],
  editedBytes: number[][],
): number {
  let count = 0;
  for (let r = 0; r < stockSectors.length; r++) {
    const stock = stockSectors[r]?.stockBytes || [];
    const cur = editedBytes[r] || [];
    for (let c = 0; c < stock.length; c++) {
      if (cur[c] !== stock[c]) count += 1;
    }
  }
  return count;
}

export function clampEditedByte(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(255, Math.round(value)));
}
