import {

  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  Material,
  Matrix4,
  Mesh,
  NeutralToneMapping,
  MeshBasicMaterial,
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
  Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
  Euler,
  CylinderGeometry,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import type { Confidence } from '../types';
import {
  buildBottomSand,
  buildCapGeometry,
  buildCoinGeometry,
  buildGlassGeometry,
  buildNeckRingGeometry,
  buildPostGeometry,
  buildTopSand,
  CAP_BOTTOM_Y,
  CAP_TOP_Y,
  createGlassMaterial,
  createSandMaterial,
  GLASS_Y,
  POST_ANGLES,
  POST_RADIUS,
} from './hourglass';
import {
  appearScale,
  bottomPileScale,
  cameraProgress,
  clamp01,
  coinDropOffset,
  coinVisible,
  easeOutCubic,
  INTRO_MS,
  swayX,
  topPileScale,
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
import {
  createContactShadowTexture,
  createDeskWoodTexture,
  createMoteTexture,
  createSandGrainTexture,
  createSkyTexture,
  createWalnutTexture,
  mulberry32,
} from './textures';

export interface SceneClient {
  key: string;
  name: string;
  sandColor: string;
  openShare: number;
  openCount: number;
  overdueCount: number;
  confidence: Confidence;
  medianDaysToPay: number | null;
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
const GRAINS_PER_GLASS = 24;
const COIN_COLOR_GOLD = new Color('#D9A441');
const COIN_COLOR_OVERDUE = new Color('#E36B4F');

interface Vis {
  client: SceneClient;
  index: number;
  slot: Slot;
  group: Group;
  glass: Mesh;
  pileB: Mesh;
  pileT: Mesh | null;
  hit: Mesh;
  label: CSS2DObject;
  labelText: HTMLElement;
  /** glass-local pile geometry facts */
  bBase: number;
  bApex: number;
  tBase: number;
  tTop: number;
  tFrom: number;
  coinCount: number;
  overdueCoins: number;
  hl: number; // current highlight 0..1
  fallSpeed: number;
  scale: number;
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
  const renderer = new WebGLRenderer({
    antialias: dpr < 2,
    powerPreference: 'high-performance',
  });
  const pixelRatioCap = window.innerWidth <= 640 ? 1.5 : 2;
  renderer.setPixelRatio(Math.min(dpr, pixelRatioCap));
  renderer.setSize(width, height, false);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  if ('transmissionResolutionScale' in renderer) {
    (renderer as unknown as { transmissionResolutionScale: number }).transmissionResolutionScale = mobile ? 0.5 : 1;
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
  const horizon = new Color('#FFC98B');
  scene.fog = new Fog(horizon, 12, 36);
  const disposables: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  const pmrem = new PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  if ('environmentIntensity' in scene) (scene as unknown as { environmentIntensity: number }).environmentIntensity = 0.55;

  // Sky dome: peach horizon (matches the fog) rising to sky blue, so the haze meets the sky seamlessly.
  const skyTex = own(createSkyTexture());
  const skyMat = own(new MeshBasicMaterial({ map: skyTex, side: BackSide, fog: false, depthWrite: false, toneMapped: false }));
  const skyGeo = own(new SphereGeometry(55, 48, 32));
  const sky = new Mesh(skyGeo, skyMat);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);

  // ----------------------------------------------------------------- lights
  const sun = new DirectionalLight('#FFEAC4', 3.2);
  sun.position.set(5.5, 6.6, 3.2);
  sun.target.position.set(0, 0.6, 0);
  sun.castShadow = true;
  const smap = mobile ? 1024 : 2048;
  sun.shadow.mapSize.set(smap, smap);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 25;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 4;
  scene.add(sun, sun.target);
  const fill = new HemisphereLight('#A8DCFF', '#D9B48A', 0.26);
  scene.add(fill);
  const rim = new DirectionalLight('#BDEBFF', 0.6);
  rim.position.set(-6, 4, -5);
  scene.add(rim);

  // ------------------------------------------------------------------- desk
  const deskTex = own(createDeskWoodTexture(maxAniso, !mobile, [7.5, 7.5]));
  const deskMat = own(
    new MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.6, metalness: 0, map: deskTex, bumpMap: deskTex, bumpScale: 0.5, envMapIntensity: 0.45 }),
  );
  const deskGeo = own(new PlaneGeometry(60, 60));
  const desk = new Mesh(deskGeo, deskMat);
  desk.rotation.x = -Math.PI / 2;
  desk.position.set(0, 0, 0);
  desk.receiveShadow = true;
  scene.add(desk);

  // -------------------------------------------------------- shared geometry
  const grainTex = own(createSandGrainTexture(anisoUsed));
  const walnutTex = own(createWalnutTexture(anisoUsed));
  const glassGeo = own(buildGlassGeometry());
  const glassMats = new Map<Confidence, Material>();
  const getGlassMat = (c: Confidence): Material => {
    let m = glassMats.get(c);
    if (!m) {
      m = own(createGlassMaterial(c));
      glassMats.set(c, m);
    }
    return m;
  };

  const capGeo = own(buildCapGeometry());
  const capMat = own(new MeshStandardMaterial({ color: '#7A4A2A', roughness: 0.55, map: walnutTex }));
  const capMesh = new InstancedMesh(capGeo, capMat, MAX_CLIENTS * 2);
  capMesh.castShadow = capMesh.receiveShadow = true;
  capMesh.frustumCulled = false;

  const postGeo = own(buildPostGeometry());
  const brassMat = own(new MeshStandardMaterial({ color: '#C8963E', metalness: 1, roughness: 0.35 }));
  const postMesh = new InstancedMesh(postGeo, brassMat, MAX_CLIENTS * 3);
  postMesh.castShadow = true;
  postMesh.frustumCulled = false;

  const ringGeo = own(buildNeckRingGeometry());
  const neckMesh = new InstancedMesh(ringGeo, brassMat, MAX_CLIENTS);
  neckMesh.castShadow = true;
  neckMesh.frustumCulled = false;

  const coinGeo = own(buildCoinGeometry());
  const coinMat = own(new MeshStandardMaterial({ metalness: 1, roughness: 0.28, color: '#FFFFFF' }));
  const coinMesh = new InstancedMesh(coinGeo, coinMat, MAX_CLIENTS * 5);
  coinMesh.castShadow = coinMesh.receiveShadow = true;
  coinMesh.frustumCulled = false;

  const shadowTex = own(createContactShadowTexture());
  const shadowGeo = own(new PlaneGeometry(1.2, 1.2));
  const shadowMat = own(new MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.85 }));
  const contactMesh = new InstancedMesh(shadowGeo, shadowMat, MAX_CLIENTS);
  contactMesh.frustumCulled = false;
  contactMesh.renderOrder = 1;

  const grainGeo = own(new IcosahedronGeometry(0.0095, 1));
  const grainMat = own(new MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.9, metalness: 0 }));
  const grainMesh = new InstancedMesh(grainGeo, grainMat, MAX_CLIENTS * GRAINS_PER_GLASS);
  grainMesh.castShadow = false;
  grainMesh.frustumCulled = false;

  scene.add(capMesh, postMesh, neckMesh, coinMesh, contactMesh, grainMesh);
  for (const m of [capMesh, postMesh, neckMesh, coinMesh, contactMesh, grainMesh]) m.count = 0;
  // colours must exist before first use
  coinMesh.setColorAt(0, COIN_COLOR_GOLD);
  grainMesh.setColorAt(0, COIN_COLOR_GOLD);

  // highlight ring
  const hlGeo = own(new RingGeometry(0.52, 0.6, 72));
  const hlMat = own(new MeshBasicMaterial({ color: '#FFB020', transparent: true, opacity: 0.9, depthWrite: false }));
  const hlRing = new Mesh(hlGeo, hlMat);
  hlRing.rotation.x = -Math.PI / 2;
  hlRing.position.y = 0.004;
  hlRing.visible = false;
  hlRing.renderOrder = 2;
  scene.add(hlRing);

  // light motes
  const moteCount = 64;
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
    new PointsMaterial({
      map: moteTex,
      size: 0.055,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      blending: AdditiveBlending,
      sizeAttenuation: true,
      color: '#FFE9B8',
    }),
  );
  const motes = new Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  motes.renderOrder = 3;
  scene.add(motes);

  const hitGeo = own(new CylinderGeometry(0.5, 0.5, 1.7, 12));
  const hitMat = own(new MeshBasicMaterial({ visible: false }));

  // ----------------------------------------------------------------- camera
  const camera = new PerspectiveCamera(mobile ? 50 : 35, width / height, 0.1, 90);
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
  let activeKey: string | null = null; // hover || external highlight
  let hoverKey: string | null = null;
  let extKey: string | null = null;
  let disposed = false;
  let swayPrev = 0;

  const computePose = (n: number): CameraPose =>
    cameraPose(Math.max(1, n), mobile, (width - insetFor(width) - (mobile ? 0 : drawerCur)) / height);

  const applyPoseLimits = (): void => {
    controls.minDistance = Math.min(4.5, pose.distance * 0.7);
    controls.maxDistance = Math.max(10, pose.distance * 1.4);
    // keep the haze behind the hourglasses however far the camera has to pull back
    const fog = scene.fog as Fog;
    fog.near = Math.max(12, pose.distance + 5);
    fog.far = Math.max(36, pose.distance + 28);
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
      v.pileB.geometry.dispose();
      (v.pileB.material as Material).dispose();
      v.pileT?.geometry.dispose();
      scene.remove(v.group);
    }
    vis = [];
  };

  const makeLabel = (c: SceneClient): { obj: CSS2DObject; txt: HTMLElement } => {
    const wrap = document.createElement('div'); // CSS2DRenderer owns this element's `display`
    wrap.setAttribute('aria-hidden', 'true');
    const el = document.createElement('div');
    wrap.appendChild(el);
    const fs = mobile ? 10 : 12;
    el.style.cssText =
      `display:flex;align-items:center;gap:${mobile ? 4 : 6}px;padding:${mobile ? '3px 7px' : '4px 9px'};border-radius:999px;` +
      `background:rgba(6,71,74,0.90);color:#FFF6E6;font:600 ${fs}px/1.1 "Manrope Variable",Manrope,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;` +
      `white-space:nowrap;box-shadow:0 6px 16px rgba(5,59,61,0.28);backdrop-filter:blur(10px) saturate(140%);` +
      `-webkit-backdrop-filter:blur(10px) saturate(140%);pointer-events:none;user-select:none;`;
    const dot = document.createElement('span');
    dot.style.cssText = `width:${mobile ? 7 : 8}px;height:${mobile ? 7 : 8}px;border-radius:50%;background:${c.sandColor};box-shadow:0 0 0 1.5px rgba(255,246,230,0.55);flex:none;`;
    const txt = document.createElement('span');
    txt.textContent = truncateName(c.name, mobile ? 9 : 18);
    if (mobile) el.append(txt);
    else el.append(dot, txt);
    const obj = new CSS2DObject(wrap);
    obj.position.set(0, -0.0, 0.78);
    obj.center.set(0.5, 0);
    return { obj, txt };
  };

  const rebuild = (): void => {
    disposeVis();
    const n = visibleCount(clients.length);
    mobile = isMobileWidth(width);
    const slots = layoutSlots(n, mobile);
    const shown = clients.slice(0, n);
    shown.forEach((c, i) => {
      const group = new Group();
      group.position.set(slots[i].x, 0, slots[i].z);
      const glass = new Mesh(glassGeo, getGlassMat(c.confidence));
      glass.position.y = GLASS_Y;
      glass.renderOrder = 5;
      group.add(glass);

      const sandMat = createSandMaterial(c.sandColor, grainTex);
      const bot = buildBottomSand(c.openShare, c.openCount);
      const pileB = new Mesh(bot.geometry, sandMat);
      pileB.position.y = GLASS_Y + bot.baseY;
      pileB.castShadow = pileB.receiveShadow = true;
      group.add(pileB);

      const top = c.openCount > 0 ? buildTopSand(c.openShare, c.openCount) : null;
      let pileT: Mesh | null = null;
      let tFrom = 1;
      if (top) {
        pileT = new Mesh(top.geometry, sandMat);
        pileT.position.y = GLASS_Y + top.baseY;
        pileT.castShadow = pileT.receiveShadow = true;
        group.add(pileT);
        tFrom = Math.min(1.6, 0.66 / Math.max(0.05, top.topY - top.baseY));
        tFrom = Math.max(1, tFrom);
      }

      const hit = new Mesh(hitGeo, hitMat);
      hit.position.y = 0.8;
      hit.userData.key = c.key;
      group.add(hit);

      const { obj: label, txt: labelText } = makeLabel(c);
      group.add(label);

      scene.add(group);
      const coinCount = Math.min(c.openCount, 5);
      const med = c.medianDaysToPay;
      vis.push({
        client: c,
        index: i,
        slot: slots[i],
        group,
        glass,
        pileB,
        pileT,
        hit,
        label,
        labelText,
        bBase: bot.baseY,
        bApex: bot.apexY,
        tBase: top ? top.baseY : 0,
        tTop: top ? top.topY : 0,
        tFrom,
        coinCount,
        overdueCoins: Math.min(c.overdueCount, coinCount),
        hl: 0,
        fallSpeed: Math.min(1.6, Math.max(0.3, (0.9 * 30) / (med ?? 30))),
        scale: 1,
      });
    });

    // static per-instance colours
    let ci = 0;
    let gi = 0;
    const col = new Color();
    for (const v of vis) {
      for (let k = 0; k < v.coinCount; k++) {
        coinMesh.setColorAt(ci++, k < v.overdueCoins ? COIN_COLOR_OVERDUE : COIN_COLOR_GOLD);
      }
      col.set(v.client.sandColor);
      for (let j = 0; j < GRAINS_PER_GLASS; j++) grainMesh.setColorAt(gi++, col);
    }
    if (coinMesh.instanceColor) coinMesh.instanceColor.needsUpdate = true;
    if (grainMesh.instanceColor) grainMesh.instanceColor.needsUpdate = true;

    // shadow frustum and lights follow the layout
    const ext = layoutExtent(slots);
    const half = Math.max(3.2, Math.max(Math.abs(ext.minX), Math.abs(ext.maxX)) + 2.2, (ext.maxZ - ext.minZ) / 2 + 2.2);
    const cx = (ext.minX + ext.maxX) / 2;
    const cz = (ext.minZ + ext.maxZ) / 2;
    sun.target.position.set(cx, 0.6, cz);
    sun.position.set(cx + 5.5, 6.6, cz + 3.2);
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
    refreshInstances(introDone ? Infinity : performance.now() - tStart, performance.now());
    camera.updateMatrixWorld();
    updateLabelWidths();
    requestRender();
  };

  /** Shorten pills when neighbouring hourglasses get close on screen (many clients / drawer open). */
  let lastLabelChars = -1;
  const updateLabelWidths = (): void => {
    if (vis.length === 0) return;
    let chars = mobile ? 9 : 18;
    if (!mobile && vis.length > 1) {
      let minPitch = Infinity;
      for (let i = 0; i < vis.length - 1; i++) {
        const a = p3.set(vis[i].slot.x, 0, vis[i].slot.z).project(camera).x;
        const b = new Vector3(vis[i + 1].slot.x, 0, vis[i + 1].slot.z).project(camera).x;
        minPitch = Math.min(minPitch, Math.abs(b - a) * (width / 2));
      }
      chars = Math.max(6, Math.min(18, Math.floor((minPitch - 34) / 6.4)));
    }
    if (chars === lastLabelChars) return;
    lastLabelChars = chars;
    for (const v of vis) v.labelText.textContent = truncateName(v.client.name, chars);
  };

  // ------------------------------------------------------------- instances
  const mA = new Matrix4();
  const mB = new Matrix4();
  const q = new Quaternion();
  const e = new Euler();
  const p3 = new Vector3();
  const s3 = new Vector3();
  const ZERO = new Matrix4().makeScale(0, 0, 0);
  const Q_FLAT = new Quaternion().setFromEuler(new Euler(-Math.PI / 2, 0, 0));
  const Q_ID = new Quaternion();

  const putLocal = (target: InstancedMesh, idx: number, group: Matrix4, lx: number, ly: number, lz: number, qq: Quaternion, sc = 1): void => {
    p3.set(lx, ly, lz);
    s3.set(sc, sc, sc);
    mA.compose(p3, qq, s3);
    mB.multiplyMatrices(group, mA);
    target.setMatrixAt(idx, mB);
  };

  const refreshInstances = (t: number, now: number): void => {
    let cap = 0, post = 0, neck = 0, coin = 0, shadow = 0, grain = 0;
    for (const v of vis) {
      const appear = appearScale(t, v.index);
      v.hl += ((v.client.key === activeKey ? 1 : 0) - v.hl) * (reduced ? 1 : 0.22);
      if (Math.abs(v.hl - (v.client.key === activeKey ? 1 : 0)) < 0.002) v.hl = v.client.key === activeKey ? 1 : 0;
      v.scale = appear * (1 + 0.04 * v.hl);
      v.group.scale.setScalar(v.scale);
      v.group.updateMatrix();
      const G = v.group.matrix;
      for (const y of [CAP_BOTTOM_Y, CAP_TOP_Y]) putLocal(capMesh, cap++, G, 0, y, 0, Q_ID);
      for (const a of POST_ANGLES) putLocal(postMesh, post++, G, Math.cos(a) * POST_RADIUS, GLASS_Y, Math.sin(a) * POST_RADIUS, Q_ID);
      putLocal(neckMesh, neck++, G, 0, GLASS_Y, 0, Q_ID);
      putLocal(contactMesh, shadow++, G, 0, 0.003, 0, Q_FLAT);

      // sand piles
      v.pileB.scale.y = bottomPileScale(t);
      if (v.pileT) v.pileT.scale.y = topPileScale(t, v.tFrom);

      // coins
      const r = mulberry32(1000 + v.index * 17);
      for (let k = 0; k < v.coinCount; k++) {
        const yaw = (r() - 0.5) * 0.6;
        if (!coinVisible(t, k)) {
          coinMesh.setMatrixAt(coin++, ZERO);
          continue;
        }
        e.set(0, yaw, 0);
        q.setFromEuler(e);
        putLocal(coinMesh, coin++, G, 0.67, 0.0138 + k * 0.03 + coinDropOffset(t, k), 0.2, q, 1.25);
      }

      // falling grains
      if (!reduced && v.client.openCount > 0) {
        const topY = GLASS_Y - 0.01;
        const botY = GLASS_Y + v.bApex * bottomPileScale(t);
        const L = Math.max(0.05, topY - botY);
        const gr = mulberry32(300 + v.index * 31);
        for (let j = 0; j < GRAINS_PER_GLASS; j++) {
          const jx = (gr() - 0.5) * 0.012;
          const jz = (gr() - 0.5) * 0.012;
          if (t < INTRO_MS - 200) {
            grainMesh.setMatrixAt(grain++, ZERO);
            continue;
          }
          const s = (j / GRAINS_PER_GLASS + (now / 1000) * (v.fallSpeed / L)) % 1;
          putLocal(grainMesh, grain++, G, jx, topY - s * L, jz, Q_ID);
        }
      } else {
        for (let j = 0; j < GRAINS_PER_GLASS; j++) grainMesh.setMatrixAt(grain++, ZERO);
      }

      // label fade-in
      const la = clamp01((t - 500 - v.index * 70) / 500);
      (v.label.element.firstElementChild as HTMLElement).style.opacity = String(easeOutCubic(la));
    }
    capMesh.count = cap;
    postMesh.count = post;
    neckMesh.count = neck;
    coinMesh.count = coin;
    contactMesh.count = shadow;
    grainMesh.count = reduced ? 0 : grain;
    for (const m of [capMesh, postMesh, neckMesh, coinMesh, contactMesh, grainMesh]) m.instanceMatrix.needsUpdate = true;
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
    p3.set(v.slot.x, 1.62 * v.scale, v.slot.z).project(camera);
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

    refreshInstances(inIntro ? t : Infinity, now);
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
      capMesh.dispose(); postMesh.dispose(); neckMesh.dispose(); coinMesh.dispose(); contactMesh.dispose(); grainMesh.dispose();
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
