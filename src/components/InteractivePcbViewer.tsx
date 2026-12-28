import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Layers,
  MapPin,
  RotateCcw,
} from 'lucide-react';
import {
  CAMERA_PRESET_ORDER,
  CAMERA_PRESETS,
  computeExplodedLayerOffsets,
  findComponentById,
  getNextComponentId,
  getPcbProfileForProject,
  SOLDER_MASK_THEMES,
  type HardwareViewPreset,
  type SolderMaskFinish,
} from '../lib/pcbAssemblies';
import {
  buildPcbAssembly,
  createContactShadowTexture,
  type BuiltPcbAssembly,
} from '../lib/pcbSceneBuilder';

interface InteractivePcbViewerProps {
  slug: string;
  title: string;
  categoryName: string;
}

interface ProjectedPin {
  id: string;
  designator: string;
  x: number;
  y: number;
  visible: boolean;
}

// Module-scope reusable math helpers (zero GC in render loop)
const _projVec = new THREE.Vector3();
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _pointerNdc = new THREE.Vector2();

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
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

export const InteractivePcbViewer: React.FC<InteractivePcbViewerProps> = ({
  slug,
  title,
  categoryName,
}) => {
  const profile = useMemo(
    () => getPcbProfileForProject(slug, title, categoryName),
    [slug, title, categoryName],
  );

  const [selectedId, setSelectedId] = useState<string>('u1-mcu');
  const [explodePercent, setExplodePercent] = useState<number>(0);
  const [finish, setFinish] = useState<SolderMaskFinish>(profile.defaultFinish);
  const [activePreset, setActivePreset] = useState<HardwareViewPreset>('iso');
  const [showPins, setShowPins] = useState<boolean>(false);
  const [dockOpen, setDockOpen] = useState<boolean>(true);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [projectedPins, setProjectedPins] = useState<ProjectedPin[]>([]);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const viewerSectionRef = useRef<HTMLElement | null>(null);

  // Sync mutable React state into refs so the WebGL lifecycle stays rock-solid
  const targetExplodeRef = useRef(0);
  const currentExplodeRef = useRef(0);
  const finishRef = useRef<SolderMaskFinish>(profile.defaultFinish);
  const selectedIdRef = useRef<string | null>('u1-mcu');
  const showPinsRef = useRef(false);
  const transitionActiveRef = useRef(false);
  const sceneApiRef = useRef<{
    requestRender: () => void;
    applyFinish: (f: SolderMaskFinish) => void;
    applySelection: (id: string | null) => void;
    flyToPreset: (preset: HardwareViewPreset) => void;
    focusComponent: (id: string) => void;
    resetView: () => void;
  } | null>(null);

  // Reset UI controls cleanly if user navigates to another project slug
  useEffect(() => {
    setFinish(profile.defaultFinish);
    finishRef.current = profile.defaultFinish;
    setExplodePercent(0);
    targetExplodeRef.current = 0;
    setSelectedId('u1-mcu');
    selectedIdRef.current = 'u1-mcu';
    setActivePreset('iso');
  }, [profile]);

  // Keyboard shortcut: H to toggle Cinema/Zen bottom dock when section is focused/hovered
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && /INPUT|TEXTAREA|SELECT/.test(target.tagName)) return;
      if (event.key.toLowerCase() === 'h' && !event.metaKey && !event.ctrlKey && !event.altKey) {
        setDockOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Main Three.js WebGL initialization (rebuilds only when project profile changes)
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;
    setWebglError(null);

    const isSoftwareGl = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('3D WebGL inspection is unavailable in this browser environment.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('aria-label', `${profile.boardTitle} interactive 3D PCB viewer`);

    const initW = Math.max(mountEl.clientWidth, 320);
    const initH = Math.max(mountEl.clientHeight, 320);
    renderer.setSize(initW, initH);
    mountEl.innerHTML = '';
    mountEl.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x07090d);
    scene.fog = new THREE.FogExp2(0x07090d, 0.028);

    // Mandatory studio environment reflections (RoomEnvironment) on every device
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(36, initW / initH, 0.1, 80);
    const isoPose = CAMERA_PRESETS.iso;
    camera.position.set(...isoPose.position);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...isoPose.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.enablePan = true;
    controls.minDistance = 2.6;
    controls.maxDistance = 16;
    controls.maxPolarAngle = Math.PI * 0.92;
    controls.update();

    // Balanced 3-point warm/cool studio lighting rig (<= 3 shadow casters)
    const hemiLight = new THREE.HemisphereLight(0x9bc0f5, 0x161b24, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1de, 2.3);
    keyLight.position.set(6.5, 9.5, 6.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 26;
    keyLight.shadow.camera.left = -6;
    keyLight.shadow.camera.right = 6;
    keyLight.shadow.camera.top = 6;
    keyLight.shadow.camera.bottom = -6;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x64a8ff, 0.95);
    rimLight.position.set(-7, 4.5, -6.5);
    scene.add(rimLight);

    // Subtle softbox reflections on hardware GPUs (skipped on software WebGL)
    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softbox = new THREE.RectAreaLight(0xdcebff, 2.2, 7.5, 3.2);
      softbox.position.set(-2.5, 5.2, 3.5);
      softbox.lookAt(0, 0.1, 0);
      scene.add(softbox);

      const softboxWarm = new THREE.RectAreaLight(0xffebd2, 1.3, 5.0, 2.0);
      softboxWarm.position.set(4.5, 3.8, -3.5);
      softboxWarm.lookAt(0, 0.1, 0);
      scene.add(softboxWarm);
    }

    // Subtle dark workbench reference grid
    const gridHelper = new THREE.GridHelper(24, 24, 0x1d2636, 0x111722);
    gridHelper.position.y = -1.65;
    scene.add(gridHelper);

    // Grounded soft radial contact shadow beneath the PCB/enclosure
    const contactShadowTex = createContactShadowTexture();
    const contactShadowGeo = new THREE.PlaneGeometry(10.5, 7.2);
    contactShadowGeo.rotateX(-Math.PI / 2);
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    });
    const contactShadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
    contactShadow.position.y = -0.52;
    scene.add(contactShadow);

    // Assemble procedural multi-part PCB
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const assembly: BuiltPcbAssembly = buildPcbAssembly(profile, finishRef.current, {
      isSoftwareGl,
      maxAnisotropy: maxAniso,
    });
    assembly.setSelectedComponent(selectedIdRef.current);
    scene.add(assembly.root);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Dedicated raycaster restricted to layer 1 proxy hit boxes
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);

    let disposed = false;
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTimestamp = performance.now();
    let pointerDownAt: { x: number; y: number } | null = null;
    let lastPinUpdate = 0;

    const projectPinsNow = () => {
      if (!showPinsRef.current) {
        setProjectedPins((prev) => (prev.length === 0 ? prev : []));
        return;
      }
      const width = mountEl.clientWidth || initW;
      const height = mountEl.clientHeight || initH;
      const next: ProjectedPin[] = [];
      for (const comp of profile.components) {
        const anchor = assembly.componentAnchors.get(comp.id);
        if (!anchor) continue;
        anchor.getWorldPosition(_projVec);
        _projVec.project(camera);
        const visible = _projVec.z >= -1 && _projVec.z <= 1;
        next.push({
          id: comp.id,
          designator: comp.designator,
          x: (_projVec.x * 0.5 + 0.5) * width,
          y: (-_projVec.y * 0.5 + 0.5) * height,
          visible,
        });
      }
      setProjectedPins(next);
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
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    };

    const applyLayerPositions = (factor: number) => {
      const offsets = computeExplodedLayerOffsets(factor);
      assembly.layers.enclosure.position.y = offsets.enclosure;
      assembly.layers.standoffs.position.y = offsets.standoffs;
      assembly.layers.pcb.position.y = offsets.pcb;
      assembly.layers.traces.position.y = offsets.traces;
      assembly.layers.components.position.y = offsets.components;
      assembly.layers.heatsink.position.y = offsets.heatsink;
      assembly.layers.shield.position.y = offsets.shield;
      contactShadow.position.y = Math.min(-0.52, offsets.enclosure - 0.54);
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        if (disposed) return;
        const delta = Math.min(0.05, Math.max(0.001, (now - lastTimestamp) / 1000));
        lastTimestamp = now;
        renderDirty = false;

        let needsFollowUp = false;

        // Smoothly damp exploded view separation
        const explodeDiff = Math.abs(targetExplodeRef.current - currentExplodeRef.current);
        if (explodeDiff > 0.001) {
          currentExplodeRef.current = THREE.MathUtils.damp(
            currentExplodeRef.current,
            targetExplodeRef.current,
            7.5,
            delta,
          );
          if (Math.abs(targetExplodeRef.current - currentExplodeRef.current) <= 0.002) {
            currentExplodeRef.current = targetExplodeRef.current;
          } else {
            needsFollowUp = true;
          }
          applyLayerPositions(currentExplodeRef.current);
        }

        // Smoothly glide scripted camera presets / component focus
        if (transitionActiveRef.current) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoalPos.x, 7, delta);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoalPos.y, 7, delta);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoalPos.z, 7, delta);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _camGoalTarget.x, 7, delta);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _camGoalTarget.y, 7, delta);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _camGoalTarget.z, 7, delta);

          const remaining =
            camera.position.distanceTo(_camGoalPos) + controls.target.distanceTo(_camGoalTarget);
          if (remaining < 0.025) {
            camera.position.copy(_camGoalPos);
            controls.target.copy(_camGoalTarget);
            transitionActiveRef.current = false;
          } else {
            needsFollowUp = true;
          }
        }

        controls.update();
        renderer.render(scene, camera);

        if (showPinsRef.current && now - lastPinUpdate > 32) {
          lastPinUpdate = now;
          projectPinsNow();
        }

        const finishFrame = () => {
          renderBusy = false;
          if (disposed) return;
          if (renderDirty || needsFollowUp) {
            requestRender();
          } else if (showPinsRef.current) {
            projectPinsNow();
          }
        };

        if (isSoftwareGl) afterDraw(finishFrame);
        else finishFrame();
      });
    };

    // Cancel camera glide immediately when the user grabs controls
    const onControlStart = () => {
      transitionActiveRef.current = false;
    };
    const onControlChange = () => {
      requestRender();
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    // Click vs drag raycast selection on the canvas
    const onPointerDown = (event: PointerEvent) => {
      pointerDownAt = { x: event.clientX, y: event.clientY };
    };
    const onPointerUp = (event: PointerEvent) => {
      if (!pointerDownAt) return;
      const dist = Math.hypot(event.clientX - pointerDownAt.x, event.clientY - pointerDownAt.y);
      pointerDownAt = null;
      if (dist > 6) return; // User orbited rather than clicking a part

      const rect = renderer.domElement.getBoundingClientRect();
      _pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(_pointerNdc, camera);
      const hits = raycaster.intersectObjects(assembly.hitTargets, false);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData.componentId as string | undefined;
        if (hitId) {
          selectedIdRef.current = hitId;
          setSelectedId(hitId);
          assembly.setSelectedComponent(hitId);
          requestRender();
        }
      }
    };

    // Throttled hover cursor feedback
    let lastHoverTs = 0;
    const onPointerMove = (event: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverTs < 60) return;
      lastHoverTs = now;
      const rect = renderer.domElement.getBoundingClientRect();
      _pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_pointerNdc, camera);
      const hits = raycaster.intersectObjects(assembly.hitTargets, false);
      renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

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
      applyFinish: (f: SolderMaskFinish) => {
        assembly.applyFinish(f);
        requestRender();
      },
      applySelection: (id: string | null) => {
        assembly.setSelectedComponent(id);
        requestRender();
      },
      flyToPreset: (preset: HardwareViewPreset) => {
        const pose = CAMERA_PRESETS[preset];
        _camGoalPos.set(...pose.position);
        _camGoalTarget.set(...pose.target);
        if (isSoftwareGl) {
          camera.position.copy(_camGoalPos);
          controls.target.copy(_camGoalTarget);
          transitionActiveRef.current = false;
        } else {
          transitionActiveRef.current = true;
        }
        requestRender();
      },
      focusComponent: (id: string) => {
        const comp = profile.components.find((c) => c.id === id);
        if (!comp) return;
        const anchor = assembly.componentAnchors.get(id);
        if (anchor) {
          anchor.getWorldPosition(_camGoalTarget);
        } else {
          _camGoalTarget.set(comp.position[0], 0.25, comp.position[1]);
        }
        const zoomOffset = comp.category === 'enclosure' ? 5.6 : 2.9;
        _camGoalPos.set(
          _camGoalTarget.x + zoomOffset * 0.55,
          _camGoalTarget.y + zoomOffset * 0.72,
          _camGoalTarget.z + zoomOffset * 0.92,
        );
        if (isSoftwareGl) {
          camera.position.copy(_camGoalPos);
          controls.target.copy(_camGoalTarget);
          transitionActiveRef.current = false;
        } else {
          transitionActiveRef.current = true;
        }
        requestRender();
      },
      resetView: () => {
        const pose = CAMERA_PRESETS.iso;
        _camGoalPos.set(...pose.position);
        _camGoalTarget.set(...pose.target);
        targetExplodeRef.current = 0;
        if (isSoftwareGl) {
          currentExplodeRef.current = 0;
          applyLayerPositions(0);
          camera.position.copy(_camGoalPos);
          controls.target.copy(_camGoalTarget);
          transitionActiveRef.current = false;
        } else {
          transitionActiveRef.current = true;
        }
        requestRender();
      },
    };

    // Initial render
    applyLayerPositions(currentExplodeRef.current);
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      controls.dispose();
      assembly.dispose();
      contactShadowGeo.dispose();
      contactShadowMat.dispose();
      contactShadowTex.dispose();
      envTarget.dispose();
      renderer.dispose();
      sceneApiRef.current = null;
      if (renderer.domElement.parentNode === mountEl) {
        mountEl.removeChild(renderer.domElement);
      }
    };
  }, [profile]);

  // Handlers synchronizing UI state -> WebGL ref API without remounting the canvas
  const handleExplodeChange = (value: number) => {
    setExplodePercent(value);
    targetExplodeRef.current = value / 100;
    sceneApiRef.current?.requestRender();
  };

  const handleFinishChange = (next: SolderMaskFinish) => {
    setFinish(next);
    finishRef.current = next;
    sceneApiRef.current?.applyFinish(next);
  };

  const handlePresetClick = (preset: HardwareViewPreset) => {
    setActivePreset(preset);
    sceneApiRef.current?.flyToPreset(preset);
  };

  const handleSelectComponent = (id: string, focusCamera = true) => {
    setSelectedId(id);
    selectedIdRef.current = id;
    sceneApiRef.current?.applySelection(id);
    if (focusCamera) {
      sceneApiRef.current?.focusComponent(id);
    }
  };

  const handleTogglePins = () => {
    setShowPins((prev) => {
      const next = !prev;
      showPinsRef.current = next;
      sceneApiRef.current?.requestRender();
      return next;
    });
  };

  const handleResetAll = () => {
    setExplodePercent(0);
    setActivePreset('iso');
    sceneApiRef.current?.resetView();
  };

  const selectedComponent = findComponentById(profile, selectedId) || profile.components[0];

  return (
    <section
      ref={viewerSectionRef}
      className="executive-surface relative rounded-xl overflow-hidden shadow-[0_28px_72px_-24px_rgba(0,0,0,0.8)]"
      aria-labelledby="pcb-viewer-heading"
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#52A0FF]/55 to-transparent" />
      {/* Clean section header above the canvas */}
      <div className="px-6 py-5 border-b border-[#1E2533] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-[#52A0FF]">Interactive 3D Hardware & PCB Twin</div>
          <h2
            id="pcb-viewer-heading"
            className="mt-1 font-display text-2xl font-semibold tracking-tight text-[#F1F5FA]"
          >
            {profile.boardTitle}
          </h2>
          <p className="mt-1.5 text-sm text-[#93A0B4] max-w-2xl leading-relaxed">
            {profile.subtitle}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono-nums text-[#93A0B4] shrink-0">
          <span>{profile.boardCode}</span>
          <span className="text-[#3A465B]" aria-hidden="true">·</span>
          <span>{profile.layerCount}-Layer FR4</span>
          <span className="text-[#3A465B]" aria-hidden="true">·</span>
          <span>{profile.dimensionsMm}</span>
        </div>
      </div>

      {/* Isolated 3D Viewport (100% unobstructed center; solid HUD surfaces over WebGL) */}
      <div className="relative h-[440px] sm:h-[520px] lg:h-[560px] w-full bg-[#07090D] select-none overflow-hidden">
        {/* Dedicated WebGL canvas mount */}
        <div
          ref={canvasMountRef}
          className="h-full w-full touch-none"
          data-testid="pcb-3d-mount"
        />

        {webglError && (
          <div className="absolute inset-0 flex items-center justify-center p-6 bg-[#07090D]">
            <div className="max-w-md text-center space-y-2 border border-[#252D3C] bg-[#11151D] rounded-lg p-6">
              <p className="text-sm font-semibold text-[#F1F5FA]">Hardware Viewport Fallback</p>
              <p className="text-xs text-[#93A0B4] leading-relaxed">{webglError}</p>
            </div>
          </div>
        )}

        {/* Minimal top-left identity readout (zero backdrop-blur over WebGL) */}
        <div className="pointer-events-none absolute top-4 left-4 rounded-md border border-[#252D3C] bg-[#0B0E14]/92 px-3 py-1.5">
          <div className="text-[11px] font-mono-nums text-[#DCE5F2]">
            {profile.revision}
            <span className="mx-1.5 text-[#3F4D63]">|</span>
            <span className="text-[#52A0FF]">{profile.primaryVoltage}</span>
          </div>
          <div className="text-[11px] text-[#93A0B4]">Drag to orbit · Scroll to zoom · Click IC</div>
        </div>

        {/* Optional projected callout pins (default OFF so viewport stays clean) */}
        {showPins &&
          projectedPins.map(
            (pin) =>
              pin.visible && (
                <button
                  key={pin.id}
                  type="button"
                  onClick={() => handleSelectComponent(pin.id, true)}
                  style={{ left: `${pin.x}px`, top: `${pin.y}px` }}
                  className={`absolute -translate-x-1/2 -translate-y-full rounded border px-1.5 py-0.5 font-mono-nums text-[10px] font-medium transition-colors ${
                    selectedId === pin.id
                      ? 'border-[#52A0FF] bg-[#163159] text-white z-20'
                      : 'border-[#334157] bg-[#0B0E14]/92 text-[#C8D4E5] hover:border-[#52A0FF] z-10'
                  }`}
                >
                  {pin.designator}
                </button>
              ),
          )}

        {/* Unified Collapsible Bottom Control Dock (Cinema / Zen mode) */}
        <div
          className="absolute bottom-4 left-1/2 -translate-x-1/2 w-[min(920px,calc(100%-24px))] flex flex-col items-center z-30"
        >
          <button
            type="button"
            onClick={() => setDockOpen((prev) => !prev)}
            aria-expanded={dockOpen}
            className="mb-1 inline-flex items-center gap-1.5 rounded-t-md rounded-b-sm border border-[#2A3447] bg-[#0D121A]/95 px-3 py-1 text-[11px] font-medium text-[#C2CBD8] hover:text-white hover:border-[#52A0FF]/60 transition-colors"
          >
            {dockOpen ? (
              <>
                <ChevronDown className="h-3.5 w-3.5 text-[#52A0FF]" />
                Hide Controls
              </>
            ) : (
              <>
                <ChevronUp className="h-3.5 w-3.5 text-[#52A0FF]" />
                Show Controls
              </>
            )}
          </button>

          <div
            className={`w-full rounded-lg border border-[#2A3447] bg-[#0D121A]/95 px-3 sm:px-4 py-2.5 transition-all duration-200 ${
              dockOpen
                ? 'opacity-100 translate-y-0 pointer-events-auto'
                : 'opacity-0 translate-y-4 pointer-events-none hidden'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
              {/* Exploded View Slider */}
              <div className="flex items-center gap-2.5 min-w-[175px] flex-1 sm:flex-initial">
                <Layers className="h-3.5 w-3.5 text-[#52A0FF] shrink-0" />
                <label htmlFor="pcb-explode-slider" className="text-[11px] font-medium text-[#C2CBD8] whitespace-nowrap">
                  Explode
                </label>
                <input
                  id="pcb-explode-slider"
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={explodePercent}
                  onChange={(e) => handleExplodeChange(Number(e.target.value))}
                  className="w-24 sm:w-28 accent-[#2E8BFF] cursor-pointer"
                />
                <span className="font-mono-nums text-[11px] text-[#93A0B4] w-8 text-right">
                  {explodePercent}%
                </span>
              </div>

              {/* Solder Mask Finish Swatches */}
              <div className="flex items-center gap-1.5" role="group" aria-label="Solder mask finish">
                <span className="text-[11px] text-[#93A0B4] mr-1 hidden md:inline">Mask</span>
                {Object.values(SOLDER_MASK_THEMES).map((theme) => {
                  const active = finish === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => handleFinishChange(theme.id)}
                      title={theme.label}
                      aria-label={`${theme.label} solder mask`}
                      aria-pressed={active}
                      className={`h-5 w-5 rounded-sm border transition-transform ${
                        active ? 'border-[#52A0FF] scale-110' : 'border-[#3A465B] hover:border-[#7B8CA6]'
                      }`}
                      style={{ backgroundColor: theme.swatchHex }}
                    />
                  );
                })}
              </div>

              {/* Camera Presets */}
              <div className="flex items-center gap-1 overflow-x-auto" role="group" aria-label="Camera views">
                {CAMERA_PRESET_ORDER.map((presetId) => {
                  const preset = CAMERA_PRESETS[presetId];
                  const active = activePreset === presetId;
                  return (
                    <button
                      key={presetId}
                      type="button"
                      onClick={() => handlePresetClick(presetId)}
                      aria-pressed={active}
                      className={`rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                        active
                          ? 'bg-[#2E8BFF] text-white'
                          : 'bg-[#171E2B] text-[#C2CBD8] hover:bg-[#222B3C] hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {/* Utility Buttons */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleTogglePins}
                  aria-pressed={showPins}
                  className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    showPins
                      ? 'border-[#52A0FF] bg-[#163159] text-white'
                      : 'border-[#2D384C] bg-[#131924] text-[#C2CBD8] hover:text-white'
                  }`}
                >
                  <MapPin className="h-3 w-3" />
                  Pins
                </button>
                <button
                  type="button"
                  onClick={handleResetAll}
                  title="Reset camera and layers"
                  aria-label="Reset 3D view"
                  className="inline-flex items-center gap-1 rounded border border-[#2D384C] bg-[#131924] px-2 py-1 text-[11px] font-medium text-[#C2CBD8] hover:text-white transition-colors"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Unobstructed Component & BOM Inspector Strip (below canvas) */}
      <div className="border-t border-[#1E2533] bg-[#0B0E14] p-5 sm:p-6 space-y-5">
        {selectedComponent && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-5 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5 text-xs font-mono-nums">
                  <span className="text-[#52A0FF] font-semibold">{selectedComponent.designator}</span>
                  <span className="text-[#3A465B]" aria-hidden="true">·</span>
                  <span className="text-[#93A0B4]">{selectedComponent.partNumber}</span>
                </div>
                <h3 className="font-display text-lg font-semibold text-[#F1F5FA]">
                  {selectedComponent.name}
                </h3>
                <div className="text-xs text-[#93A0B4]">
                  {selectedComponent.packageType}
                  <span className="mx-2 text-[#3A465B]" aria-hidden="true">·</span>
                  <span className="font-mono-nums text-[#DCE5F2]">{selectedComponent.railOrBus}</span>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    handleSelectComponent(getNextComponentId(profile, selectedId, -1), true)
                  }
                  aria-label="Inspect previous component"
                  className="rounded border border-[#252D3C] bg-[#11151D] p-1.5 text-[#C2CBD8] hover:border-[#52A0FF] hover:text-white transition-colors"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleSelectComponent(getNextComponentId(profile, selectedId, 1), true)
                  }
                  aria-label="Inspect next component"
                  className="rounded border border-[#252D3C] bg-[#11151D] p-1.5 text-[#C2CBD8] hover:border-[#52A0FF] hover:text-white transition-colors"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <p className="lg:col-span-7 text-sm text-[#B8C3D4] leading-relaxed lg:border-l lg:border-[#1E2533] lg:pl-6">
              {selectedComponent.description}
            </p>
          </div>
        )}

        {/* Quick component selector strip */}
        <div
          className="flex items-center gap-1.5 overflow-x-auto pt-4 border-t border-[#1A202D] pb-0.5"
          role="tablist"
          aria-label="Inspectable PCB components"
        >
          {profile.components.map((comp) => {
            const active = selectedId === comp.id;
            return (
              <button
                key={comp.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectComponent(comp.id, true)}
                className={`inline-flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'border-[#2E8BFF] bg-[#14253F] text-white'
                    : 'border-[#252D3C] bg-[#11151D] text-[#93A0B4] hover:text-[#E8ECF2] hover:border-[#3A465B]'
                }`}
              >
                <span className={`font-mono-nums font-semibold ${active ? 'text-[#76B5FF]' : 'text-[#52A0FF]'}`}>
                  {comp.designator}
                </span>
                <span>{comp.name}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
