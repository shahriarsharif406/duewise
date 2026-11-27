import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Euler,
  Fog,
  Group,
  HemisphereLight,
  InstancedMesh,
  LatheGeometry,
  Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Points,
  PointsMaterial,
  Quaternion,
  Raycaster,
  RingGeometry,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  ACESFilmicToneMapping,
  Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import type { Confidence } from '../types';
import {
  buildCoinGeometry,
  coinCountFor,
  coinTint,
  COIN_R,
  COIN_T,
  createCoinBumpTexture,
  createCoinShadowTexture,
  createPaperTexture,
  createTagTexture,
  DOME_R,
  isFrosted,
  latenessFromSand,
  tagText,
  towerHeight,
} from './coins';
import {
  appearScale,
  cameraProgress,
  clamp01,
  coinFall,
  easeOutCubic,
  INTRO_MS,
  SETTLE_MS,
  swayX,
} from './intro';
import {
  cameraPose,
  introStartPose,
  isMobileWidth,
  layoutExtent,
  layoutSlots,
  truncateName,
  visibleCount,
  type CameraPose,
  type Slot,
} from './layout';
import { createDeskWoodTexture, createMoteTexture, createSkyTexture, createWindowGlowTexture, mulberry32 } from './textures';

export interface SceneClient {
  key: string;
  name: string;
  sandColor: string;
  openShare: number;
  openCount: number;
  overdueCount: number;
  confidence: Confidence;
  medianDaysToPay: number | null;
  /** Optional: average days late (shown on the brass tag when present). */
  medianDaysLate?: number | null;
}

export interface SceneHandle {
  update(clients: SceneClient[]): void;
  highlight(key: string | null): void;
  setDrawerOffset(px: number): void;
  dispose(): void;
}

export interface SceneOptions {
  reducedMotion: boolean;
  onHover(key: string | null, x: number, y: number): void;
  onSelect(key: string): void;
  /** Optional: set false to disable the adaptive quality drop (used by screenshot harnesses). */
  adaptiveQuality?: boolean;
  /** Optional: px of the host covered by the left dock (default 332 when host >= 1024px wide). */
  leftInset?: number;
  /** Optional (screenshot tooling): freeze the intro timeline at this many ms. */
  debugIntroTime?: number;
}

const MAX_CLIENTS = 8;
const MAX_COIN_INSTANCES = MAX_CLIENTS * 30 + 16;
const SHEETS = 14;
const SHEET_H = 0.01;
const PLATE_Z = 0.62;

interface Vis {
  client: SceneClient;
  index: number;
  slot: Slot;
  group: Group;
  hit: Mesh;
  tag: Mesh;
  dome: Mesh | null;
  label: CSS2DObject;
  labelText: HTMLElement;
  labelAbove: boolean;
  coins: number;
  height: number;
  frosted: boolean;
  tint: Color;
  hl: number;
  scale: number;
  jit: { yaw: number; dx: number; dz: number; tx: number; tz: number }[];
  paperYaw: number;
}

export async function mountScene(
  host: HTMLElement,
  initialClients: SceneClient[],
  opts: SceneOptions,
): Promise<SceneHandle> {
  const reduced = opts.reducedMotion;
  const adaptive = opts.adaptiveQuality !== false;
  const insetFor = (w: number): number => (opts.leftInset !== undefined ? opts.leftInset : w >= 1024 ? 332 : 0);
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;

  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
  const hostRect = () => host.getBoundingClientRect();
  let width = Math.max(1, Math.round(hostRect().width || host.clientWidth || window.innerWidth));
  let height = Math.max(1, Math.round(hostRect().height || host.clientHeight || window.innerHeight));
  let mobile = isMobileWidth(width);

  // ---------------------------------------------------------------- renderer
  const renderer = new WebGLRenderer({ antialias: dpr < 2, powerPreference: 'high-performance' });
  const pixelRatioCap = window.innerWidth <= 640 ? 1.5 : 2;
  renderer.setPixelRatio(Math.min(dpr, pixelRatioCap));
  renderer.setSize(width, height, false);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  if ('transmissionResolutionScale' in renderer) {
    (renderer as unknown as { transmissionResolutionScale: number }).transmissionResolutionScale = mobile ? 0.5 : 0.75;
  }
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;outline:none;';
  host.appendChild(canvas);

  const labelRenderer = new CSS2DRenderer();
  labelRenderer.setSize(width, height);
  const labelEl = labelRenderer.domElement;
  labelEl.setAttribute('aria-hidden', 'true');
  labelEl.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none;';
  host.appendChild(labelEl);

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const anisoUsed = Math.min(8, maxAniso);

  // ------------------------------------------------------------------ scene
  const scene = new Scene();
  const horizon = new Color('#D9BC98');
  scene.fog = new Fog(horizon, 14, 40);
  const disposables: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  const pmrem = new PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  if ('environmentIntensity' in scene) (scene as unknown as { environmentIntensity: number }).environmentIntensity = 0.95;

  const skyTex = own(createSkyTexture());
  const skyMat = own(new MeshBasicMaterial({ map: skyTex, side: BackSide, fog: false, depthWrite: false, toneMapped: false }));
  const skyGeo = own(new SphereGeometry(70, 48, 32));
  const sky = new Mesh(skyGeo, skyMat);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);
  // blurred sunlit window glow far behind the desk
  const glowTex = own(createWindowGlowTexture());
  const glowGeo = own(new PlaneGeometry(46, 23));
  const glowMat = own(new MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
  const glow = new Mesh(glowGeo, glowMat);
  glow.position.set(0, 7.5, -26);
  glow.renderOrder = -9;
  scene.add(glow);

  // ----------------------------------------------------------------- lights
  // warm sunlit key from the window side, cool fill, faint rim
  const sun = new DirectionalLight('#FFDFA8', 2.9);
  sun.position.set(-6.5, 6.2, 3.8);
  sun.target.position.set(0, 0.5, 0);
  sun.castShadow = true;
  const smap = mobile ? 1024 : 2048;
  sun.shadow.mapSize.set(smap, smap);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 30;
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.015;
  sun.shadow.radius = 9;
  scene.add(sun, sun.target);
  const fill = new HemisphereLight('#BFE0FF', '#A8744A', 0.75);
  scene.add(fill);
  const rim = new DirectionalLight('#CBEFFF', 0.9);
  rim.position.set(6, 3.5, -5);
  scene.add(rim);

  // ------------------------------------------------------------------- desk
  const deskTex = own(createDeskWoodTexture(maxAniso, !mobile, [4, 3]));
  const deskMat = own(
    new MeshPhysicalMaterial({
      color: '#B9A596',
      roughness: 0.36,
      metalness: 0,
      map: deskTex,
      bumpMap: deskTex,
      bumpScale: 0.5,
      clearcoat: 0.6,
      clearcoatRoughness: 0.2,
      envMapIntensity: 0.55,
    }),
  );
  const deskGeo = own(new BoxGeometry(60, 0.5, 26));
  const desk = new Mesh(deskGeo, deskMat);
  desk.position.set(0, -0.25, 0.5);
  desk.receiveShadow = true;
  scene.add(desk);

  // -------------------------------------------------------- shared geometry
  const coinGeo = own(buildCoinGeometry());
  const bumpTex = own(createCoinBumpTexture(anisoUsed));
  const makeCoinMat = (frosted: boolean): MeshPhysicalMaterial =>
    own(
      new MeshPhysicalMaterial({
        color: '#FFFFFF',
        metalness: 1,
        roughness: frosted ? 0.42 : 0.17,
        clearcoat: frosted ? 0 : 0.6,
        clearcoatRoughness: 0.08,
        bumpMap: bumpTex,
        bumpScale: 1.4,
        envMapIntensity: 1.25,
      }),
    );
  const goldMesh = new InstancedMesh(coinGeo, makeCoinMat(false), MAX_COIN_INSTANCES);
  const silverMesh = new InstancedMesh(coinGeo, makeCoinMat(true), MAX_COIN_INSTANCES);
  for (const m of [goldMesh, silverMesh]) {
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    m.count = 0;
    m.setColorAt(0, new Color('#FFFFFF'));
  }

  const paperTex = own(createPaperTexture(anisoUsed));
  const paperGeo = own(new BoxGeometry(0.46, SHEET_H, 0.58));
  const paperMat = own(new MeshStandardMaterial({ color: '#FFFFFF', map: paperTex, roughness: 0.88, metalness: 0 }));
  const paperMesh = new InstancedMesh(paperGeo, paperMat, MAX_CLIENTS * SHEETS);
  paperMesh.castShadow = paperMesh.receiveShadow = true;
  paperMesh.frustumCulled = false;

  const brassMat = own(new MeshStandardMaterial({ color: '#E3A93A', metalness: 1, roughness: 0.22, envMapIntensity: 1.3 }));
  const weightGeo = own(new SphereGeometry(0.1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2));
  const weightMesh = new InstancedMesh(weightGeo, brassMat, MAX_CLIENTS);
  weightMesh.castShadow = true;
  weightMesh.frustumCulled = false;

  const shadowTex = own(createCoinShadowTexture());
  const shadowGeo = own(new PlaneGeometry(1.5, 1.5));
  const shadowMat = own(new MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.9 }));
  const contactMesh = new InstancedMesh(shadowGeo, shadowMat, MAX_CLIENTS * 2);
  contactMesh.frustumCulled = false;
  contactMesh.renderOrder = 1;

  // glass bell jar for "too little data"
  const domePts: Vector2[] = [new Vector2(DOME_R, 0), new Vector2(DOME_R, 0.55)];
  for (let i = 1; i <= 14; i++) {
    const a = (i / 14) * (Math.PI / 2);
    domePts.push(new Vector2(Math.cos(a) * DOME_R, 0.55 + Math.sin(a) * 0.4));
  }
  const domeGeo = own(new LatheGeometry(domePts, 48));
  const domeMat = own(
    new MeshPhysicalMaterial({
      color: '#FFFFFF',
      transmission: 1,
      thickness: 0.06,
      ior: 1.45,
      roughness: 0.06,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      attenuationColor: new Color('#D8F3FF'),
      attenuationDistance: 3,
      envMapIntensity: 1.2,
    }),
  );
  const tagGeo = own(new BoxGeometry(0.8, 0.4, 0.026));
  const hitGeo = own(new CylinderGeometry(0.55, 0.55, 1, 12));
  const hitMat = own(new MeshBasicMaterial({ visible: false }));

  scene.add(goldMesh, silverMesh, paperMesh, weightMesh, contactMesh);

  // highlight ring
  const hlGeo = own(new RingGeometry(0.4, 0.46, 72));
  const hlMat = own(new MeshBasicMaterial({ color: '#FFB020', transparent: true, opacity: 0.95, depthWrite: false }));
  const hlRing = new Mesh(hlGeo, hlMat);
  hlRing.rotation.x = -Math.PI / 2;
  hlRing.position.y = 0.004;
  hlRing.visible = false;
  hlRing.renderOrder = 2;
  scene.add(hlRing);

  // light motes (sunbeam dust)
  const moteCount = 48;
  const moteTex = own(createMoteTexture());
  const moteGeo = own(new BufferGeometry());
  const motePos = new Float32Array(moteCount * 3);
  const moteSeed: number[] = [];
  {
    const r = mulberry32(5);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (r() - 0.5) * 9;
      motePos[i * 3 + 1] = 0.12 + r() * 1.6;
      motePos[i * 3 + 2] = -1.2 + r() * 3.4;
      moteSeed.push(r() * 100);
    }
  }
  moteGeo.setAttribute('position', new BufferAttribute(motePos, 3));
  const moteMat = own(
    new PointsMaterial({ map: moteTex, size: 0.05, transparent: true, opacity: 0.4, depthWrite: false, blending: AdditiveBlending, sizeAttenuation: true, color: '#FFE9B8' }),
  );
  const motes = new Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  motes.renderOrder = 3;
  scene.add(motes);

  // ----------------------------------------------------------------- camera
  const camera = new PerspectiveCamera(mobile ? 50 : 35, width / height, 0.1, 120);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !reduced;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minPolarAngle = 0.95;
  controls.maxPolarAngle = 1.45;
  controls.minAzimuthAngle = -0.45;
  controls.maxAzimuthAngle = 0.45;

  let vis: Vis[] = [];
  let clients: SceneClient[] = [];
  let pose: CameraPose = cameraPose(1, mobile, (width - insetFor(width)) / height);
  let startPose = introStartPose(pose);
  let userMoved = false;
  let introDone = reduced;
  let tStart = performance.now();
  let drawerCur = 0;
  let drawerFrom = 0;
  let drawerTo = 0;
  let drawerT0 = 0;
  let activeKey: string | null = null;
  let hoverKey: string | null = null;
  let extKey: string | null = null;
  let disposed = false;
  let swayPrev = 0;

  const computePose = (n: number): CameraPose =>
    cameraPose(Math.max(1, n), mobile, (width - insetFor(width) - (mobile ? 0 : drawerCur)) / height);

  const applyPoseLimits = (): void => {
    controls.minDistance = Math.min(4.5, pose.distance * 0.7);
    controls.maxDistance = Math.max(10, pose.distance * 1.4);
    const fog = scene.fog as Fog;
    fog.near = Math.max(14, pose.distance + 6);
    fog.far = Math.max(40, pose.distance + 30);
  };

  const applyView = (): void => {
    camera.aspect = width / height;
    const ox = drawerCur / 2 - insetFor(width) / 2;
    if (Math.abs(ox) > 0.01) camera.setViewOffset(width, height, ox, 0, width, height);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  };

  const setFinalCamera = (): void => {
    camera.fov = pose.fov;
    camera.position.set(...pose.position);
    controls.target.set(...pose.target);
    camera.lookAt(...pose.target);
    applyView();
    controls.update();
  };

  // ---------------------------------------------------- per-client building
  const disposeVis = (): void => {
    for (const v of vis) {
      v.group.remove(v.label);
      v.label.element.remove();
      ((v.tag.material as MeshStandardMaterial).map as Texture | null)?.dispose();
      (v.tag.material as Material).dispose();
      scene.remove(v.group);
    }
    vis = [];
  };

  const makeLabel = (c: SceneClient, above: boolean, tower: number): { obj: CSS2DObject; txt: HTMLElement } => {
    const wrap = document.createElement('div');
    wrap.setAttribute('aria-hidden', 'true');
    const el = document.createElement('div');
    wrap.appendChild(el);
    const fs = mobile ? 10 : 12;
    el.style.cssText =
      `display:flex;align-items:center;gap:${mobile ? 4 : 6}px;padding:${mobile ? '3px 7px' : '4px 10px'};border-radius:999px;` +
      `background:rgba(255,248,232,0.92);color:#5A3208;font:700 ${fs}px/1.1 "Manrope Variable",Manrope,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;` +
      `white-space:nowrap;box-shadow:0 5px 14px rgba(120,60,10,0.28),inset 0 0 0 1px rgba(200,140,40,0.45);` +
      `pointer-events:none;user-select:none;`;
    const dot = document.createElement('span');
    dot.style.cssText = `width:${mobile ? 7 : 9}px;height:${mobile ? 7 : 9}px;border-radius:50%;background:${coinTint(latenessFromSand(c.sandColor), isFrosted(c.confidence)).getStyle()};box-shadow:0 0 0 1.5px rgba(120,70,10,0.45);flex:none;`;
    const txt = document.createElement('span');
    txt.textContent = truncateName(c.name, mobile ? 9 : 18);
    if (mobile) el.append(txt);
    else el.append(dot, txt);
    const obj = new CSS2DObject(wrap);
    if (above) {
      obj.position.set(0, tower + 0.3, 0);
      obj.center.set(0.5, 0);
    } else {
      obj.position.set(0, 0, PLATE_Z + 0.46);
      obj.center.set(0.5, 1);
    }
    return { obj, txt };
  };

  const rebuild = (): void => {
    disposeVis();
    const n = visibleCount(clients.length);
    mobile = isMobileWidth(width);
    const slots = layoutSlots(n, mobile);
    const shown = clients.slice(0, n);
    const frontZ = slots.length ? Math.max(...slots.map((s) => s.z)) : 0;
    shown.forEach((c, i) => {
      const group = new Group();
      group.position.set(slots[i].x, 0, slots[i].z);
      const coins = coinCountFor(c.openShare, c.openCount);
      const height = towerHeight(coins);
      const frosted = isFrosted(c.confidence);
      const tint = coinTint(latenessFromSand(c.sandColor), frosted);
      const r = mulberry32(1000 + i * 17 + coins);
      const jit = Array.from({ length: coins }, () => ({
        yaw: r() * Math.PI * 2,
        dx: (r() - 0.5) * 0.022,
        dz: (r() - 0.5) * 0.022,
        tx: (r() - 0.5) * 0.016,
        tz: (r() - 0.5) * 0.016,
      }));

      const hit = new Mesh(hitGeo, hitMat);
      const hh = Math.max(0.8, height + 0.3);
      hit.scale.y = hh;
      hit.position.set(0.1, hh / 2, 0.08);
      hit.userData.key = c.key;
      group.add(hit);

      const tt = tagText(c);
      const tagTex = createTagTexture(tt.value, tt.caption, tint.getStyle(), anisoUsed);
      const tagMat = new MeshStandardMaterial({ color: '#B8944F', map: tagTex, metalness: 0.2, roughness: 0.55, envMapIntensity: 0.3 });
      const tag = new Mesh(tagGeo, tagMat);
      tag.position.set(0, 0.2 * Math.cos(0.22) + 0.012, PLATE_Z);
      tag.rotation.x = -0.22;
      tag.castShadow = true;
      group.add(tag);

      let dome: Mesh | null = null;
      if (frosted) {
        dome = new Mesh(domeGeo, domeMat);
        dome.scale.y = (height + 0.12) / 0.95;
        dome.renderOrder = 6;
        group.add(dome);
      }

      const above = mobile && slots[i].z < frontZ - 0.01;
      const { obj: label, txt: labelText } = makeLabel(c, above, Math.max(height, 0.4) + (frosted ? 0.15 : 0));
      group.add(label);
      scene.add(group);
      vis.push({ client: c, index: i, slot: slots[i], group, hit, tag, dome, label, labelText, labelAbove: above, coins, height, frosted, tint, hl: 0, scale: 1, jit, paperYaw: (r() - 0.5) * 0.7 });
    });

    buildLoose(slots, mobile);
    // shadow frustum and lights follow the layout
    const ext = layoutExtent(slots);
    const half = Math.max(3.2, Math.max(Math.abs(ext.minX), Math.abs(ext.maxX)) + 2.4, (ext.maxZ - ext.minZ) / 2 + 2.4);
    const cx = (ext.minX + ext.maxX) / 2;
    const cz = (ext.minZ + ext.maxZ) / 2;
    sun.target.position.set(cx, 0.5, cz);
    sun.position.set(cx - 6.5, 6.2, cz + 3.8);
    const sc = sun.shadow.camera;
    sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half;
    sc.updateProjectionMatrix();
    sun.target.updateMatrixWorld();

    const prevPose = pose;
    pose = computePose(n);
    startPose = introStartPose(pose);
    applyPoseLimits();
    if (introDone && !userMoved) {
      camera.fov = pose.fov;
      setFinalCamera();
    } else if (introDone && prevPose.fov !== pose.fov) {
      camera.fov = pose.fov;
      applyView();
    }
    lastLabelChars = -1;
    updateActive();
    refreshInstances(introDone ? Infinity : performance.now() - tStart);
    camera.updateMatrixWorld();
    updateLabelWidths();
    requestRender();
  };

  /** Shorten pills when neighbouring towers get close on screen (many clients / drawer open). */
  let lastLabelChars = -1;
  const pa = new Vector3();
  const pb = new Vector3();
  const updateLabelWidths = (): void => {
    if (vis.length === 0) return;
    let chars = mobile ? 9 : 18;
    if (vis.length > 1) {
      let minPitch = Infinity;
      for (let i = 0; i < vis.length - 1; i++) {
        if (Math.abs(vis[i].slot.z - vis[i + 1].slot.z) > 0.9 && mobile) continue;
        pa.set(vis[i].slot.x, 0, vis[i].slot.z).project(camera);
        pb.set(vis[i + 1].slot.x, 0, vis[i + 1].slot.z).project(camera);
        minPitch = Math.min(minPitch, Math.abs(pb.x - pa.x) * (width / 2));
      }
      if (Number.isFinite(minPitch)) {
        chars = mobile ? Math.max(5, Math.min(9, Math.floor((minPitch - 18) / 5.6))) : Math.max(6, Math.min(18, Math.floor((minPitch - 34) / 6.4)));
      }
    }
    if (chars === lastLabelChars) return;
    lastLabelChars = chars;
    for (const v of vis) v.labelText.textContent = truncateName(v.client.name, chars);
  };

  // ------------------------------------------------------------- instances
  const mA = new Matrix4();
  const mB = new Matrix4();
  const q = new Quaternion();
  const qt = new Quaternion();
  const e = new Euler();
  const p3 = new Vector3();
  const s3 = new Vector3();
  const ZERO = new Matrix4().makeScale(0, 0, 0);
  const Q_FLAT = new Quaternion().setFromEuler(new Euler(-Math.PI / 2, 0, 0));
  const Q_ID = new Quaternion();
  const col = new Color();

  const putLocal = (target: InstancedMesh, idx: number, group: Matrix4, lx: number, ly: number, lz: number, qq: Quaternion, sc = 1): void => {
    p3.set(lx, ly, lz);
    s3.set(sc, sc, sc);
    mA.compose(p3, qq, s3);
    mB.multiplyMatrices(group, mA);
    target.setMatrixAt(idx, mB);
  };

  const paperPos = (): { x: number; z: number; sc: number } => (mobile ? { x: 0.52, z: -0.5, sc: 0.8 } : { x: 0.78, z: 0.42, sc: 1 });

  interface Loose { x: number; y: number; z: number; yaw: number; tilt: number; tint: Color }
  let looseCoins: Loose[] = [];
  const buildLoose = (slots: { x: number; z: number }[], isMobile: boolean): void => {
    looseCoins = [];
    if (slots.length === 0) return;
    const r = mulberry32(4242);
    const ext = layoutExtent(slots);
    const fz = ext.maxZ + (isMobile ? 1.55 : 1.95);
    const n = isMobile ? 0 : 5;
    for (let i = 0; i < n; i++) {
      const x = ext.minX + (i + 0.5) / n * (ext.maxX - ext.minX + 0.6) - 0.3 + (r() - 0.5) * 0.3;
      const z = fz + (r() - 0.3) * (isMobile ? 0.35 : 0.5);
      const tint = coinTint(r() * 0.4, false);
      looseCoins.push({ x, y: COIN_T / 2, z, yaw: r() * 6.28, tilt: 0, tint });
      if (i % 3 === 1) looseCoins.push({ x: x + (r() - 0.5) * 0.04, y: COIN_T * 1.5, z: z + (r() - 0.5) * 0.04, yaw: r() * 6.28, tilt: 0, tint });
      if (i % 3 === 2) looseCoins.push({ x: x + COIN_R * 0.45, y: COIN_T * 0.5 + COIN_R * Math.sin(0.28) + 0.01, z: z - 0.1, yaw: r() * 6.28, tilt: 0.28, tint });
    }
  };

  const refreshInstances = (t: number): void => {
    let gi = 0, si = 0, pi = 0, wi = 0, shi = 0;
    for (const v of vis) {
      const appear = appearScale(t, v.index);
      v.hl += ((v.client.key === activeKey ? 1 : 0) - v.hl) * (reduced ? 1 : 0.22);
      if (Math.abs(v.hl - (v.client.key === activeKey ? 1 : 0)) < 0.002) v.hl = v.client.key === activeKey ? 1 : 0;
      v.scale = appear * (1 + 0.04 * v.hl);
      v.group.scale.setScalar(v.scale);
      v.group.updateMatrix();
      const G = v.group.matrix;
      putLocal(contactMesh, shi++, G, 0, 0.003, 0, Q_FLAT, 0.62 + v.height * 0.12);
      const pp = paperPos();
      const PAPER_X = pp.x, PAPER_Z = pp.z;
      putLocal(contactMesh, shi++, G, PAPER_X, 0.003, PAPER_Z, Q_FLAT, 0.55 * pp.sc);

      // coins: drop in one after another, settle with a small bounce
      const start0 = 500 + v.index * 70;
      const per = 1000 / Math.max(1, v.coins);
      for (let k = 0; k < v.coins; k++) {
        const target = v.frosted ? silverMesh : goldMesh;
        const idx = v.frosted ? si++ : gi++;
        const f = coinFall(t, start0 + k * per);
        if (!f.visible) {
          target.setMatrixAt(idx, ZERO);
          continue;
        }
        const j = v.jit[k];
        e.set(j.tx, j.yaw, j.tz);
        q.setFromEuler(e);
        putLocal(target, idx, G, j.dx, COIN_T / 2 + k * COIN_T + f.y, j.dz, q);
        col.copy(v.tint);
        // faint per-coin tone variation, like real minted metal
        const vr = 0.94 + ((k * 37 + v.index * 11) % 13) / 13 * 0.1;
        col.multiplyScalar(vr);
        target.setColorAt(idx, col);
      }

      // invoice sheets + brass paperweight
      const pAppear = clamp01((t - 300 - v.index * 70) / 500);
      for (let k = 0; k < SHEETS; k++) {
        if (pAppear <= 0) { paperMesh.setMatrixAt(pi++, ZERO); continue; }
        e.set(0, v.paperYaw + (((k * 53) % 7) - 3) * 0.05, 0);
        q.setFromEuler(e);
        putLocal(paperMesh, pi++, G, PAPER_X + (((k * 31) % 5) - 2) * 0.008, SHEET_H / 2 + k * SHEET_H + (1 - easeOutCubic(pAppear)) * 0.2, PAPER_Z, q, pp.sc);
      }
      if (pAppear <= 0) weightMesh.setMatrixAt(wi++, ZERO);
      else putLocal(weightMesh, wi++, G, PAPER_X, SHEETS * SHEET_H + (1 - easeOutCubic(pAppear)) * 0.2, PAPER_Z, Q_ID, pp.sc);
      // label fade-in
      const la = clamp01((t - 600 - v.index * 70) / 500);
      (v.label.element.firstElementChild as HTMLElement).style.opacity = String(easeOutCubic(la));
      v.tag.visible = appear > 0.86;
      qt.identity();
    }
    if (!mobile || vis.length > 0) {
      const lk = clamp01((t - 2000) / 500);
      for (let i = 0; i < looseCoins.length; i++) {
        const l = looseCoins[i];
        if (lk <= 0) { goldMesh.setMatrixAt(gi, ZERO); } else {
          e.set(l.tilt, l.yaw, 0);
          q.setFromEuler(e);
          p3.set(l.x, l.y + (1 - easeOutCubic(lk)) * 0.3, l.z);
          s3.setScalar(1);
          mA.compose(p3, q, s3);
          goldMesh.setMatrixAt(gi, mA);
        }
        col.copy(l.tint).multiplyScalar(0.97);
        goldMesh.setColorAt(gi, col);
        gi++;
      }
    }
    goldMesh.count = gi;
    silverMesh.count = si;
    paperMesh.count = pi;
    weightMesh.count = wi;
    contactMesh.count = shi;
    for (const m of [goldMesh, silverMesh, paperMesh, weightMesh, contactMesh]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  };

  const updateActive = (): void => {
    activeKey = hoverKey ?? extKey;
    const v = vis.find((x) => x.client.key === activeKey);
    if (v) {
      hlRing.visible = true;
      hlRing.position.set(v.slot.x, 0.004, v.slot.z);
      hlRing.scale.setScalar(v.scale);
    } else {
      hlRing.visible = false;
    }
  };

  // ------------------------------------------------------------ interaction
  const raycaster = new Raycaster();
  const ndc = new Vector2();
  let pointerIn = false;
  let pointerClientX = 0;
  let pointerClientY = 0;
  let downX = 0, downY = 0, downActive = false, dragged = false;
  let lastHoverX = -1, lastHoverY = -1;

  const pick = (cx: number, cy: number): string | null => {
    const r = canvas.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return null;
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -(((cy - r.top) / r.height) * 2 - 1));
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(vis.map((v) => v.hit), false);
    return hits.length ? (hits[0].object.userData.key as string) : null;
  };

  const projectTop = (key: string): { x: number; y: number } => {
    const v = vis.find((o) => o.client.key === key);
    const r = canvas.getBoundingClientRect();
    if (!v) return { x: r.left, y: r.top };
    p3.set(v.slot.x, (Math.max(v.height, 0.4) + 0.3) * v.scale, v.slot.z).project(camera);
    return { x: r.left + ((p3.x + 1) / 2) * r.width, y: r.top + ((1 - p3.y) / 2) * r.height };
  };

  const runHover = (): void => {
    if (!pointerIn || (downActive && dragged)) return;
    const key = pick(pointerClientX, pointerClientY);
    if (key !== hoverKey) {
      hoverKey = key;
      canvas.style.cursor = key ? 'pointer' : 'grab';
      updateActive();
      if (key) {
        const pt = projectTop(key);
        lastHoverX = pt.x; lastHoverY = pt.y;
        opts.onHover(key, pt.x, pt.y);
      } else {
        lastHoverX = lastHoverY = -1;
        opts.onHover(null, 0, 0);
      }
      requestRender();
    } else if (key) {
      const pt = projectTop(key);
      if (Math.abs(pt.x - lastHoverX) > 0.75 || Math.abs(pt.y - lastHoverY) > 0.75) {
        lastHoverX = pt.x; lastHoverY = pt.y;
        opts.onHover(key, pt.x, pt.y);
      }
    }
  };

  const onPointerMove = (ev: PointerEvent): void => {
    pointerIn = true;
    pointerClientX = ev.clientX;
    pointerClientY = ev.clientY;
    if (downActive && Math.hypot(ev.clientX - downX, ev.clientY - downY) >= 6) {
      dragged = true;
      userMoved = true;
      if (hoverKey) {
        hoverKey = null;
        updateActive();
        opts.onHover(null, 0, 0);
        requestRender();
      }
    }
    if (reduced || !introDone || !loopRunning) {
      if (introDone) runHover();
    }
  };
  const onPointerLeave = (): void => {
    pointerIn = false;
    if (hoverKey) {
      hoverKey = null;
      updateActive();
      opts.onHover(null, 0, 0);
      requestRender();
    }
    canvas.style.cursor = 'grab';
  };
  const onPointerDown = (ev: PointerEvent): void => {
    downActive = true;
    dragged = false;
    downX = ev.clientX;
    downY = ev.clientY;
    pointerClientX = ev.clientX;
    pointerClientY = ev.clientY;
    pointerIn = true;
  };
  const onPointerUp = (ev: PointerEvent): void => {
    const wasDown = downActive;
    downActive = false;
    if (!wasDown) return;
    if (Math.hypot(ev.clientX - downX, ev.clientY - downY) < 6) {
      const key = pick(ev.clientX, ev.clientY);
      if (key) opts.onSelect(key);
    }
    dragged = false;
  };
  canvas.style.cursor = 'grab';
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);

  canvas.addEventListener('wheel', () => {
    userMoved = true;
  }, { passive: true });
  controls.addEventListener('change', () => {
    if (!loopRunning) requestRender();
  });

  // ------------------------------------------------------------------- loop
  let loopRunning = false;
  let rafPending = false;
  let frames = 0;
  let frameSum = 0;
  let lastNow = performance.now();
  let degraded = false;
  let introEnded = reduced;

  const degrade = (): void => {
    if (degraded) return;
    degraded = true;
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    labelRenderer.setSize(width, height);
    renderer.shadowMap.enabled = false;
    sun.castShadow = false;
    scene.traverse((o) => {
      const m = (o as Mesh).material as Material | Material[] | undefined;
      if (Array.isArray(m)) m.forEach((x) => (x.needsUpdate = true));
      else if (m) m.needsUpdate = true;
    });
  };

  const renderFrame = (now: number): void => {
    const t = reduced ? Infinity : (opts.debugIntroTime ?? now - tStart);
    const inIntro = !introDone && t < INTRO_MS;

    // drawer view offset tween (380 ms, expo-out-ish)
    if (drawerCur !== drawerTo) {
      const p = reduced ? 1 : clamp01((now - drawerT0) / 380);
      drawerCur = drawerFrom + (drawerTo - drawerFrom) * (1 - Math.pow(1 - p, 3));
      if (p >= 1) drawerCur = drawerTo;
      applyView();
      if (!mobile && introDone && !userMoved) {
        // zoom out a little so the whole shelf stays inside the space left of the drawer
        pose = computePose(visibleCount(clients.length));
        applyPoseLimits();
        camera.position.set(pose.position[0] + swayPrev, pose.position[1], pose.position[2]);
        controls.target.set(pose.target[0] + swayPrev, pose.target[1], pose.target[2]);
        camera.lookAt(controls.target);
        camera.updateMatrixWorld();
        updateLabelWidths();
      }
    }

    if (inIntro) {
      const p = cameraProgress(t);
      camera.position.set(
        startPose.position[0] + (pose.position[0] - startPose.position[0]) * p,
        startPose.position[1] + (pose.position[1] - startPose.position[1]) * p,
        startPose.position[2] + (pose.position[2] - startPose.position[2]) * p,
      );
      const tg = [
        startPose.target[0] + (pose.target[0] - startPose.target[0]) * p,
        startPose.target[1] + (pose.target[1] - startPose.target[1]) * p,
        startPose.target[2] + (pose.target[2] - startPose.target[2]) * p,
      ] as const;
      camera.lookAt(tg[0], tg[1], tg[2]);
    } else if (!introEnded) {
      introEnded = true;
      introDone = true;
      setFinalCamera();
      controls.enabled = true;
      frames = 0;
      frameSum = 0;
    }

    if (!reduced && introDone && !userMoved) {
      const sx = swayX(now - tStart - INTRO_MS);
      const dx = sx - swayPrev;
      swayPrev = sx;
      camera.position.x += dx;
      controls.target.x += dx;
    }
    if (!inIntro) controls.update();

    refreshInstances(!reduced && t < SETTLE_MS ? t : Infinity);
    updateActive();

    // motes
    if (!reduced) {
      const ts = now / 1000;
      for (let i = 0; i < moteCount; i++) {
        const sd = moteSeed[i];
        motePos[i * 3 + 1] += 0.0006 + Math.sin(ts * 0.3 + sd) * 0.0004;
        if (motePos[i * 3 + 1] > 1.8) motePos[i * 3 + 1] = 0.15;
        motePos[i * 3] += Math.sin(ts * 0.2 + sd) * 0.0008;
        motePos[i * 3 + 2] += Math.cos(ts * 0.17 + sd) * 0.0006;
      }
      (moteGeo.getAttribute('position') as BufferAttribute).needsUpdate = true;
    }

    if (introDone && pointerIn) runHover();

    renderer.render(scene, camera);
    labelRenderer.render(scene, camera);
  };

  const loop = (): void => {
    const now = performance.now();
    const dt = now - lastNow;
    lastNow = now;
    renderFrame(now);
    if (adaptive && introDone && !degraded && !document.hidden) {
      frames++;
      frameSum += Math.min(dt, 200);
      if (frames >= 120) {
        if (frameSum / frames > 25) degrade();
        frames = -1e9; // measure once
      }
    }
  };

  const startLoop = (): void => {
    if (reduced || loopRunning || disposed || document.hidden) return;
    loopRunning = true;
    lastNow = performance.now();
    renderer.setAnimationLoop(loop);
  };
  const stopLoop = (): void => {
    if (!loopRunning) return;
    loopRunning = false;
    renderer.setAnimationLoop(null);
  };

  function requestRender(): void {
    if (disposed || loopRunning || rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      if (disposed || loopRunning) return;
      renderFrame(performance.now());
    });
  }

  const onVisibility = (): void => {
    if (document.hidden) stopLoop();
    else if (!reduced) startLoop();
    else requestRender();
  };
  document.addEventListener('visibilitychange', onVisibility);

  // ------------------------------------------------------------------ resize
  const resize = (): void => {
    const r = hostRect();
    const w = Math.max(1, Math.round(r.width));
    const h = Math.max(1, Math.round(r.height));
    if (w === width && h === height) return;
    width = w;
    height = h;
    renderer.setSize(width, height, false);
    labelRenderer.setSize(width, height);
    const nowMobile = isMobileWidth(width);
    if (nowMobile !== mobile) {
      rebuild();
    } else {
      pose = computePose(visibleCount(clients.length));
      startPose = introStartPose(pose);
      applyPoseLimits();
      if (introDone && !userMoved) setFinalCamera();
    }
    applyView();
    camera.updateMatrixWorld();
    updateLabelWidths();
    requestRender();
  };
  const ro = new ResizeObserver(() => resize());
  ro.observe(host);

  // -------------------------------------------------------------------- init
  clients = initialClients.slice();
  rebuild();
  camera.fov = pose.fov;
  if (reduced) {
    setFinalCamera();
    controls.enabled = true;
    renderFrame(performance.now());
  } else {
    controls.enabled = false;
    tStart = performance.now();
    camera.position.set(...startPose.position);
    camera.lookAt(...startPose.target);
    applyView();
    startLoop();
  }
  // second render once layout/fonts settle, in case the host was still sizing
  requestAnimationFrame(() => {
    if (!disposed) resize();
  });

  // ------------------------------------------------------------------ handle
  return {
    update(next: SceneClient[]): void {
      if (disposed) return;
      clients = next.slice(0, MAX_CLIENTS);
      if (hoverKey && !clients.some((c) => c.key === hoverKey)) {
        hoverKey = null;
        opts.onHover(null, 0, 0);
      }
      rebuild();
    },
    highlight(key: string | null): void {
      if (disposed) return;
      extKey = key;
      updateActive();
      if (!loopRunning) {
        // reduced motion: snap, then draw
        requestRender();
      }
    },
    setDrawerOffset(px: number): void {
      if (disposed) return;
      drawerFrom = drawerCur;
      drawerTo = Math.max(0, px);
      drawerT0 = performance.now();
      if (!loopRunning) requestRender();
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      stopLoop();
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      ro.disconnect();
      disposeVis();
      scene.traverse((o: Object3D) => {
        const mesh = o as Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const m = mesh.material as Material | Material[] | undefined;
        const kill = (x: Material): void => {
          for (const val of Object.values(x as unknown as Record<string, unknown>)) {
            if (val && (val as Texture).isTexture) (val as Texture).dispose();
          }
          x.dispose();
        };
        if (Array.isArray(m)) m.forEach(kill);
        else if (m) kill(m);
      });
      for (const d of disposables) d.dispose();
      goldMesh.dispose(); silverMesh.dispose(); paperMesh.dispose(); weightMesh.dispose(); contactMesh.dispose();
      envRT.dispose();
      pmrem.dispose();
      controls.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      labelEl.remove();
      opts.onHover(null, 0, 0);
    },
  };
}
