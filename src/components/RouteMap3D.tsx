import { createEffect, createSignal, For, onCleanup, onMount, Show } from 'solid-js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MODE_COLOR, MODE_LABEL, formatClock, formatDuration } from '../lib/format';
import type { RouteOption, TransportMode } from '../lib/types';

interface Props {
  option: RouteOption;
  cities: Record<string, { lat: number; lon: number; code?: string }>;
}

type CameraPreset = 'perspective' | 'top' | 'horizon';

interface JourneyPoint {
  pos: THREE.Vector3;
  tangent: THREE.Vector3;
  mode: TransportMode;
}

interface LabelProjection {
  name: string;
  code: string;
  worldPos: THREE.Vector3;
}

const _v0 = new THREE.Vector3();
const _v1 = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _lookMat = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _proj = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createCartographicGridTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0d1526';
  ctx.fillRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(size / 2, size / 2, 60, size / 2, size / 2, size * 0.55);
  grad.addColorStop(0, 'rgba(30, 58, 95, 0.24)');
  grad.addColorStop(1, 'rgba(11, 17, 32, 0.92)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(51, 65, 85, 0.28)';
  ctx.lineWidth = 1;
  const minor = size / 32;
  for (let i = 0; i <= 32; i++) {
    const p = i * minor;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(71, 85, 105, 0.45)';
  ctx.lineWidth = 1.5;
  const major = size / 8;
  for (let i = 0; i <= 8; i++) {
    const p = i * major;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildHubBeacon(role: 'Origin' | 'Hub' | 'Destination', accentHex: number): THREE.Group {
  const group = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.28 });
  const collarMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.9, roughness: 0.18 });
  const tipMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.85,
    roughness: 0.2,
    metalness: 0.1,
  });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.31, 0.06, 24), baseMat);
  plinth.position.y = 0.03;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.018, 10, 32), collarMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.025;
  group.add(ring);

  const spireHeight = role === 'Hub' ? 0.38 : 0.48;
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.065, spireHeight, 16), collarMat);
  spire.position.y = 0.06 + spireHeight / 2;
  spire.castShadow = true;
  group.add(spire);

  const crown = new THREE.Mesh(new THREE.OctahedronGeometry(role === 'Hub' ? 0.09 : 0.11, 1), tipMat);
  crown.position.y = 0.06 + spireHeight + 0.09;
  group.add(crown);

  return group;
}

function buildTravelCraft() {
  const root = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.65, roughness: 0.22 });
  const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.35, roughness: 0.55 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.7,
    roughness: 0.25,
    metalness: 0.2,
  });

  const airGroup = new THREE.Group();
  const fuselage = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.24, 6, 12), hullMat);
  fuselage.rotation.x = Math.PI / 2;
  const wings = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.015, 0.09), hullMat);
  wings.position.set(0, 0, -0.02);
  const tailWing = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 0.05), accentMat);
  tailWing.position.set(0, 0.02, -0.14);
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.09, 0.06), accentMat);
  tailFin.position.set(0, 0.05, -0.14);
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), darkTrimMat);
  canopy.scale.set(0.85, 0.7, 1.4);
  canopy.position.set(0, 0.038, 0.08);
  airGroup.add(fuselage, wings, tailWing, tailFin, canopy);

  const surfaceGroup = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.085, 0.28), hullMat);
  body.position.y = 0.05;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.2), darkTrimMat);
  roof.position.y = 0.105;
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.06, 12), accentMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0.05, 0.16);
  const undercarriage = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.025, 0.26), darkTrimMat);
  undercarriage.position.y = 0.015;
  surfaceGroup.add(body, roof, nose, undercarriage);

  root.add(airGroup, surfaceGroup);
  return { root, airGroup, surfaceGroup, accentMat };
}

function disposeObject3D(obj: THREE.Object3D) {
  obj.traverse((child) => {
    const m = child as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    if (m.material) {
      if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
      else m.material.dispose();
    }
  });
}

export default function RouteMap3D(props: Props) {
  let host!: HTMLDivElement;
  let labelsContainer!: HTMLDivElement;

  const [fps, setFps] = createSignal(0);
  const [unsupported, setUnsupported] = createSignal(false);
  const [isPlaying, setIsPlaying] = createSignal(true);
  const [preset, setPreset] = createSignal<CameraPreset>('perspective');
  const [dockCollapsed, setDockCollapsed] = createSignal(false);
  const [activeLegIdx, setActiveLegIdx] = createSignal(0);

  let rebuildFn: ((option: RouteOption, cities: Props['cities']) => void) | undefined;
  let presetTarget: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;
  let travelTween: { paused: (val?: boolean) => void; kill: () => void } | undefined;
  let disposed = false;

  const applyCameraPreset = (next: CameraPreset) => {
    setPreset(next);
    if (next === 'perspective') {
      presetTarget = { pos: new THREE.Vector3(0, 6.8, 8.6), target: new THREE.Vector3(0, 0.2, 0) };
    } else if (next === 'top') {
      presetTarget = { pos: new THREE.Vector3(0, 12.2, 0.6), target: new THREE.Vector3(0, 0, 0) };
    } else {
      presetTarget = { pos: new THREE.Vector3(5.6, 2.8, 7.2), target: new THREE.Vector3(0, 0.4, 0) };
    }
  };

  const togglePlay = () => {
    const next = !isPlaying();
    setIsPlaying(next);
    travelTween?.paused(!next);
  };

  onMount(async () => {
    const { gsap } = await import('gsap');
    if (disposed) return;

    const isSoftwareGl = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, powerPreference: 'high-performance' });
    } catch {
      setUnsupported(true);
      return;
    }

    const width = host.clientWidth || 640;
    const height = host.clientHeight || 460;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(width, height);
    host.appendChild(renderer.domElement);

    const onLost = (e: Event) => {
      e.preventDefault();
      setUnsupported(true);
    };
    const onRestored = () => setUnsupported(false);
    renderer.domElement.addEventListener('webglcontextlost', onLost);
    renderer.domElement.addEventListener('webglcontextrestored', onRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1120);
    scene.fog = new THREE.FogExp2(0x0b1120, 0.026);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);
    camera.position.set(0, 6.8, 8.6);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 4;
    controls.maxDistance = 18;
    controls.maxPolarAngle = Math.PI / 2 - 0.08;
    controls.target.set(0, 0.2, 0);
    controls.addEventListener('start', () => {
      presetTarget = null;
    });

    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.75);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.85);
    keyLight.position.set(6, 12, 8);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 30;
    keyLight.shadow.camera.left = -8;
    keyLight.shadow.camera.right = 8;
    keyLight.shadow.camera.top = 8;
    keyLight.shadow.camera.bottom = -8;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.75);
    rimLight.position.set(-8, 5, -7);
    scene.add(rimLight);

    const gridTex = createCartographicGridTexture();
    gridTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const baseGeo = new THREE.PlaneGeometry(16, 16);
    const baseMat = new THREE.MeshStandardMaterial({
      map: gridTex,
      roughness: 0.88,
      metalness: 0.12,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    const basePlane = new THREE.Mesh(baseGeo, baseMat);
    basePlane.rotation.x = -Math.PI / 2;
    basePlane.receiveShadow = true;
    scene.add(basePlane);

    const routeGroup = new THREE.Group();
    scene.add(routeGroup);

    const swayTween = gsap.to(routeGroup.rotation, {
      y: 0.08,
      duration: 6,
      yoyo: true,
      repeat: -1,
      ease: 'sine.inOut',
    });

    const craft = buildTravelCraft();
    routeGroup.add(craft.root);

    let secondaryNodes: THREE.InstancedMesh | undefined;
    let labelProjections: LabelProjection[] = [];
    let labelEls: HTMLDivElement[] = [];

    const syncLabelDom = (items: LabelProjection[]) => {
      if (!labelsContainer) return;
      labelsContainer.innerHTML = '';
      labelEls = items.map((item) => {
        const el = document.createElement('div');
        el.className =
          'pointer-events-none absolute left-0 top-0 -translate-x-1/2 -translate-y-full rounded border border-slate-700/80 bg-[#0b1120]/90 px-2 py-1 text-[11px] leading-tight text-slate-100 whitespace-nowrap';
        el.innerHTML = `<span class="font-mono text-[10px] text-sky-400 mr-1">${item.code}</span><span class="font-medium">${item.name}</span>`;
        labelsContainer.appendChild(el);
        return el;
      });
    };

    rebuildFn = (opt, cityCoords) => {
      travelTween?.kill();
      for (const child of [...routeGroup.children]) {
        if (child === craft.root) continue;
        routeGroup.remove(child);
        disposeObject3D(child);
      }

      const activeNames = [opt.legs[0].from, ...opt.legs.map((l) => l.to)];
      const activePts = activeNames.map((n) => cityCoords[n]).filter(Boolean);
      if (activePts.length < 2) return;

      const lat0 = activePts.reduce((s, p) => s + p.lat, 0) / activePts.length;
      const lon0 = activePts.reduce((s, p) => s + p.lon, 0) / activePts.length;
      const k = Math.cos((lat0 * Math.PI) / 180);

      const xs = activePts.map((p) => (p.lon - lon0) * k);
      const zs = activePts.map((p) => -(p.lat - lat0));
      const spanX = Math.max(...xs) - Math.min(...xs) || 1;
      const spanZ = Math.max(...zs) - Math.min(...zs) || 1;
      const scale = Math.min(8.4 / spanX, 6.4 / spanZ, 1.45);

      const toWorld = (lat: number, lon: number, y = 0) =>
        new THREE.Vector3((lon - lon0) * k * scale, y, -(lat - lat0) * scale);

      const allEntries = Object.entries(cityCoords);
      if (!secondaryNodes && allEntries.length > 0) {
        const secGeo = new THREE.CylinderGeometry(0.055, 0.075, 0.04, 14);
        const secMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5, roughness: 0.4 });
        secondaryNodes = new THREE.InstancedMesh(secGeo, secMat, allEntries.length);
        secondaryNodes.frustumCulled = false;
        scene.add(secondaryNodes);
      }
      if (secondaryNodes) {
        const dummy = new THREE.Object3D();
        allEntries.forEach(([name, c], idx) => {
          dummy.position.copy(toWorld(c.lat, c.lon, 0.02));
          dummy.scale.setScalar(activeNames.includes(name) ? 0.001 : 1);
          dummy.updateMatrix();
          secondaryNodes!.setMatrixAt(idx, dummy.matrix);
        });
        secondaryNodes.instanceMatrix.needsUpdate = true;
        secondaryNodes.computeBoundingSphere();
      }

      const nextLabels: LabelProjection[] = [];
      const worldPts = activeNames.map((name, i) => {
        const c = cityCoords[name];
        const pos = toWorld(c.lat, c.lon, 0);
        const role: 'Origin' | 'Hub' | 'Destination' =
          i === 0 ? 'Origin' : i === activeNames.length - 1 ? 'Destination' : 'Hub';
        const beaconHex = role === 'Origin' ? 0x38bdf8 : role === 'Destination' ? 0x34d399 : 0xf59e0b;
        const beacon = buildHubBeacon(role, beaconHex);
        beacon.position.copy(pos);
        routeGroup.add(beacon);

        nextLabels.push({
          name,
          code: c.code ?? name.slice(0, 3).toUpperCase(),
          worldPos: pos.clone().add(new THREE.Vector3(0, role === 'Hub' ? 0.72 : 0.84, 0)),
        });
        return pos;
      });
      labelProjections = nextLabels;
      syncLabelDom(nextLabels);

      const journey: JourneyPoint[] = [];
      opt.legs.forEach((leg, i) => {
        const a = worldPts[i];
        const b = worldPts[i + 1];
        const dist = a.distanceTo(b);
        const lift = leg.mode === 'flight' ? Math.max(1.3, dist * 0.35) : Math.max(0.28, dist * 0.075);
        const ctrl = a.clone().add(b).multiplyScalar(0.5).add(new THREE.Vector3(0, lift, 0));

        const curve = new THREE.QuadraticBezierCurve3(a.clone().setY(0.18), ctrl, b.clone().setY(0.18));
        const tubeGeo = new THREE.TubeGeometry(curve, 64, leg.mode === 'flight' ? 0.036 : 0.03, 10, false);
        const colorHex = new THREE.Color(MODE_COLOR[leg.mode]);
        const tubeMat = new THREE.MeshStandardMaterial({
          color: colorHex,
          emissive: colorHex,
          emissiveIntensity: 0.4,
          roughness: 0.25,
          metalness: 0.25,
        });
        const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
        tubeMesh.castShadow = true;
        routeGroup.add(tubeMesh);

        const groundPts = curve.getPoints(40).map((p) => new THREE.Vector3(p.x, 0.025, p.z));
        const groundGeo = new THREE.BufferGeometry().setFromPoints(groundPts);
        const groundMat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.35 });
        routeGroup.add(new THREE.Line(groundGeo, groundMat));

        const samples = 64;
        for (let s = 0; s <= samples; s++) {
          const u = s / samples;
          journey.push({
            pos: curve.getPointAt(u),
            tangent: curve.getTangentAt(u).normalize(),
            mode: leg.mode,
          });
        }
      });

      const progress = { t: 0 };
      let lastLeg = -1;
      const tween = gsap.to(progress, {
        t: 1,
        duration: 3 + opt.legs.length * 2.4,
        ease: 'none',
        repeat: -1,
        paused: !isPlaying(),
        onUpdate: () => {
          if (journey.length < 2) return;
          const exactIdx = progress.t * (journey.length - 1);
          const i0 = Math.floor(exactIdx);
          const i1 = Math.min(journey.length - 1, i0 + 1);
          const frac = exactIdx - i0;

          const pt0 = journey[i0];
          const pt1 = journey[i1];
          _v0.copy(pt0.pos).lerp(pt1.pos, frac);
          _v1.copy(pt0.tangent).lerp(pt1.tangent, frac).normalize();

          craft.root.position.copy(_v0);
          _lookMat.lookAt(_v0.clone().add(_v1), _v0, _up);
          _quat.setFromRotationMatrix(_lookMat);
          craft.root.quaternion.copy(_quat);

          const isAir = pt0.mode === 'flight';
          craft.airGroup.visible = isAir;
          craft.surfaceGroup.visible = !isAir;
          craft.accentMat.color.set(MODE_COLOR[pt0.mode]);
          craft.accentMat.emissive.set(MODE_COLOR[pt0.mode]);

          const legIdx = Math.min(opt.legs.length - 1, Math.floor(progress.t * opt.legs.length));
          if (legIdx !== lastLeg) {
            lastLeg = legIdx;
            setActiveLegIdx(legIdx);
          }
        },
      });
      travelTween = tween;
    };

    rebuildFn(props.option, props.cities);
    if (!isSoftwareGl) renderer.compile(scene, camera);

    const ro = new ResizeObserver(() => {
      if (!host.clientWidth || !host.clientHeight) return;
      camera.aspect = host.clientWidth / host.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(host.clientWidth, host.clientHeight);
    });
    ro.observe(host);

    let frameId = 0;
    let lastTime = performance.now();
    let frames = 0;
    let fpsLast = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync && gl.deleteSync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (presetTarget) {
        const { pos, target } = presetTarget;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, pos.x, 5.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, pos.y, 5.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, pos.z, 5.5, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, target.x, 5.5, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, target.y, 5.5, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, target.z, 5.5, dt);
        if (camera.position.distanceTo(pos) < 0.03) presetTarget = null;
      }

      controls.update();
      renderer.render(scene, camera);

      const cw = host.clientWidth;
      const ch = host.clientHeight;
      for (let i = 0; i < labelProjections.length; i++) {
        const el = labelEls[i];
        if (!el) continue;
        _proj.copy(labelProjections[i].worldPos).applyEuler(routeGroup.rotation).project(camera);
        if (_proj.z > 1) {
          el.style.opacity = '0';
        } else {
          const sx = ((_proj.x + 1) / 2) * cw;
          const sy = ((-_proj.y + 1) / 2) * ch;
          el.style.opacity = '1';
          el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
        }
      }

      frames++;
      if (now - fpsLast >= 1000) {
        const val = Math.round((frames * 1000) / (now - fpsLast));
        setFps(val);
        (window as unknown as { __travelFps?: number }).__travelFps = val;
        frames = 0;
        fpsLast = now;
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);

    onCleanup(() => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      swayTween.kill();
      travelTween?.kill();
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onRestored);
      disposeObject3D(routeGroup);
      if (secondaryNodes) disposeObject3D(secondaryNodes);
      baseGeo.dispose();
      baseMat.dispose();
      gridTex.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    });
  });

  createEffect(() => {
    const opt = props.option;
    const cities = props.cities;
    rebuildFn?.(opt, cities);
  });

  const activeLeg = () => props.option.legs[activeLegIdx()] ?? props.option.legs[0];

  return (
    <div class="relative overflow-hidden rounded-lg border border-slate-800 bg-[#0b1120]">
      <div class="relative h-[460px] w-full">
        <Show
          when={!unsupported()}
          fallback={
            <div class="flex h-full w-full flex-col items-center justify-center bg-[#0d1526] p-6">
              <p class="text-xs text-slate-400">WebGL is not available in this browser.</p>
            </div>
          }
        >
          <div ref={host} class="h-full w-full" data-testid="route-3d" />
          <div ref={labelsContainer} class="pointer-events-none absolute inset-0 overflow-hidden" />
        </Show>

        {/* Top-left leg summary */}
        <div class="pointer-events-none absolute left-3 top-3 rounded-md border border-slate-800 bg-[#0b1120]/90 px-3 py-2 text-xs">
          <div class="flex items-center gap-2 text-slate-200">
            <span
              class="inline-block h-2 w-2 rounded-xs shrink-0"
              style={{ 'background-color': MODE_COLOR[activeLeg().mode] }}
            />
            <span class="font-medium">
              {activeLeg().from} → {activeLeg().to}
            </span>
            <span class="text-slate-500" aria-hidden="true">·</span>
            <span class="text-slate-400">{activeLeg().provider}</span>
          </div>
          <div class="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
            {MODE_LABEL[activeLeg().mode]} · {formatClock(activeLeg().departMin)} ·{' '}
            {formatDuration(activeLeg().durationMin)}
          </div>
        </div>

        {/* Top-right FPS probe */}
        <Show when={!unsupported()}>
          <div
            class="pointer-events-none absolute right-3 top-3 rounded border border-slate-800 bg-[#0b1120]/90 px-2 py-1 font-mono text-[11px] text-slate-400 tabular-nums"
            data-testid="fps"
          >
            {fps()} FPS
          </div>
        </Show>

        {/* Collapsible bottom dock */}
        <Show when={!unsupported()}>
          <div class="absolute bottom-3 left-1/2 flex -translate-x-1/2 flex-col items-center">
            <button
              type="button"
              onClick={() => setDockCollapsed((v) => !v)}
              class="mb-1 rounded border border-slate-800 bg-[#0b1120]/92 px-2.5 py-0.5 text-[11px] font-medium text-slate-400 transition-colors hover:text-slate-100 whitespace-nowrap shrink-0"
            >
              {dockCollapsed() ? 'Show Controls' : 'Hide Controls'}
            </button>

            <Show when={!dockCollapsed()}>
              <div class="flex items-center gap-2 rounded-lg border border-slate-800 bg-[#0b1120]/92 px-3 py-1.5 text-xs">
                <button
                  type="button"
                  onClick={togglePlay}
                  class="rounded px-2 py-1 font-medium text-sky-300 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  {isPlaying() ? 'Pause' : 'Play'}
                </button>
                <span class="h-4 w-px bg-slate-800" aria-hidden="true" />
                <For
                  each={[
                    ['perspective', 'Overview'],
                    ['top', 'Top-Down'],
                    ['horizon', 'Oblique'],
                  ] as const}
                >
                  {([id, label]) => (
                    <button
                      type="button"
                      onClick={() => applyCameraPreset(id)}
                      class={`rounded px-2.5 py-1 font-medium transition-colors whitespace-nowrap shrink-0 ${
                        preset() === id
                          ? 'bg-sky-500/20 text-sky-300'
                          : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  )}
                </For>
              </div>
            </Show>
          </div>
        </Show>
      </div>

      {/* Mode legend */}
      <div class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-[#111827] px-4 py-2.5 text-xs text-slate-400">
        <div class="flex flex-wrap items-center gap-4">
          <For each={['flight', 'train', 'bus', 'taxi'] as const}>
            {(mode) => (
              <span class="flex items-center gap-1.5">
                <span
                  class="inline-block h-2 w-2 rounded-xs"
                  style={{ 'background-color': MODE_COLOR[mode] }}
                />
                <span>{MODE_LABEL[mode]}</span>
              </span>
            )}
          </For>
        </div>
        <span class="text-[11px] text-slate-500">Three.js + GSAP · Drag to orbit</span>
      </div>
    </div>
  );
}
