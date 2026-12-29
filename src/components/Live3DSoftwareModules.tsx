import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronUp,
  Layers,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import {
  SOFTWARE_3D_MODULES,
  computeCalibrationBarHeight,
  computeThermalGlowRatio,
  getSoftware3dModule,
  type SoftwareModuleId,
} from '../lib/software3dModules';

interface Live3DSoftwareModulesProps {
  activeModule: SoftwareModuleId;
  onSelectModule: (id: SoftwareModuleId) => void;
}

const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _barDummy = new THREE.Object3D();
const _barColor = new THREE.Color();

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const Live3DSoftwareModules: React.FC<Live3DSoftwareModulesProps> = ({
  activeModule,
  onSelectModule,
}) => {
  const { isLight } = useTheme();
  const [explodePercent, setExplodePercent] = useState(18);
  const [loadAmps, setLoadAmps] = useState(24);
  const [remapPreset, setRemapPreset] = useState<'stock' | 'stage1' | 'track'>('stage1');
  const [autoRotate, setAutoRotate] = useState(true);
  const [dockOpen, setDockOpen] = useState(true);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const activeModuleRef = useRef<SoftwareModuleId>(activeModule);
  const isLightRef = useRef<boolean>(isLight);
  const targetExplodeRef = useRef<number>(explodePercent / 100);
  const currentExplodeRef = useRef<number>(explodePercent / 100);
  const loadAmpsRef = useRef<number>(loadAmps);
  const remapPresetRef = useRef<'stock' | 'stage1' | 'track'>(remapPreset);
  const autoRotateRef = useRef<boolean>(autoRotate);
  const transitionActiveRef = useRef<boolean>(false);

  const sceneApiRef = useRef<{
    applyModule: (id: SoftwareModuleId, glideCamera: boolean) => void;
    applyTheme: (light: boolean) => void;
    applyRemapBars: (preset: 'stock' | 'stage1' | 'track') => void;
    resetView: () => void;
    requestRender: () => void;
  } | null>(null);

  const activeSpec = useMemo(() => getSoftware3dModule(activeModule), [activeModule]);

  useEffect(() => {
    activeModuleRef.current = activeModule;
    sceneApiRef.current?.applyModule(activeModule, true);
  }, [activeModule]);

  useEffect(() => {
    isLightRef.current = isLight;
    sceneApiRef.current?.applyTheme(isLight);
  }, [isLight]);

  useEffect(() => {
    targetExplodeRef.current = explodePercent / 100;
    sceneApiRef.current?.requestRender();
  }, [explodePercent]);

  useEffect(() => {
    loadAmpsRef.current = loadAmps;
    sceneApiRef.current?.requestRender();
  }, [loadAmps]);

  useEffect(() => {
    remapPresetRef.current = remapPreset;
    sceneApiRef.current?.applyRemapBars(remapPreset);
  }, [remapPreset]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
    sceneApiRef.current?.requestRender();
  }, [autoRotate]);

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;
    setWebglError(null);

    const isSoftwareGl = detectSoftwareGl();
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('Interactive 3D rendering is unavailable in this browser environment.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('aria-label', 'RAMTi Live 3D Software Modules viewport');

    const initW = Math.max(mountEl.clientWidth, 320);
    const initH = Math.max(mountEl.clientHeight, 320);
    renderer.setSize(initW, initH);
    mountEl.innerHTML = '';
    mountEl.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    const initialBgHex = isLightRef.current ? 0xe9e6de : 0x090b0f;
    scene.background = new THREE.Color(initialBgHex);
    scene.fog = new THREE.FogExp2(initialBgHex, 0.032);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const initPose = getSoftware3dModule(activeModuleRef.current);
    const camera = new THREE.PerspectiveCamera(36, initW / initH, 0.1, 80);
    camera.position.set(...initPose.cameraPosition);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...initPose.cameraTarget);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 3.2;
    controls.maxDistance = 14;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.update();

    // 3-point warm/cool studio rig
    const hemiLight = new THREE.HemisphereLight(0xaad0ff, 0x202226, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.25);
    keyLight.position.set(5.8, 8.8, 5.4);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 22;
    keyLight.shadow.camera.left = -5;
    keyLight.shadow.camera.right = 5;
    keyLight.shadow.camera.top = 5;
    keyLight.shadow.camera.bottom = -5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x69a9ff, 1.0);
    rimLight.position.set(-6.5, 4.2, -5.8);
    scene.add(rimLight);

    // Workbench reference grid + subtle radial floor disc
    const gridLight = new THREE.GridHelper(22, 22, 0xbdb9ae, 0xd8d5cb);
    const gridDark = new THREE.GridHelper(22, 22, 0x263245, 0x151c27);
    gridLight.position.y = -0.78;
    gridDark.position.y = -0.78;
    gridLight.visible = isLightRef.current;
    gridDark.visible = !isLightRef.current;
    scene.add(gridLight, gridDark);

    // Track disposable resources cleanly
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geos.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      mats.push(m);
      return m;
    };

    const metalDarkMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x28303b, metalness: 0.88, roughness: 0.28 }),
    );
    const metalBrightMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xa2b1c4, metalness: 0.92, roughness: 0.2 }),
    );
    const goldMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xdab254, metalness: 0.95, roughness: 0.18 }),
    );
    const copperMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xc27742, metalness: 0.9, roughness: 0.26 }),
    );
    const epoxyMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x141820, metalness: 0.08, roughness: 0.72 }),
    );
    const pcbEmeraldMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x114232, metalness: 0.18, roughness: 0.45 }),
    );
    const pcbBlueMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x132f58, metalness: 0.18, roughness: 0.42 }),
    );
    const glassMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xbfe0ff,
        metalness: 0.05,
        roughness: 0.12,
        transparent: true,
        opacity: isSoftwareGl ? 0.22 : 0.36,
        depthWrite: false,
        clearcoat: 1.0,
      }),
    );

    const moduleGroups: Record<SoftwareModuleId, THREE.Group> = {
      'ael-pro': new THREE.Group(),
      'ra-remap': new THREE.Group(),
      autosync: new THREE.Group(),
      'fuse-lab': new THREE.Group(),
    };

    // ---------------------------------------------------------
    // MODULE 1: Auto Electric Lab Pro Remastered (3D Bench Rig)
    // ---------------------------------------------------------
    const aelRoot = moduleGroups['ael-pro'];
    const aelChassis = new THREE.Group();
    const aelBoard = new THREE.Group();
    const aelSinkLayer = new THREE.Group();
    const aelShieldLayer = new THREE.Group();
    aelRoot.add(aelChassis, aelBoard, aelSinkLayer, aelShieldLayer);

    const basePlateGeo = trackGeo(new THREE.BoxGeometry(5.2, 0.26, 3.4));
    const aelBase = new THREE.Mesh(basePlateGeo, metalDarkMat);
    aelBase.position.y = -0.34;
    aelBase.castShadow = true;
    aelBase.receiveShadow = true;
    aelChassis.add(aelBase);

    const fr4Geo = trackGeo(new THREE.BoxGeometry(4.8, 0.12, 3.0));
    const aelPcb = new THREE.Mesh(fr4Geo, pcbEmeraldMat);
    aelPcb.position.y = 0;
    aelPcb.castShadow = true;
    aelPcb.receiveShadow = true;
    aelBoard.add(aelPcb);

    // 23-pin bench harness connector
    const headerGeo = trackGeo(new THREE.BoxGeometry(0.7, 0.42, 2.1));
    const headerMesh = new THREE.Mesh(headerGeo, epoxyMat);
    headerMesh.position.set(1.75, 0.27, 0);
    headerMesh.castShadow = true;
    aelBoard.add(headerMesh);

    const pinGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.045, 0.045));
    const pinInst = new THREE.InstancedMesh(pinGeo, goldMat, 23);
    for (let i = 0; i < 23; i++) {
      const row = i % 2;
      const col = Math.floor(i / 2);
      _barDummy.position.set(1.98, 0.2 + row * 0.14, -0.82 + col * 0.15);
      _barDummy.rotation.set(0, 0, 0);
      _barDummy.scale.setScalar(1);
      _barDummy.updateMatrix();
      pinInst.setMatrixAt(i, _barDummy.matrix);
    }
    pinInst.computeBoundingSphere();
    aelBoard.add(pinInst);

    // Central MCU + MOSFET thermal rail
    const mcuGeo = trackGeo(new THREE.BoxGeometry(1.05, 0.16, 1.05));
    const mcuMesh = new THREE.Mesh(mcuGeo, epoxyMat);
    mcuMesh.position.set(-0.2, 0.14, 0);
    mcuMesh.castShadow = true;
    aelBoard.add(mcuMesh);

    const fetBodyGeo = trackGeo(new THREE.BoxGeometry(1.1, 0.16, 0.9));
    const fetMesh = new THREE.Mesh(fetBodyGeo, epoxyMat);
    fetMesh.position.set(-1.55, 0.14, -0.35);
    aelBoard.add(fetMesh);

    const thermalSinkMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x9aa9bd,
        emissive: 0xc8371e,
        emissiveIntensity: 0.2,
        metalness: 0.85,
        roughness: 0.25,
      }),
    );
    const finPlateGeo = trackGeo(new THREE.BoxGeometry(1.2, 0.1, 1.0));
    const finPlate = new THREE.Mesh(finPlateGeo, thermalSinkMat);
    finPlate.position.set(-1.55, 0.34, -0.35);
    aelSinkLayer.add(finPlate);

    const finBladeGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.38, 0.95));
    const finInst = new THREE.InstancedMesh(finBladeGeo, thermalSinkMat, 7);
    for (let i = 0; i < 7; i++) {
      _barDummy.position.set(-2.05 + i * 0.165, 0.56, -0.35);
      _barDummy.rotation.set(0, 0, 0);
      _barDummy.scale.setScalar(1);
      _barDummy.updateMatrix();
      finInst.setMatrixAt(i, _barDummy.matrix);
    }
    finInst.computeBoundingSphere();
    aelSinkLayer.add(finInst);

    const shieldGeo = trackGeo(new THREE.BoxGeometry(5.0, 0.05, 3.2));
    const shieldMesh = new THREE.Mesh(shieldGeo, glassMat);
    shieldMesh.position.y = 0.88;
    shieldMesh.renderOrder = 4;
    aelShieldLayer.add(shieldMesh);

    // ---------------------------------------------------------
    // MODULE 2: RA MTI Remap (3D Ignition & Boost Surface Matrix)
    // ---------------------------------------------------------
    const remapRoot = moduleGroups['ra-remap'];
    const remapPlaten = new THREE.Mesh(basePlateGeo, metalDarkMat);
    remapPlaten.position.y = -0.34;
    remapPlaten.receiveShadow = true;
    remapRoot.add(remapPlaten);

    const wellGeo = trackGeo(new THREE.BoxGeometry(4.4, 0.1, 3.0));
    const remapWell = new THREE.Mesh(wellGeo, pcbBlueMat);
    remapWell.position.y = -0.14;
    remapRoot.add(remapWell);

    const barUnitGeo = trackGeo(new THREE.BoxGeometry(0.36, 1, 0.32));
    barUnitGeo.translate(0, 0.5, 0); // bottom-pivot
    const barMat = trackMat(
      new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0.55 }),
    );
    const remapBars = new THREE.InstancedMesh(barUnitGeo, barMat, 64);
    remapBars.castShadow = !isSoftwareGl;
    remapRoot.add(remapBars);

    // Floating SHA-256 checksum guard ring
    const guardRingGeo = trackGeo(new THREE.TorusGeometry(0.7, 0.045, 16, 48));
    const guardRing = new THREE.Mesh(guardRingGeo, goldMat);
    guardRing.position.set(0, 2.05, 0);
    guardRing.rotation.x = Math.PI / 2;
    remapRoot.add(guardRing);

    const guardCoreGeo = trackGeo(new THREE.OctahedronGeometry(0.28, 0));
    const guardCore = new THREE.Mesh(guardCoreGeo, glassMat);
    guardCore.position.set(0, 2.05, 0);
    remapRoot.add(guardCore);

    const applyRemapBars = (preset: 'stock' | 'stage1' | 'track') => {
      let idx = 0;
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const h = computeCalibrationBarHeight(r, c, preset);
          const x = -1.75 + c * 0.5;
          const z = -1.15 + r * 0.33;
          _barDummy.position.set(x, -0.08, z);
          _barDummy.rotation.set(0, 0, 0);
          _barDummy.scale.set(1, h, 1);
          _barDummy.updateMatrix();
          remapBars.setMatrixAt(idx, _barDummy.matrix);

          const t = Math.max(0, Math.min(1, (h - 0.3) / 1.7));
          if (t < 0.5) {
            _barColor.setHex(0x2e8bff).lerp(new THREE.Color(0xe5a93c), t * 2);
          } else {
            _barColor.setHex(0xe5a93c).lerp(new THREE.Color(0xc8371e), (t - 0.5) * 2);
          }
          remapBars.setColorAt(idx, _barColor);
          idx++;
        }
      }
      remapBars.instanceMatrix.needsUpdate = true;
      if (remapBars.instanceColor) remapBars.instanceColor.needsUpdate = true;
      remapBars.computeBoundingSphere();
    };
    applyRemapBars(remapPresetRef.current);

    // ---------------------------------------------------------
    // MODULE 3: AutoSync Telemetry (CAN-FD Ring & OBD-II Bridge)
    // ---------------------------------------------------------
    const syncRoot = moduleGroups.autosync;
    const dongleHousing = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(3.8, 0.42, 2.4)),
      metalDarkMat,
    );
    dongleHousing.position.y = -0.1;
    dongleHousing.castShadow = true;
    syncRoot.add(dongleHousing);

    const obdSocket = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.1, 0.56, 1.55)),
      epoxyMat,
    );
    obdSocket.position.set(2.05, 0.04, 0);
    syncRoot.add(obdSocket);

    const obdPins = new THREE.InstancedMesh(pinGeo, goldMat, 16);
    for (let i = 0; i < 16; i++) {
      const row = i % 2;
      const col = Math.floor(i / 2);
      _barDummy.position.set(2.58, -0.02 + row * 0.18, -0.52 + col * 0.15);
      _barDummy.rotation.set(0, 0, 0);
      _barDummy.scale.setScalar(1);
      _barDummy.updateMatrix();
      obdPins.setMatrixAt(i, _barDummy.matrix);
    }
    obdPins.computeBoundingSphere();
    syncRoot.add(obdPins);

    const canRingMatA = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x15a374,
        emissive: 0x15a374,
        emissiveIntensity: 0.45,
        metalness: 0.65,
        roughness: 0.25,
      }),
    );
    const canRingMatB = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x52a0ff,
        emissive: 0x2e8bff,
        emissiveIntensity: 0.35,
        metalness: 0.65,
        roughness: 0.25,
      }),
    );
    const outerBusRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.75, 0.042, 16, 64)),
      canRingMatA,
    );
    outerBusRing.position.set(-0.2, 0.85, 0);
    outerBusRing.rotation.x = Math.PI / 2.25;
    syncRoot.add(outerBusRing);

    const innerBusRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.22, 0.036, 16, 56)),
      canRingMatB,
    );
    innerBusRing.position.set(-0.2, 0.85, 0);
    innerBusRing.rotation.x = -Math.PI / 2.8;
    syncRoot.add(innerBusRing);

    const coreSoc = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.48, 0.48, 0.28, 8)),
      metalBrightMat,
    );
    coreSoc.position.set(-0.2, 0.85, 0);
    syncRoot.add(coreSoc);

    const nodeGeo = trackGeo(new THREE.SphereGeometry(0.09, 14, 14));
    const canPacketNodeA = new THREE.Mesh(nodeGeo, goldMat);
    const canPacketNodeB = new THREE.Mesh(nodeGeo, canRingMatB);
    syncRoot.add(canPacketNodeA, canPacketNodeB);

    // ---------------------------------------------------------
    // MODULE 4: Fuse Lab — Live ECU Reading & Editing Rig
    // ---------------------------------------------------------
    const fuseRoot = moduleGroups['fuse-lab'];
    const fuseBaseLayer = new THREE.Group();
    const fuseBoardLayer = new THREE.Group();
    const fuseCapsLayer = new THREE.Group();
    fuseRoot.add(fuseBaseLayer, fuseBoardLayer, fuseCapsLayer);

    const fuseCarrier = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(5.4, 0.28, 3.6)),
      metalDarkMat,
    );
    fuseCarrier.position.y = -0.32;
    fuseCarrier.receiveShadow = true;
    fuseBaseLayer.add(fuseCarrier);

    const fusePcb = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(5.0, 0.12, 3.2)),
      pcbBlueMat,
    );
    fuseBoardLayer.add(fusePcb);

    // Main ECU Target Housing (Bosch MEVD17 / Magneti Marelli Dual Unit)
    const ecuHousing = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.15, 0.46, 2.35)),
      metalBrightMat,
    );
    ecuHousing.position.set(-1.15, 0.29, 0);
    ecuHousing.castShadow = true;
    fuseBoardLayer.add(ecuHousing);

    // Cooling ribs on ECU body
    const ribGeo = trackGeo(new THREE.BoxGeometry(1.9, 0.08, 0.1));
    const ribInst = new THREE.InstancedMesh(ribGeo, metalDarkMat, 6);
    for (let i = 0; i < 6; i++) {
      _barDummy.position.set(-1.15, 0.56, -0.82 + i * 0.33);
      _barDummy.rotation.set(0, 0, 0);
      _barDummy.scale.setScalar(1);
      _barDummy.updateMatrix();
      ribInst.setMatrixAt(i, _barDummy.matrix);
    }
    ribInst.computeBoundingSphere();
    fuseBoardLayer.add(ribInst);

    // Keyed 24-pin harness connector between ECU & Fuse Rail
    const fuseLoom = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.45, 0.36, 1.85)),
      epoxyMat,
    );
    fuseLoom.position.set(0.18, 0.24, 0);
    fuseBoardLayer.add(fuseLoom);

    // 6 Automotive Blade Fuses (Red 10A, Blue 15A, Yellow 20A, Clear 25A, Green 30A, Amber 40A)
    const fusePalette = [0xc8371e, 0x2e8bff, 0xe5a93c, 0xd8e0eb, 0x15a374, 0xd97706];
    const fuseBodyGeo = trackGeo(new THREE.BoxGeometry(0.36, 0.44, 0.62));
    const fuseLegGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.22, 0.16));

    const copperLegs = new THREE.InstancedMesh(fuseLegGeo, copperMat, 12);
    for (let i = 0; i < 6; i++) {
      const fz = -1.05 + i * 0.42;
      _barDummy.position.set(1.22, 0.16, fz);
      _barDummy.rotation.set(0, 0, 0);
      _barDummy.scale.setScalar(1);
      _barDummy.updateMatrix();
      copperLegs.setMatrixAt(i * 2, _barDummy.matrix);

      _barDummy.position.set(1.48, 0.16, fz);
      _barDummy.updateMatrix();
      copperLegs.setMatrixAt(i * 2 + 1, _barDummy.matrix);

      const capMat = trackMat(
        new THREE.MeshPhysicalMaterial({
          color: fusePalette[i],
          roughness: 0.2,
          metalness: 0.1,
          transparent: true,
          opacity: 0.85,
        }),
      );
      const cap = new THREE.Mesh(fuseBodyGeo, capMat);
      cap.position.set(1.35, 0.42, fz);
      cap.castShadow = !isSoftwareGl;
      fuseCapsLayer.add(cap);
    }
    copperLegs.computeBoundingSphere();
    fuseBoardLayer.add(copperLegs);

    // EEPROM live probe scan beam bar over the ECU / fuse bridge
    const probeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe5a93c,
        emissive: 0xe5a93c,
        emissiveIntensity: 0.75,
        roughness: 0.2,
      }),
    );
    const eepromProbeBar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.06, 0.05, 2.55)),
      probeMat,
    );
    eepromProbeBar.position.set(0.65, 0.74, 0);
    fuseCapsLayer.add(eepromProbeBar);

    Object.entries(moduleGroups).forEach(([id, grp]) => {
      grp.visible = id === activeModuleRef.current;
      scene.add(grp);
    });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let disposed = false;
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTs = performance.now();

    const applyExplodeState = (factor: number) => {
      aelChassis.position.y = -0.35 * factor;
      aelSinkLayer.position.y = 0.55 * factor;
      aelShieldLayer.position.y = 1.05 * factor;

      fuseBaseLayer.position.y = -0.35 * factor;
      fuseCapsLayer.position.y = 0.68 * factor;

      remapPlaten.position.y = -0.34 - 0.35 * factor;
      guardRing.position.y = 2.05 + 0.45 * factor;
      guardCore.position.y = 2.05 + 0.45 * factor;
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const hasFence = typeof gl.fenceSync === 'function';
      if (!hasFence) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const st = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    };

    const stepScene = (now: number) => {
      const delta = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const t = now * 0.001;

      // Exploded layers glide smoothly
      if (Math.abs(targetExplodeRef.current - currentExplodeRef.current) > 0.001) {
        currentExplodeRef.current = THREE.MathUtils.damp(
          currentExplodeRef.current,
          targetExplodeRef.current,
          7,
          delta,
        );
        applyExplodeState(currentExplodeRef.current);
      }

      // Thermal glow on Lab Pro MOSFET rail
      const glow = computeThermalGlowRatio(loadAmpsRef.current);
      thermalSinkMat.emissiveIntensity = 0.08 + glow * 0.95;

      // Scripted camera glide when user picks another module or clicks Reset
      if (transitionActiveRef.current) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoalPos.x, 6.5, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoalPos.y, 6.5, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoalPos.z, 6.5, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _camGoalTarget.x, 6.5, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _camGoalTarget.y, 6.5, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _camGoalTarget.z, 6.5, delta);

        const dist =
          camera.position.distanceTo(_camGoalPos) + controls.target.distanceTo(_camGoalTarget);
        if (dist < 0.025) {
          camera.position.copy(_camGoalPos);
          controls.target.copy(_camGoalTarget);
          transitionActiveRef.current = false;
        }
      }

      // Subtle living mechanical motion across active module
      if (!prefersReducedMotion && autoRotateRef.current) {
        const activeGrp = moduleGroups[activeModuleRef.current];
        activeGrp.rotation.y += delta * 0.24;

        guardRing.rotation.z = t * 0.65;
        guardCore.rotation.y = t * 0.9;

        outerBusRing.rotation.z = t * 0.8;
        innerBusRing.rotation.y = -t * 1.05;
        coreSoc.rotation.y = t * 0.45;
        canPacketNodeA.position.set(
          -0.2 + Math.cos(t * 1.7) * 1.75,
          0.85 + Math.sin(t * 1.7) * 0.35,
          Math.sin(t * 1.7) * 1.75,
        );
        canPacketNodeB.position.set(
          -0.2 + Math.cos(-t * 2.2) * 1.22,
          0.85 + Math.sin(-t * 2.2) * 0.42,
          Math.sin(-t * 2.2) * 1.22,
        );

        eepromProbeBar.position.x = 0.2 + Math.sin(t * 1.4) * 1.35;
      }

      controls.update();
      renderer.render(scene, camera);
    };

    const isAnimatingContinuously = !prefersReducedMotion;

    const requestRender = () => {
      if (disposed) return;
      if (isAnimatingContinuously && !isSoftwareGl) return; // Continuous rAF loop already renders
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        if (disposed) return;
        renderDirty = false;
        stepScene(now);
        const done = () => {
          renderBusy = false;
          if (!disposed && renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    const tickLoop = (now: number) => {
      if (disposed) return;
      stepScene(now);
      if (isSoftwareGl) {
        if (autoRotateRef.current && !prefersReducedMotion) {
          afterDraw(() => {
            if (!disposed) frameId = requestAnimationFrame(tickLoop);
          });
        }
      } else {
        frameId = requestAnimationFrame(tickLoop);
      }
    };

    const onControlStart = () => {
      transitionActiveRef.current = false;
    };
    const onControlChange = () => {
      if (isSoftwareGl || prefersReducedMotion) requestRender();
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(mountEl.clientWidth, 280);
      const h = Math.max(mountEl.clientHeight, 260);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(mountEl);

    sceneApiRef.current = {
      requestRender,
      applyModule: (id: SoftwareModuleId, glideCamera: boolean) => {
        Object.entries(moduleGroups).forEach(([key, grp]) => {
          grp.visible = key === id;
        });
        const spec = getSoftware3dModule(id);
        _camGoalPos.set(...spec.cameraPosition);
        _camGoalTarget.set(...spec.cameraTarget);
        if (!glideCamera || isSoftwareGl) {
          camera.position.copy(_camGoalPos);
          controls.target.copy(_camGoalTarget);
          transitionActiveRef.current = false;
        } else {
          transitionActiveRef.current = true;
        }
        requestRender();
      },
      applyTheme: (light: boolean) => {
        const bgHex = light ? 0xe9e6de : 0x090b0f;
        scene.background = new THREE.Color(bgHex);
        scene.fog = new THREE.FogExp2(bgHex, 0.032);
        gridLight.visible = light;
        gridDark.visible = !light;
        requestRender();
      },
      applyRemapBars: (preset: 'stock' | 'stage1' | 'track') => {
        applyRemapBars(preset);
        requestRender();
      },
      resetView: () => {
        const spec = getSoftware3dModule(activeModuleRef.current);
        moduleGroups[activeModuleRef.current].rotation.y = 0;
        _camGoalPos.set(...spec.cameraPosition);
        _camGoalTarget.set(...spec.cameraTarget);
        if (isSoftwareGl) {
          camera.position.copy(_camGoalPos);
          controls.target.copy(_camGoalTarget);
          transitionActiveRef.current = false;
        } else {
          transitionActiveRef.current = true;
        }
        requestRender();
      },
    };

    applyExplodeState(currentExplodeRef.current);
    if (isSoftwareGl) {
      // Initial crisp on-demand frame without saturating SwiftShader CPU loop
      requestRender();
    } else if (prefersReducedMotion) {
      requestRender();
    } else {
      frameId = requestAnimationFrame(tickLoop);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      envTarget.dispose();
      renderer.dispose();
      sceneApiRef.current = null;
      if (renderer.domElement.parentNode === mountEl) {
        mountEl.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <section
      id="modules-3d"
      data-testid="live-3d-modules-section"
      className="scroll-mt-16 py-24 sm:py-32 px-5 sm:px-10 rule-t rule-b"
      style={{ backgroundColor: 'var(--bg-alt)', color: 'var(--ink)' }}
    >
      <div className="max-w-[1440px] mx-auto space-y-10">
        {/* Editorial Heading + Module Tabs */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 rule-b">
          <div className="max-w-2xl">
            <div className="text-[12px] font-mono mb-2" style={{ color: 'var(--ink-subtle)' }}>
              Interactive Hardware &amp; Software Twin
            </div>
            <h2 className="font-display text-3xl sm:text-5xl font-medium tracking-[-0.03em]">
              Live 3D Software Modules
            </h2>
            <p className="text-[15px] mt-3 leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
              Orbit, explode, and inspect live 3D mechanical and algorithmic representations across all four core RAMTi platforms.
            </p>
          </div>

          <div
            className="flex flex-wrap gap-2"
            role="tablist"
            aria-label="Select 3D software module"
          >
            {SOFTWARE_3D_MODULES.map((mod) => {
              const active = mod.id === activeModule;
              return (
                <button
                  key={mod.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onSelectModule(mod.id)}
                  data-testid={`module-3d-tab-${mod.id}`}
                  className="px-3.5 py-2 text-[12px] font-medium border transition-colors whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: active ? 'var(--ink)' : 'var(--bg)',
                    color: active ? 'var(--bg-alt)' : 'var(--ink)',
                    borderColor: active ? 'var(--ink)' : 'var(--rule-strong)',
                  }}
                >
                  {mod.indexLabel} · {mod.shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        {/* Full-Width 3D Canvas Stage + Collapsible Bottom Dock */}
        <div
          className="relative h-[440px] sm:h-[520px] lg:h-[560px] w-full overflow-hidden border"
          style={{
            borderColor: 'var(--rule-strong)',
            backgroundColor: isLight ? '#e9e6de' : '#090b0f',
          }}
        >
          <div
            ref={canvasMountRef}
            className="h-full w-full touch-none"
            data-testid="live-3d-canvas-mount"
          />

          {(webglError || contextLost) && (
            <div
              className="absolute inset-0 flex items-center justify-center p-6"
              style={{ backgroundColor: isLight ? '#e9e6de' : '#090b0f' }}
            >
              <div
                className="max-w-md text-center p-6 border space-y-2"
                style={{ backgroundColor: 'var(--bg-alt)', borderColor: 'var(--rule)' }}
              >
                <div className="text-sm font-medium">{activeSpec.name}</div>
                <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                  {webglError || 'Restoring WebGL 3D context...'}
                </p>
              </div>
            </div>
          )}

          {/* Minimal top-left solid HUD identity readout (no backdrop-filter over WebGL) */}
          <div
            className="pointer-events-none absolute top-4 left-4 px-3.5 py-2 border"
            style={{
              backgroundColor: isLight ? 'rgba(255,255,255,0.94)' : 'rgba(14,16,22,0.94)',
              borderColor: 'var(--rule-strong)',
              color: 'var(--ink)',
            }}
          >
            <div className="text-[11px] font-mono tabular">
              {activeSpec.indexLabel} · {activeSpec.name}
            </div>
            <div className="text-[11px] mt-0.5" style={{ color: 'var(--ink-muted)' }}>
              Drag to orbit · Scroll to zoom
            </div>
          </div>

          {/* Collapsible Bottom Control Dock (Cinema / Zen mode) */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 w-[min(900px,calc(100%-24px))] flex flex-col items-center z-20">
            <button
              type="button"
              onClick={() => setDockOpen((prev) => !prev)}
              aria-expanded={dockOpen}
              className="mb-1 inline-flex items-center gap-1.5 border px-3 py-1 text-[11px] font-medium whitespace-nowrap transition-colors"
              style={{
                backgroundColor: isLight ? 'rgba(255,255,255,0.95)' : 'rgba(14,16,22,0.95)',
                borderColor: 'var(--rule-strong)',
                color: 'var(--ink)',
              }}
            >
              {dockOpen ? (
                <>
                  <ChevronDown className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                  <span>Hide Controls</span>
                </>
              ) : (
                <>
                  <ChevronUp className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                  <span>Show Controls</span>
                </>
              )}
            </button>

            {dockOpen && (
              <div
                className="w-full border px-4 py-3 flex flex-wrap items-center justify-between gap-4"
                style={{
                  backgroundColor: isLight ? 'rgba(255,255,255,0.96)' : 'rgba(14,16,22,0.95)',
                  borderColor: 'var(--rule-strong)',
                  color: 'var(--ink)',
                }}
              >
                {/* Layer Explode Depth */}
                <div className="flex items-center gap-2.5 min-w-[170px]">
                  <Layers className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                  <label htmlFor="mod3d-explode" className="text-[11px] font-medium whitespace-nowrap">
                    Explode
                  </label>
                  <input
                    id="mod3d-explode"
                    type="range"
                    min={0}
                    max={100}
                    value={explodePercent}
                    onChange={(e) => setExplodePercent(Number(e.target.value))}
                    className="w-24 accent-[var(--accent)] cursor-pointer"
                  />
                  <span className="font-mono text-[11px] tabular w-8 text-right">
                    {explodePercent}%
                  </span>
                </div>

                {/* Context-Aware Module Control */}
                {activeModule === 'ael-pro' && (
                  <div className="flex items-center gap-2.5">
                    <label htmlFor="mod3d-amps" className="text-[11px] font-medium whitespace-nowrap">
                      MOSFET Load
                    </label>
                    <input
                      id="mod3d-amps"
                      type="range"
                      min={5}
                      max={45}
                      value={loadAmps}
                      onChange={(e) => setLoadAmps(Number(e.target.value))}
                      className="w-24 accent-[var(--accent)] cursor-pointer"
                    />
                    <span className="font-mono text-[11px] tabular w-9 text-right">
                      {loadAmps} A
                    </span>
                  </div>
                )}

                {activeModule === 'ra-remap' && (
                  <div className="flex items-center gap-1" role="group" aria-label="Calibration map preset">
                    {(['stock', 'stage1', 'track'] as const).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setRemapPreset(preset)}
                        className="px-2.5 py-1 text-[11px] font-medium border whitespace-nowrap"
                        style={{
                          backgroundColor: remapPreset === preset ? 'var(--accent)' : 'transparent',
                          color: remapPreset === preset ? '#ffffff' : 'var(--ink-muted)',
                          borderColor: remapPreset === preset ? 'var(--accent)' : 'var(--rule-strong)',
                        }}
                      >
                        {preset === 'stock' ? 'OEM Stock' : preset === 'stage1' ? 'Stage 1' : 'Track Map'}
                      </button>
                    ))}
                  </div>
                )}

                {/* Playback & Reset */}
                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setAutoRotate((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap"
                    style={{ borderColor: 'var(--rule-strong)' }}
                  >
                    {autoRotate ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                    <span>{autoRotate ? 'Pause' : 'Orbit'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExplodePercent(18);
                      sceneApiRef.current?.resetView();
                    }}
                    className="inline-flex items-center gap-1.5 border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap"
                    style={{ borderColor: 'var(--rule-strong)' }}
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Specification & Highlights Strip Below Viewport */}
        <div className="grid lg:grid-cols-12 gap-8 pt-4">
          <div className="lg:col-span-6 space-y-2">
            <div className="text-[12px] font-mono" style={{ color: 'var(--accent)' }}>
              {activeSpec.subtitle}
            </div>
            <h3 className="font-display text-2xl font-medium tracking-[-0.02em]">
              {activeSpec.name}
            </h3>
            <p className="text-[14px] leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
              {activeSpec.tagline}
            </p>
          </div>
          <div className="lg:col-span-6 grid sm:grid-cols-3 gap-6 border-t lg:border-t-0 lg:border-l border-[var(--rule)] pt-6 lg:pt-0 lg:pl-8">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider" style={{ color: 'var(--ink-subtle)' }}>
                {activeSpec.primaryMetricLabel}
              </div>
              <div className="font-display text-2xl font-medium tabular mt-1">
                {activeSpec.primaryMetricValue}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider" style={{ color: 'var(--ink-subtle)' }}>
                {activeSpec.secondaryMetricLabel}
              </div>
              <div className="font-display text-2xl font-medium tabular mt-1">
                {activeSpec.secondaryMetricValue}
              </div>
            </div>
            <ul className="space-y-1.5 text-[12px]" style={{ color: 'var(--ink-muted)' }}>
              {activeSpec.highlights.map((item) => (
                <li key={item}>· {item}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
};
