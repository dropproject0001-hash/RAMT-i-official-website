import * as THREE from 'three';
import {
  type PcbBoardProfile,
  type PcbComponentSpec,
  type SolderMaskFinish,
  getSolderMaskTheme,
} from './pcbAssemblies';

export interface BuiltPcbAssembly {
  root: THREE.Group;
  layers: {
    enclosure: THREE.Group;
    standoffs: THREE.Group;
    pcb: THREE.Group;
    traces: THREE.Group;
    components: THREE.Group;
    heatsink: THREE.Group;
    shield: THREE.Group;
  };
  hitTargets: THREE.Object3D[];
  componentAnchors: Map<string, THREE.Object3D>;
  selectionMarker: THREE.Group;
  applyFinish: (finish: SolderMaskFinish) => void;
  setSelectedComponent: (componentId: string | null) => void;
  dispose: () => void;
}

const BOARD_W = 6.8;
const BOARD_D = 4.4;
const BOARD_H = 0.14;
const BOARD_R = 0.22;
const CORNER_POSITIONS: Array<[number, number]> = [
  [-BOARD_W / 2 + 0.34, -BOARD_D / 2 + 0.34],
  [BOARD_W / 2 - 0.34, -BOARD_D / 2 + 0.34],
  [-BOARD_W / 2 + 0.34, BOARD_D / 2 - 0.34],
  [BOARD_W / 2 - 0.34, BOARD_D / 2 - 0.34],
];

function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(radius, hw, hh);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

function createExtrudedPlate(
  width: number,
  depth: number,
  thickness: number,
  radius: number,
  bevelSize = 0.025,
): THREE.BufferGeometry {
  const shape = createRoundedRectShape(width, depth, radius);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, thickness - bevelSize * 2),
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 10,
  });
  // Orient plate flat on XZ plane with bottom at y=0
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    geo.translate(0, -geo.boundingBox.min.y, 0);
  }
  geo.computeVertexNormals();
  return geo;
}

function createPcbSilkscreenTexture(
  profile: PcbBoardProfile,
  finish: SolderMaskFinish,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const theme = getSolderMaskTheme(finish);
  const canvas = document.createElement('canvas');
  canvas.width = 1360;
  canvas.height = 880;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return new THREE.CanvasTexture(canvas);
  }

  // Base solder mask with subtle fiberglass crosshatch weave
  const baseColor = new THREE.Color(theme.maskHex).getStyle();
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle woven FR4 micro-texture
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  for (let y = 0; y < canvas.height; y += 8) {
    ctx.fillRect(0, y, canvas.width, 1);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  for (let x = 0; x < canvas.width; x += 8) {
    ctx.fillRect(x, 0, 1, canvas.height);
  }

  // Embedded ground copper pour regions (subtle lighter mask shift)
  ctx.fillStyle = 'rgba(255,255,255,0.032)';
  ctx.fillRect(72, 72, canvas.width - 144, canvas.height - 144);

  // Silkscreen border & ruler ticks
  ctx.strokeStyle = theme.silkscreenHex;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 3;
  ctx.strokeRect(36, 36, canvas.width - 72, canvas.height - 72);

  ctx.globalAlpha = 0.22;
  ctx.lineWidth = 1.5;
  for (let x = 100; x < canvas.width - 100; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 36);
    ctx.lineTo(x, 52);
    ctx.moveTo(x, canvas.height - 36);
    ctx.lineTo(x, canvas.height - 52);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Map PCB world coords (x: -3.4..3.4, z: -2.2..2.2) to canvas px
  const toPx = (wx: number, wz: number): [number, number] => [
    ((wx + BOARD_W / 2) / BOARD_W) * canvas.width,
    ((wz + BOARD_D / 2) / BOARD_D) * canvas.height,
  ];

  // Copper-etched secondary traces baked into top texture for dense authenticity
  ctx.strokeStyle = new THREE.Color(theme.traceHex).getStyle();
  ctx.globalAlpha = 0.48;
  ctx.lineWidth = 5;
  const decorTraces: Array<Array<[number, number]>> = [
    [[-2.8, -1.7], [-1.9, -1.7], [-1.4, -1.4]],
    [[-2.8, -1.52], [-1.85, -1.52], [-1.35, -1.25]],
    [[0.4, -1.72], [1.9, -1.72], [2.25, -1.35]],
    [[0.5, -1.55], [1.8, -1.55], [2.12, -1.22]],
    [[-2.9, 1.55], [-2.1, 1.55], [-1.85, 1.25]],
    [[0.4, 1.68], [1.75, 1.68], [2.05, 1.38]],
    [[0.55, 1.84], [1.9, 1.84], [2.22, 1.52]],
    [[-0.35, -0.82], [-0.35, -1.55], [0.22, -1.55]],
    [[1.45, 0.05], [1.85, 0.05], [2.15, 0.25]],
    [[1.45, -0.18], [1.85, -0.18], [2.15, -0.35]],
  ];
  for (const path of decorTraces) {
    ctx.beginPath();
    path.forEach(([wx, wz], idx) => {
      const [px, py] = toPx(wx, wz);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Component courtyard boxes + silkscreen designators
  ctx.font = '600 21px "JetBrains Mono", monospace';
  ctx.textBaseline = 'middle';
  for (const comp of profile.components) {
    if (comp.category === 'enclosure') continue;
    const [cx, cy] = toPx(comp.position[0], comp.position[1]);
    const rw = (comp.size[0] / BOARD_W) * canvas.width;
    const rh = (comp.size[2] / BOARD_D) * canvas.height;
    ctx.strokeStyle = theme.silkscreenHex;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - rw / 2 - 12, cy - rh / 2 - 12, rw + 24, rh + 24);
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = theme.silkscreenHex;
    ctx.fillText(comp.designator, cx - rw / 2 - 10, cy - rh / 2 - 26);
  }

  // Board identity silkscreen banner
  ctx.fillStyle = theme.boardLabelHex;
  ctx.font = '700 26px "Archivo", sans-serif';
  ctx.fillText(profile.boardCode, 86, 98);

  ctx.fillStyle = theme.silkscreenHex;
  ctx.globalAlpha = 0.85;
  ctx.font = '500 18px "JetBrains Mono", monospace';
  ctx.fillText(`${profile.revision}  ·  ${profile.layerCount}-LAYER FR4  ·  ${profile.dimensionsMm}`, 86, 130);

  ctx.globalAlpha = 0.7;
  ctx.font = '600 16px "JetBrains Mono", monospace';
  ctx.fillText(`${profile.primaryVoltage}  |  ${profile.busProtocol}`, 86, canvas.height - 84);
  ctx.fillText('PERSONAL INNOVATION HUB', canvas.width - 332, canvas.height - 84);

  // Corner gold pad rings baked underneath standoffs
  ctx.globalAlpha = 1;
  for (const [wx, wz] of CORNER_POSITIONS) {
    const [px, py] = toPx(wx, wz);
    ctx.beginPath();
    ctx.arc(px, py, 34, 0, Math.PI * 2);
    ctx.fillStyle = '#C9A24B';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px, py, 16, 0, Math.PI * 2);
    ctx.fillStyle = '#07090D';
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

function createChipLabelTexture(
  line1: string,
  line2: string,
  maxAnisotropy: number,
  bg = '#1A1F26',
  ink = '#DCE3EC',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 512);

    // Matte epoxy grain
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let i = 0; i < 650; i++) {
      const gx = (i * 97) % 512;
      const gy = (i * 193) % 512;
      ctx.fillRect(gx, gy, 2, 2);
    }

    // Subtle recessed chamfer border
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 10;
    ctx.strokeRect(20, 20, 472, 472);

    // Pin 1 orientation dot
    ctx.beginPath();
    ctx.arc(78, 78, 18, 0, Math.PI * 2);
    ctx.fillStyle = '#8FA4BE';
    ctx.fill();

    // Laser-etched markings
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 44px "JetBrains Mono", monospace';
    ctx.fillText(line1.slice(0, 14), 256, 232);

    ctx.fillStyle = '#8FA0B6';
    ctx.font = '500 28px "JetBrains Mono", monospace';
    ctx.fillText(line2.slice(0, 20), 256, 294);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createBrushedMetalTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#2B3340';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y++) {
      const shade = 36 + Math.floor(Math.sin(y * 1.7) * 5 + ((y * 37) % 9));
      ctx.fillStyle = `rgb(${shade}, ${shade + 6}, ${shade + 14})`;
      ctx.fillRect(0, y, 512, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(256, 256, 30, 256, 256, 240);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.34)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildPcbAssembly(
  profile: PcbBoardProfile,
  initialFinish: SolderMaskFinish,
  options: { isSoftwareGl: boolean; maxAnisotropy: number },
): BuiltPcbAssembly {
  const disposablesGeo: THREE.BufferGeometry[] = [];
  const disposablesMat: THREE.Material[] = [];
  const disposablesTex: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposablesGeo.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposablesMat.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    disposablesTex.push(t);
    return t;
  };

  const root = new THREE.Group();
  const layers = {
    enclosure: new THREE.Group(),
    standoffs: new THREE.Group(),
    pcb: new THREE.Group(),
    traces: new THREE.Group(),
    components: new THREE.Group(),
    heatsink: new THREE.Group(),
    shield: new THREE.Group(),
  };
  root.add(
    layers.enclosure,
    layers.standoffs,
    layers.pcb,
    layers.traces,
    layers.components,
    layers.heatsink,
    layers.shield,
  );

  const hitTargets: THREE.Object3D[] = [];
  const componentAnchors = new Map<string, THREE.Object3D>();
  const traceMaterials: Array<{
    mat: THREE.MeshStandardMaterial;
    linkedComponentId?: string;
    baseColor: THREE.Color;
    baseEmissive: number;
  }> = [];

  // Shared PBR material palette (varied roughness >= 0.25 and metalness between adjacent parts)
  const brushedTex = trackTex(createBrushedMetalTexture(options.maxAnisotropy));
  const aluminumMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x3b4554,
      map: brushedTex,
      metalness: 0.86,
      roughness: 0.34,
      anisotropy: options.isSoftwareGl ? 0 : 0.65,
      envMapIntensity: 1.15,
    }),
  );
  const brightAluminumMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x8d9db2,
      metalness: 0.92,
      roughness: 0.24,
      anisotropy: options.isSoftwareGl ? 0 : 0.7,
    }),
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc9a04e,
      metalness: 0.92,
      roughness: 0.28,
    }),
  );
  const goldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdcb45c,
      metalness: 0.95,
      roughness: 0.2,
    }),
  );
  const silverLeadMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc7d1de,
      metalness: 0.94,
      roughness: 0.24,
    }),
  );
  const epoxyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1a1f28,
      metalness: 0.08,
      roughness: 0.64,
    }),
  );
  const polymerDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x151a22,
      metalness: 0.05,
      roughness: 0.72,
    }),
  );
  const copperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb87643,
      metalness: 0.9,
      roughness: 0.26,
    }),
  );

  // -------------------------------------------------------
  // 1. CNC ENCLOSURE BASE (Layer: enclosure)
  // -------------------------------------------------------
  const encPlateGeo = trackGeo(createExtrudedPlate(BOARD_W + 0.56, BOARD_D + 0.56, 0.22, 0.34, 0.035));
  const encPlate = new THREE.Mesh(encPlateGeo, aluminumMat);
  encPlate.position.y = -0.36;
  encPlate.castShadow = true;
  encPlate.receiveShadow = true;
  layers.enclosure.add(encPlate);

  // Subtle perimeter rim bevel rail
  const rimFrameGeo = trackGeo(createExtrudedPlate(BOARD_W + 0.42, BOARD_D + 0.42, 0.14, 0.28, 0.02));
  const rimFrame = new THREE.Mesh(rimFrameGeo, polymerDarkMat);
  rimFrame.position.y = -0.18;
  rimFrame.receiveShadow = true;
  layers.enclosure.add(rimFrame);

  // Rubberized corner feet under enclosure
  const footGeo = trackGeo(new THREE.CylinderGeometry(0.2, 0.24, 0.08, 16));
  const footMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0d1016, roughness: 0.92, metalness: 0.0 }),
  );
  const feetInst = new THREE.InstancedMesh(footGeo, footMat, 4);
  const _dummy = new THREE.Object3D();
  CORNER_POSITIONS.forEach(([x, z], idx) => {
    _dummy.position.set(x * 1.04, -0.4, z * 1.04);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    feetInst.setMatrixAt(idx, _dummy.matrix);
  });
  feetInst.computeBoundingSphere();
  layers.enclosure.add(feetInst);

  // Register enclosure raycast proxy
  const encHitGeo = trackGeo(new THREE.BoxGeometry(BOARD_W + 0.56, 0.32, BOARD_D + 0.56));
  const hitProxyMat = trackMat(new THREE.MeshBasicMaterial({ visible: false }));
  const encHit = new THREE.Mesh(encHitGeo, hitProxyMat);
  encHit.position.set(0, -0.25, 0);
  encHit.userData.componentId = 'enc-chassis';
  encHit.layers.set(1);
  layers.enclosure.add(encHit);
  hitTargets.push(encHit);

  const encAnchor = new THREE.Object3D();
  encAnchor.position.set(-2.9, -0.2, 1.9);
  layers.enclosure.add(encAnchor);
  componentAnchors.set('enc-chassis', encAnchor);

  // -------------------------------------------------------
  // 2. BRASS STANDOFFS & HEX SCREWS (Layer: standoffs)
  // -------------------------------------------------------
  const standoffGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.16, 6));
  const standoffs = new THREE.InstancedMesh(standoffGeo, brassMat, 4);
  CORNER_POSITIONS.forEach(([x, z], idx) => {
    _dummy.position.set(x, -0.08, z);
    _dummy.rotation.set(0, Math.PI / 6, 0);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    standoffs.setMatrixAt(idx, _dummy.matrix);
  });
  standoffs.castShadow = true;
  standoffs.computeBoundingSphere();
  layers.standoffs.add(standoffs);

  const screwGeo = trackGeo(new THREE.CylinderGeometry(0.095, 0.095, 0.05, 16));
  const screws = new THREE.InstancedMesh(screwGeo, silverLeadMat, 4);
  CORNER_POSITIONS.forEach(([x, z], idx) => {
    _dummy.position.set(x, BOARD_H + 0.025, z);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    screws.setMatrixAt(idx, _dummy.matrix);
  });
  screws.computeBoundingSphere();
  layers.standoffs.add(screws);

  // -------------------------------------------------------
  // 3. 4-LAYER FR4 PCB SUBSTRATE (Layer: pcb)
  // -------------------------------------------------------
  let silkTex = trackTex(createPcbSilkscreenTexture(profile, initialFinish, options.maxAnisotropy));
  const initialTheme = getSolderMaskTheme(initialFinish);

  const pcbSideMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initialTheme.coreEdgeHex,
      roughness: 0.72,
      metalness: 0.12,
    }),
  );
  const pcbMaskMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initialTheme.maskHex,
      roughness: initialTheme.maskRoughness,
      metalness: 0.16,
    }),
  );
  const pcbSilkTopMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: silkTex,
      roughness: 0.42,
      metalness: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );

  const pcbGeo = trackGeo(createExtrudedPlate(BOARD_W, BOARD_D, BOARD_H, BOARD_R, 0.014));
  const pcbMesh = new THREE.Mesh(pcbGeo, pcbSideMat);
  pcbMesh.castShadow = true;
  pcbMesh.receiveShadow = true;
  layers.pcb.add(pcbMesh);

  // Top silkscreen decal surface slightly lifted to prevent Z-fighting
  const topShapeGeo = trackGeo(new THREE.PlaneGeometry(BOARD_W - 0.14, BOARD_D - 0.14));
  topShapeGeo.rotateX(-Math.PI / 2);
  const topSilk = new THREE.Mesh(topShapeGeo, pcbSilkTopMat);
  topSilk.position.y = BOARD_H + 0.002;
  topSilk.receiveShadow = true;
  layers.pcb.add(topSilk);

  // Subtle top bezel mask skirt so edges blend seamlessly
  const edgeTrimGeo = trackGeo(createExtrudedPlate(BOARD_W - 0.04, BOARD_D - 0.04, 0.02, BOARD_R - 0.02, 0.005));
  const edgeTrim = new THREE.Mesh(edgeTrimGeo, pcbMaskMat);
  edgeTrim.position.y = BOARD_H - 0.016;
  layers.pcb.add(edgeTrim);

  // Gold edge test fingers on front PCB edge
  const fingerGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.014, 0.24));
  const fingerInst = new THREE.InstancedMesh(fingerGeo, goldMat, 12);
  for (let i = 0; i < 12; i++) {
    const fx = -1.65 + i * 0.22;
    _dummy.position.set(fx, BOARD_H + 0.006, BOARD_D / 2 - 0.14);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    fingerInst.setMatrixAt(i, _dummy.matrix);
  }
  fingerInst.computeBoundingSphere();
  layers.pcb.add(fingerInst);

  // -------------------------------------------------------
  // 4. RAISED COPPER & SIGNAL TRACES (Layer: traces)
  // -------------------------------------------------------
  const viaGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.012, 12));
  const viaCoords: Array<[number, number]> = [];
  for (const trace of profile.traces) {
    const roleColor =
      trace.colorRole === 'power'
        ? 0xd69f40
        : trace.colorRole === 'ground'
          ? 0x4ea892
          : 0x448fe6;
    const baseColor = new THREE.Color(roleColor);
    const tMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: baseColor,
        emissive: baseColor,
        emissiveIntensity: 0.18,
        metalness: 0.82,
        roughness: 0.3,
      }),
    );
    traceMaterials.push({
      mat: tMat,
      linkedComponentId: trace.linkedComponentId,
      baseColor,
      baseEmissive: 0.18,
    });

    const pts = trace.points.map(([x, z]) => new THREE.Vector3(x, BOARD_H + 0.014, z));
    if (pts.length >= 2) {
      const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.18);
      const tubeGeo = trackGeo(new THREE.TubeGeometry(curve, Math.max(12, pts.length * 8), (trace.width ?? 0.04) * 0.48, 6, false));
      const mesh = new THREE.Mesh(tubeGeo, tMat);
      layers.traces.add(mesh);
      viaCoords.push(trace.points[0], trace.points[trace.points.length - 1]);
    }
  }
  if (viaCoords.length > 0) {
    const vias = new THREE.InstancedMesh(viaGeo, goldMat, viaCoords.length);
    viaCoords.forEach(([x, z], idx) => {
      _dummy.position.set(x, BOARD_H + 0.01, z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      vias.setMatrixAt(idx, _dummy.matrix);
    });
    vias.computeBoundingSphere();
    layers.traces.add(vias);
  }

  // -------------------------------------------------------
  // 5. ELECTRONIC COMPONENTS (Layer: components + heatsink)
  // -------------------------------------------------------
  const addComponentHitBox = (
    comp: PcbComponentSpec,
    targetGroup: THREE.Group,
    centerY: number,
  ) => {
    const [w, h, d] = comp.size;
    const hitGeo = trackGeo(new THREE.BoxGeometry(w + 0.12, h + 0.14, d + 0.12));
    const hitMesh = new THREE.Mesh(hitGeo, hitProxyMat);
    hitMesh.position.set(comp.position[0], centerY, comp.position[1]);
    hitMesh.userData.componentId = comp.id;
    hitMesh.layers.set(1);
    targetGroup.add(hitMesh);
    hitTargets.push(hitMesh);

    const anchor = new THREE.Object3D();
    anchor.position.set(comp.position[0], centerY + h * 0.5 + 0.16, comp.position[1]);
    targetGroup.add(anchor);
    componentAnchors.set(comp.id, anchor);
  };

  for (const comp of profile.components) {
    if (comp.category === 'enclosure') continue;
    const [cx, cz] = comp.position;
    const [w, h, d] = comp.size;

    if (comp.category === 'mcu') {
      const mcuGroup = new THREE.Group();
      mcuGroup.position.set(cx, BOARD_H, cz);

      // Beveled epoxy IC package
      const bodyGeo = trackGeo(createExtrudedPlate(w - 0.18, d - 0.18, h, 0.06, 0.018));
      const bodyMesh = new THREE.Mesh(bodyGeo, epoxyMat);
      bodyMesh.position.y = 0.02;
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      mcuGroup.add(bodyMesh);

      // Laser-etched top cap texture
      const chipTex = trackTex(createChipLabelTexture(profile.boardCode.split('-')[0] || 'MCU', comp.partNumber.split(' ')[0] || 'ARM/ESP', options.maxAnisotropy));
      const capGeo = trackGeo(new THREE.PlaneGeometry(w - 0.28, d - 0.28));
      capGeo.rotateX(-Math.PI / 2);
      const capMat = trackMat(new THREE.MeshStandardMaterial({ map: chipTex, roughness: 0.56, metalness: 0.12 }));
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.y = h + 0.022;
      mcuGroup.add(cap);

      // 64 Instanced gull-wing leads (16 per side)
      const leadGeo = trackGeo(new THREE.BoxGeometry(0.032, 0.045, 0.14));
      const leads = new THREE.InstancedMesh(leadGeo, silverLeadMat, 64);
      let lIdx = 0;
      const span = w - 0.34;
      const edgeOff = (w - 0.12) / 2;
      for (let i = 0; i < 16; i++) {
        const offset = -span / 2 + (i / 15) * span;
        // Front (+Z) & Back (-Z)
        _dummy.position.set(offset, 0.026, edgeOff);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(1);
        _dummy.updateMatrix();
        leads.setMatrixAt(lIdx++, _dummy.matrix);

        _dummy.position.set(offset, 0.026, -edgeOff);
        _dummy.rotation.set(0, 0, 0);
        _dummy.updateMatrix();
        leads.setMatrixAt(lIdx++, _dummy.matrix);

        // Right (+X) & Left (-X)
        _dummy.position.set(edgeOff, 0.026, offset);
        _dummy.rotation.set(0, Math.PI / 2, 0);
        _dummy.updateMatrix();
        leads.setMatrixAt(lIdx++, _dummy.matrix);

        _dummy.position.set(-edgeOff, 0.026, offset);
        _dummy.rotation.set(0, Math.PI / 2, 0);
        _dummy.updateMatrix();
        leads.setMatrixAt(lIdx++, _dummy.matrix);
      }
      leads.computeBoundingSphere();
      mcuGroup.add(leads);

      layers.components.add(mcuGroup);
      addComponentHitBox(comp, layers.components, BOARD_H + h / 2);
    } else if (comp.category === 'heatsink') {
      // Lower MOSFET D2PAK package remains on PCB components layer
      const fetGroup = new THREE.Group();
      fetGroup.position.set(cx, BOARD_H, cz);

      const tabGeo = trackGeo(new THREE.BoxGeometry(0.95, 0.035, 0.85));
      const tab = new THREE.Mesh(tabGeo, brightAluminumMat);
      tab.position.y = 0.02;
      fetGroup.add(tab);

      const fetGeo = trackGeo(createExtrudedPlate(0.68, 0.52, 0.16, 0.04, 0.015));
      const fetMesh = new THREE.Mesh(fetGeo, epoxyMat);
      fetMesh.position.set(0, 0.035, 0.04);
      fetMesh.castShadow = true;
      fetGroup.add(fetMesh);

      const pinGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.04, 0.24));
      for (const px of [-0.22, 0, 0.22]) {
        const p = new THREE.Mesh(pinGeo, silverLeadMat);
        p.position.set(px, 0.03, 0.36);
        fetGroup.add(p);
      }
      layers.components.add(fetGroup);

      // Upper anodized finned heatsink sits in its own exploded layer!
      const sinkGroup = new THREE.Group();
      sinkGroup.position.set(cx, BOARD_H + 0.21, cz);

      const baseGeo = trackGeo(createExtrudedPlate(w, d, 0.1, 0.04, 0.015));
      const sinkBase = new THREE.Mesh(baseGeo, aluminumMat);
      sinkBase.castShadow = true;
      sinkBase.receiveShadow = true;
      sinkGroup.add(sinkBase);

      const finCount = 8;
      const finGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.34, d - 0.06));
      const fins = new THREE.InstancedMesh(finGeo, brightAluminumMat, finCount);
      for (let i = 0; i < finCount; i++) {
        const fx = -((w - 0.18) / 2) + (i / (finCount - 1)) * (w - 0.18);
        _dummy.position.set(fx, 0.26, 0);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(1);
        _dummy.updateMatrix();
        fins.setMatrixAt(i, _dummy.matrix);
      }
      fins.castShadow = true;
      fins.computeBoundingSphere();
      sinkGroup.add(fins);

      layers.heatsink.add(sinkGroup);
      addComponentHitBox(comp, layers.heatsink, BOARD_H + 0.36);
    } else if (comp.category === 'transceiver' || comp.category === 'sensor') {
      const icGroup = new THREE.Group();
      icGroup.position.set(cx, BOARD_H, cz);

      const bodyGeo = trackGeo(createExtrudedPlate(w - 0.1, d - 0.1, h, 0.04, 0.012));
      const body = new THREE.Mesh(bodyGeo, epoxyMat);
      body.position.y = 0.018;
      body.castShadow = true;
      icGroup.add(body);

      const labelTex = trackTex(createChipLabelTexture(comp.designator, comp.partNumber.split(' ')[0] || 'IC', options.maxAnisotropy));
      const capGeo = trackGeo(new THREE.PlaneGeometry(w - 0.16, d - 0.16));
      capGeo.rotateX(-Math.PI / 2);
      const cap = new THREE.Mesh(capGeo, trackMat(new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.54 })));
      cap.position.y = h + 0.02;
      icGroup.add(cap);

      const pinGeo = trackGeo(new THREE.BoxGeometry(0.036, 0.03, 0.1));
      const pins = new THREE.InstancedMesh(pinGeo, silverLeadMat, 8);
      for (let i = 0; i < 4; i++) {
        const px = -((w - 0.24) / 2) + (i / 3) * (w - 0.24);
        _dummy.position.set(px, 0.022, (d - 0.06) / 2);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(1);
        _dummy.updateMatrix();
        pins.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(px, 0.022, -(d - 0.06) / 2);
        _dummy.updateMatrix();
        pins.setMatrixAt(i + 4, _dummy.matrix);
      }
      pins.computeBoundingSphere();
      icGroup.add(pins);

      if (comp.category === 'sensor') {
        // Companion copper-manganin current shunt bar
        const shuntGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.055, 0.12));
        const shunt = new THREE.Mesh(shuntGeo, copperMat);
        shunt.position.set(0, 0.03, d * 0.72);
        icGroup.add(shunt);
      }

      layers.components.add(icGroup);
      addComponentHitBox(comp, layers.components, BOARD_H + h / 2);
    } else if (comp.category === 'connector') {
      const conGroup = new THREE.Group();
      conGroup.position.set(cx, BOARD_H, cz);

      // Outer shrouded automotive housing with open right side look
      const housingGeo = trackGeo(createExtrudedPlate(w, d, h, 0.06, 0.02));
      const housing = new THREE.Mesh(housingGeo, polymerDarkMat);
      housing.castShadow = true;
      housing.receiveShadow = true;
      conGroup.add(housing);

      // Recessed inner cavity shelf
      const innerGeo = trackGeo(new THREE.BoxGeometry(w - 0.18, h * 0.55, d - 0.24));
      const inner = new THREE.Mesh(innerGeo, epoxyMat);
      inner.position.set(0.06, h * 0.45, 0);
      conGroup.add(inner);

      // Retention locking latch bar on top
      const latchGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.08, 0.56));
      const latch = new THREE.Mesh(latchGeo, aluminumMat);
      latch.position.set(-0.08, h + 0.04, 0);
      conGroup.add(latch);

      // 24 gold-plated header pins (2 rows × 12)
      const pinGeo = trackGeo(new THREE.BoxGeometry(0.36, 0.045, 0.045));
      const pinInst = new THREE.InstancedMesh(pinGeo, goldMat, 24);
      let idx = 0;
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 12; col++) {
          const pz = -((d - 0.42) / 2) + (col / 11) * (d - 0.42);
          const py = 0.2 + row * 0.16;
          _dummy.position.set(w / 2 - 0.04, py, pz);
          _dummy.rotation.set(0, 0, 0);
          _dummy.scale.setScalar(1);
          _dummy.updateMatrix();
          pinInst.setMatrixAt(idx++, _dummy.matrix);
        }
      }
      pinInst.computeBoundingSphere();
      conGroup.add(pinInst);

      // Side flange solder brackets
      const flangeGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.24, 0.06));
      for (const side of [-1, 1]) {
        const fl = new THREE.Mesh(flangeGeo, silverLeadMat);
        fl.position.set(-0.1, 0.12, side * (d / 2 + 0.02));
        conGroup.add(fl);
      }

      layers.components.add(conGroup);
      addComponentHitBox(comp, layers.components, BOARD_H + h / 2);
    } else if (comp.category === 'power') {
      const pwrGroup = new THREE.Group();
      pwrGroup.position.set(cx, BOARD_H, cz);

      // Shielded ferrite power inductor (chamfered block + copper band)
      const indGeo = trackGeo(createExtrudedPlate(0.62, 0.62, h, 0.08, 0.022));
      const indMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2a2f3a, roughness: 0.72, metalness: 0.28 }));
      const ind = new THREE.Mesh(indGeo, indMat);
      ind.position.set(-0.1, 0, 0);
      ind.castShadow = true;
      pwrGroup.add(ind);

      const bandGeo = trackGeo(new THREE.BoxGeometry(0.65, 0.08, 0.2));
      const band = new THREE.Mesh(bandGeo, copperMat);
      band.position.set(-0.1, h * 0.42, 0);
      pwrGroup.add(band);

      // Companion buck controller IC
      const regGeo = trackGeo(createExtrudedPlate(0.32, 0.42, 0.12, 0.02, 0.01));
      const reg = new THREE.Mesh(regGeo, epoxyMat);
      reg.position.set(0.36, 0, 0.16);
      pwrGroup.add(reg);

      layers.components.add(pwrGroup);
      addComponentHitBox(comp, layers.components, BOARD_H + h / 2);
    } else if (comp.category === 'diode') {
      const dGroup = new THREE.Group();
      dGroup.position.set(cx, BOARD_H, cz);

      const bodyGeo = trackGeo(createExtrudedPlate(w - 0.14, d, h, 0.02, 0.012));
      const body = new THREE.Mesh(bodyGeo, epoxyMat);
      body.castShadow = true;
      dGroup.add(body);

      const cathodeGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.015, d - 0.04));
      const cathode = new THREE.Mesh(cathodeGeo, silverLeadMat);
      cathode.position.set(w * 0.22, h + 0.004, 0);
      dGroup.add(cathode);

      const tabGeo = trackGeo(new THREE.BoxGeometry(0.12, 0.04, d * 0.56));
      for (const side of [-1, 1]) {
        const t = new THREE.Mesh(tabGeo, silverLeadMat);
        t.position.set(side * (w / 2 - 0.04), 0.02, 0);
        dGroup.add(t);
      }
      layers.components.add(dGroup);
      addComponentHitBox(comp, layers.components, BOARD_H + h / 2);
    } else if (comp.category === 'crystal') {
      const xGroup = new THREE.Group();
      xGroup.position.set(cx, BOARD_H, cz);
      const canGeo = trackGeo(createExtrudedPlate(w, d, h, d * 0.45, 0.02));
      const can = new THREE.Mesh(canGeo, brightAluminumMat);
      can.castShadow = true;
      xGroup.add(can);
      layers.components.add(xGroup);
      addComponentHitBox(comp, layers.components, BOARD_H + h / 2);
    } else if (comp.category === 'capacitor') {
      const capGroup = new THREE.Group();
      capGroup.position.set(cx, BOARD_H, cz);

      // Lathe radial aluminum electrolytic cans
      const lathePts = [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(0.155, 0),
        new THREE.Vector2(0.165, 0.025),
        new THREE.Vector2(0.165, h - 0.05),
        new THREE.Vector2(0.145, h),
        new THREE.Vector2(0, h),
      ];
      const canGeo = trackGeo(new THREE.LatheGeometry(lathePts, 24));
      const baseGeo = trackGeo(new THREE.BoxGeometry(0.36, 0.04, 0.36));

      for (const offX of [-0.21, 0.21]) {
        const base = new THREE.Mesh(baseGeo, polymerDarkMat);
        base.position.set(offX, 0.02, 0);
        capGroup.add(base);

        const can = new THREE.Mesh(canGeo, brightAluminumMat);
        can.position.set(offX, 0.03, 0);
        can.castShadow = true;
        capGroup.add(can);

        const stripeGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.012, 0.26));
        const stripeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e5399, roughness: 0.4 }));
        const stripe = new THREE.Mesh(stripeGeo, stripeMat);
        stripe.position.set(offX - 0.06, h + 0.032, 0);
        capGroup.add(stripe);
      }
      layers.components.add(capGroup);
      addComponentHitBox(comp, layers.components, BOARD_H + h / 2);
    }
  }

  // Static subtle LED indicator bank near bottom-right (zero pulsing!)
  const ledColors = [0x2e8bff, 0x26c281, 0xe5a93d];
  const ledGeo = trackGeo(new THREE.BoxGeometry(0.1, 0.055, 0.065));
  ledColors.forEach((hex, idx) => {
    const ledMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: hex,
        emissive: hex,
        emissiveIntensity: 0.72,
        roughness: 0.2,
      }),
    );
    const led = new THREE.Mesh(ledGeo, ledMat);
    led.position.set(1.75 + idx * 0.22, BOARD_H + 0.03, 1.56);
    layers.components.add(led);
  });

  // Instanced SMD passive components (resistors/capacitors) with subtle color variation
  const smdPositions: Array<[number, number, number]> = [
    [-1.4, 0.25, 0], [-1.4, 0.45, 0], [-1.4, 0.65, 0], [-1.2, -0.78, Math.PI / 2],
    [-1.0, -0.78, Math.PI / 2], [-0.8, -0.78, Math.PI / 2], [-0.6, -0.95, 0],
    [-0.4, -0.95, 0], [-0.2, -0.95, 0], [0.0, -0.95, 0], [0.42, -0.1, Math.PI / 2],
    [0.42, 0.1, Math.PI / 2], [0.42, 0.3, Math.PI / 2], [0.64, 0.0, Math.PI / 2],
    [0.64, 0.22, Math.PI / 2], [1.45, 0.65, 0], [1.65, 0.65, 0], [1.85, 0.65, 0],
    [1.45, 1.15, 0], [1.65, 1.15, 0], [1.65, -1.35, 0], [1.45, -1.35, 0],
    [1.25, -1.35, 0], [0.95, -1.35, 0], [-2.55, 0.25, Math.PI / 2], [-2.55, 0.45, Math.PI / 2],
    [-2.55, 0.65, Math.PI / 2], [-1.45, 1.12, 0], [-1.45, 1.32, 0], [-0.05, 0.85, 0],
    [0.15, 0.85, 0], [0.35, 0.85, 0],
  ];
  const smdGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.048, 0.062));
  const smdMat = trackMat(new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.28 }));
  const smdInst = new THREE.InstancedMesh(smdGeo, smdMat, smdPositions.length);
  const tintPalette = [
    new THREE.Color(0x9a7554), // ceramic MLCC tan
    new THREE.Color(0x28303b), // thick-film resistor dark
    new THREE.Color(0x886246),
    new THREE.Color(0x364252),
  ];
  smdPositions.forEach(([x, z, rotY], i) => {
    _dummy.position.set(x, BOARD_H + 0.025, z);
    _dummy.rotation.set(0, rotY, 0);
    _dummy.scale.setScalar(0.92 + (i % 3) * 0.08);
    _dummy.updateMatrix();
    smdInst.setMatrixAt(i, _dummy.matrix);
    smdInst.setColorAt(i, tintPalette[i % tintPalette.length]);
  });
  smdInst.instanceMatrix.needsUpdate = true;
  if (smdInst.instanceColor) smdInst.instanceColor.needsUpdate = true;
  smdInst.computeBoundingSphere();
  layers.components.add(smdInst);

  // Gold test-point pads (TP1-TP6)
  const tpGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.065, 0.024, 16));
  const tpCoords: Array<[number, number]> = [
    [1.82, 1.3], [1.96, 1.3], [1.82, -1.62], [1.96, -1.62], [-2.75, 1.4], [-2.75, -1.4],
  ];
  const tpInst = new THREE.InstancedMesh(tpGeo, goldMat, tpCoords.length);
  tpCoords.forEach(([x, z], idx) => {
    _dummy.position.set(x, BOARD_H + 0.014, z);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    tpInst.setMatrixAt(idx, _dummy.matrix);
  });
  tpInst.computeBoundingSphere();
  layers.components.add(tpInst);

  // -------------------------------------------------------
  // 6. TRANSLUCENT POLYCARBONATE INSPECTION SHIELD (Layer: shield)
  // -------------------------------------------------------
  const shieldPlateGeo = trackGeo(createExtrudedPlate(BOARD_W + 0.16, BOARD_D + 0.16, 0.065, 0.26, 0.014));
  const shieldGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xaad4ff,
      metalness: 0.05,
      roughness: 0.12,
      transmission: options.isSoftwareGl ? 0 : 0.78,
      thickness: 0.28,
      ior: 1.49,
      transparent: true,
      opacity: options.isSoftwareGl ? 0.14 : 0.42,
      depthWrite: false,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
    }),
  );
  const shieldMesh = new THREE.Mesh(shieldPlateGeo, shieldGlassMat);
  shieldMesh.position.y = BOARD_H + 0.62;
  shieldMesh.renderOrder = 5;
  layers.shield.add(shieldMesh);

  // Clean anodized corner bezel outline on the inspection cover
  const shieldEdges = trackGeo(new THREE.EdgesGeometry(shieldPlateGeo, 28));
  const shieldLineMat = trackMat(
    new THREE.LineBasicMaterial({ color: 0x52a0ff, transparent: true, opacity: 0.35 }),
  );
  const shieldLines = new THREE.LineSegments(shieldEdges, shieldLineMat);
  shieldLines.position.y = BOARD_H + 0.62;
  shieldLines.renderOrder = 6;
  layers.shield.add(shieldLines);

  // -------------------------------------------------------
  // 7. SELECTION MARKER HALO
  // -------------------------------------------------------
  const selectionMarker = new THREE.Group();
  selectionMarker.visible = false;
  const markerFrameGeo = trackGeo(new THREE.BufferGeometry());
  const markerLineMat = trackMat(
    new THREE.LineBasicMaterial({ color: 0x52a0ff, transparent: true, opacity: 0.95 }),
  );
  const markerLoop = new THREE.LineLoop(markerFrameGeo, markerLineMat);
  markerLoop.renderOrder = 10;
  selectionMarker.add(markerLoop);
  root.add(selectionMarker);

  let selectedId: string | null = null;

  const setSelectedComponent = (componentId: string | null) => {
    selectedId = componentId;
    // Highlight linked traces cleanly
    for (const t of traceMaterials) {
      if (componentId && t.linkedComponentId === componentId) {
        t.mat.emissiveIntensity = 1.05;
        t.mat.color.setHex(0x8bc6ff);
      } else {
        t.mat.emissiveIntensity = t.baseEmissive;
        t.mat.color.copy(t.baseColor);
      }
    }

    if (!componentId) {
      selectionMarker.visible = false;
      return;
    }
    const comp = profile.components.find((c) => c.id === componentId);
    if (!comp) {
      selectionMarker.visible = false;
      return;
    }

    const hw = comp.size[0] / 2 + 0.14;
    const hd = comp.size[2] / 2 + 0.14;
    const yBase =
      comp.category === 'enclosure'
        ? -0.02
        : BOARD_H + (comp.category === 'heatsink' ? 0.04 : 0.03);
    const parentLayer =
      comp.category === 'enclosure'
        ? layers.enclosure
        : comp.category === 'heatsink'
          ? layers.heatsink
          : layers.components;

    selectionMarker.removeFromParent();
    parentLayer.add(selectionMarker);

    const verts = new Float32Array([
      -hw, 0, -hd,
      hw, 0, -hd,
      hw, 0, hd,
      -hw, 0, hd,
    ]);
    markerFrameGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    markerFrameGeo.computeBoundingSphere();
    selectionMarker.position.set(comp.position[0], yBase, comp.position[1]);
    markerLineMat.color.set(comp.accentHex || '#52A0FF');
    selectionMarker.visible = true;
  };

  const applyFinish = (finish: SolderMaskFinish) => {
    const theme = getSolderMaskTheme(finish);
    const nextTex = trackTex(createPcbSilkscreenTexture(profile, finish, options.maxAnisotropy));
    const oldTex = silkTex;
    silkTex = nextTex;
    pcbSilkTopMat.map = nextTex;
    pcbSilkTopMat.needsUpdate = true;
    pcbMaskMat.color.setHex(theme.maskHex);
    pcbMaskMat.roughness = theme.maskRoughness;
    pcbSideMat.color.setHex(theme.coreEdgeHex);
    oldTex.dispose();
    const oldIdx = disposablesTex.indexOf(oldTex);
    if (oldIdx !== -1) disposablesTex.splice(oldIdx, 1);
  };

  const dispose = () => {
    disposablesGeo.forEach((g) => g.dispose());
    disposablesMat.forEach((m) => m.dispose());
    disposablesTex.forEach((t) => t.dispose());
  };

  // Start with no selection override unless caller sets one
  void selectedId;

  return {
    root,
    layers,
    hitTargets,
    componentAnchors,
    selectionMarker,
    applyFinish,
    setSelectedComponent,
    dispose,
  };
}
