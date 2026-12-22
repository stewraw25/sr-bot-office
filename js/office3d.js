/* SR Bot Office — warm low-poly room for the office TV.
   Walk poses, flat desks and the toy rig are adapted from agent-office-3d
   (c) 2026 Jeffery Sha, MIT.
   Collaborators carry a handoff to the lead office, the way Hermes3D
   (c) 2026 Luke The Dev, MIT) sends people into a meeting — routed on a
   waypoint graph instead of that project's stair nav.
   Carpet zones and wood use the hermes-virtual-office material approach
   (c) 2026 Hermes Virtual Office Contributors, MIT).
   Desk life (walk to the chair when work starts, task bubbles, waiting
   and error badges, a glance and a stretch while idle, a cooler, a
   bookshelf, and a coat stand) borrows ideas from Pixel Agents
   (c) 2026 Pablo De Lucca, MIT). No pixel-art assets are copied.
   An optional ntfy.sh channel, named only by the URL hash, follows the
   status lines Stewart's bots already post. Licence texts: third_party/.
   Three.js (MIT) loads from jsDelivr.
   The flat fallback at /2d/ is separate and untouched.
   Status is read from status.json, or from the hash channel. Nothing here writes status. */
import * as THREE from 'three';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import {
  HIP_STAND, HIP_SIT, lambert, basic, woodTexture, labelMaterial, sharpen,
  screenTexture, drawScreen, makeRig, workstationGeos, badgeGeos, shinGeo, foreGeo, batch
} from './kit.js';
import { buildYard, stepYard } from './yard.js';
import { topicFromLocation, startLive } from './live.js';

const STALE_MS = 10 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const VISIT_MS = 4500;
const POLL_MS = 45000;
const FY = 0.08;

const DEPT = {
  kelvin: 'lead',
  sre: 'web', srs: 'web', src: 'web', reload: 'web', 'website-seo': 'web', 'seo-aeo': 'web',
  'stews-pa': 'office', eden: 'office', grace: 'office',
  'morgans-pa-jarvis': 'office', 'trip-planning-party-bot': 'office', 'bot-improver': 'office',
  phoenix: 'jobs', amber: 'jobs', vera: 'jobs',
  'sr-job-agent': 'jobs', 'sr-notes-agent': 'jobs', 'sr-eicr-agent': 'jobs',
  'sr-invoice-agent': 'jobs', 'sr-billing-checker': 'jobs', 'sr-planner-agent': 'jobs',
  'sr-oracle-agent': 'jobs', 'sr-tech-support-agent': 'jobs', seren: 'jobs',
  merlin: 'money', 'cash-desk': 'money', ledger: 'money', chief: 'money',
  'vat-desk': 'money', forge: 'money', cfo: 'money',
  cipher: 'research', atlas: 'research', scout: 'research', tide: 'research',
  'grok-bot-choices': 'study', challenge: 'study', pulse: 'study', '18th-edition': 'study',
  'disk-saver-1': 'house', 'disk-saver-2': 'house'
};
const ACCESSORY = {
  lead: 'star', web: 'monitor', office: 'phone', jobs: 'clip',
  money: 'coin', research: 'mag', study: 'book', house: 'duster'
};
const PALETTE = {
  lead: [0xf26b4a],
  web: [0x6c63ff, 0x4c6fff, 0x7a5af8, 0x5b8def, 0x8b7cf6, 0x3d4fd6],
  office: [0x2aa7b8, 0x3dbea0, 0x1f8a9a],
  jobs: [0xf08a2a, 0xe06a3a, 0xf0b03a, 0xd4654a, 0xe8943a, 0xc46b3a, 0xf2a15a, 0xb85a38, 0xe07a55, 0xd98a4a, 0xc47a4a, 0xe0a060],
  money: [0x3cbe6e, 0x2f9e5a, 0x6dce4a, 0x1f8a4e, 0x49b86a, 0x2e8f5a, 0x7ed957],
  research: [0x3ec6e0, 0x4aa3e8, 0x2fbfc4, 0x5b7cfa],
  study: [0xf0c14e, 0xe0b03a, 0xf2d36a, 0xd4a24a],
  house: [0x8a9a4a, 0x6d7a3e]
};
const DEPT_NAME = {
  lead: 'Lead',
  web: 'Websites / SEO / Social',
  office: 'Office & Phones',
  jobs: 'Jobs',
  money: 'Money',
  research: 'Research',
  study: 'Study',
  house: 'Housekeeping'
};
const ORDER = ['lead', 'web', 'office', 'jobs', 'money', 'research', 'study', 'house'];
const STATE_WORD = {
  working: 'Working', idle: 'Idle', collaborating: 'Together', offline: 'Offline',
  waiting_user: 'Waiting', error: 'Error', done: 'Done'
};
const SIM_TASKS = [
  'Weekly SEO check', 'Inbox tidy', 'Call notes', 'Diary skim', 'Market scan',
  'Backtest review', 'Macro notes', 'Keyword pass', 'Site check', 'Desk research',
  'Statement run', 'Job notes', 'Cert booking', 'Risk scan', 'Overnight digest'
];
const SIM_WAIT = ['Need a decision', 'Which option?', 'Waiting for you'];
const SIM_ERR = ['Could not finish', 'Step failed', 'Try that again'];
const SIM_DONE = ['Report sent', 'Draft ready', 'Task closed'];
const ON_COLORS = [0x46e08a, 0x3ec6e0, 0x8fd46a, 0x5b9bff];
const BADGE_COLOR = {
  monitor: 0x39c6e0, phone: 0x22262c, clip: 0xf2e2c4, coin: 0xe2b340,
  mag: 0xd8dde3, book: 0x243a6b, duster: 0xf0d36a, star: 0xf0c14e
};

const ZONE_DEFS = [
  { id: 'lead', title: 'LEAD', color: 0x2a3348, x0: -11.55, x1: -7.15, z0: -7.75, z1: -3.65, lx: -9.35, lz: -4.3, lw: 2.5, ld: 0.7 },
  { id: 'web', title: 'WEBSITES · SEO · SOCIAL', color: 0x5b4ec4, x0: -6.55, x1: 4.85, z0: -7.75, z1: -3.65, lx: -0.85, lz: -4.55, lw: 6.6, ld: 0.85 },
  { id: 'research', title: 'RESEARCH', color: 0x3a74c4, x0: 5.45, x1: 11.55, z0: -7.75, z1: -3.65, lx: 8.15, lz: -4.55, lw: 3.3, ld: 0.8 },
  { id: 'office', title: 'OFFICE & PHONES', color: 0x2c7f90, x0: -11.55, x1: -7.15, z0: -3.05, z1: 2.25, lx: -9.35, lz: 0.2, lw: 3.2, ld: 0.75 },
  { id: 'money', title: 'MONEY', color: 0x2e9a58, x0: 5.45, x1: 11.55, z0: -3.05, z1: 2.25, lx: 8.5, lz: 0.9, lw: 3.1, ld: 0.8 },
  { id: 'study', title: 'STUDY', color: 0xc48a3a, x0: -11.55, x1: -7.15, z0: 2.85, z1: 8.15, lx: -9.35, lz: 6.6, lw: 2.6, ld: 0.75 },
  { id: 'house', title: 'HOUSEKEEPING', color: 0x7c8a42, x0: -6.55, x1: -2.35, z0: 2.85, z1: 8.15, lx: -4.45, lz: 6.4, lw: 3.3, ld: 0.72 },
  { id: 'jobs', title: 'JOBS', color: 0xd07a32, x0: -1.75, x1: 11.55, z0: 2.85, z1: 8.15, lx: 4.9, lz: 6.75, lw: 3.4, ld: 0.8 }
];
const LOUNGE = { x: -0.85, z: -0.4, disc: 1.55 };
const HAND_SPOTS = [
  { x: -11.05, z: -3.35 }, { x: -10.25, z: -3.35 }, { x: -9.45, z: -3.35 },
  { x: -8.65, z: -3.35 }, { x: -7.85, z: -3.35 },
  { x: -6.85, z: -2.5 }, { x: -6.85, z: -1.6 }, { x: -6.85, z: -0.7 }
];
const KELVIN_FOCUS = { x: -9.35, z: -6.4 };
const SKY = {
  night: { bg: 0x12182c, fog: 0x12182c, sky: 0x243456, ground: 0x1a140e, sun: 0x9aafd0, dir: 0.22, hemi: 0.28, fill: 0.08, interior: 1.55 },
  dawn: { bg: 0xf0b48a, fog: 0xe7b090, sky: 0xffc9a4, ground: 0x6a5038, sun: 0xffc090, dir: 0.7, hemi: 0.55, fill: 0.28, interior: 0.25 },
  day: { bg: 0x8ec8ef, fog: 0x9ec8ea, sky: 0xfff6ea, ground: 0xc4a07a, sun: 0xfff4dd, dir: 0.78, hemi: 0.95, fill: 0.38, interior: 0.12 },
  dusk: { bg: 0xe07a4a, fog: 0xd88860, sky: 0xf0a070, ground: 0x5a4030, sun: 0xffb070, dir: 0.55, hemi: 0.48, fill: 0.22, interior: 0.45 }
};

const params = new URLSearchParams(location.search);
const liveTopic = topicFromLocation(location);
const liveMode = !!liveTopic;
let simulating = !liveMode && (params.get('simulate') === '1' || params.get('simulate') === 'true' || params.get('demo') === '1' || params.get('demo') === 'true');
let skyLock = params.get('sky');
if (skyLock === 'evening') skyLock = 'dusk';
if (!['night', 'dawn', 'day', 'dusk'].includes(skyLock)) skyLock = null;
const SHOW_FPS = params.has('fps') || params.has('debug');

const view = document.getElementById('view');
const countsEl = document.getElementById('counts');
const clockEl = document.getElementById('clock');
const liveEl = document.getElementById('live');
const simPill = document.getElementById('sim-pill');
const simBtn = document.getElementById('simbtn');
const rosterEl = document.getElementById('roster-list');
const activityEl = document.getElementById('activity');
const fpsEl = document.getElementById('fps');
const fullBtn = document.getElementById('fullbtn');

const agents = [];
const byId = new Map();
const obstacles = [];
let graph = [];
let botMeshes = [];
let screenMesh = null;
let chairMesh = null;
let lampShade = null;
let lampPole = null;
let lampMat = null;
let ringMesh = null;
let lastStatus = null;
let feedOk = true;
const liveEntries = new Map();
const liveHistory = [];
let liveTimer = 0;
let liveHandle = null;
let liveBursts = 0;
let hoverId = null;
let pinned = null;
let sig = '';
let loungeSeats = [];
const lampColor = new THREE.Color();
const flickerA = new THREE.Color();
const flickerB = new THREE.Color(0xf3fff6);
let serverLamps = [];
let wallScreens = [];
let shadowsOn = true;
let lowFps = 0;
let frames = 0;
let fpsStamp = 0;
let fps = 60;
let lastMinute = -1;

const scene = new THREE.Scene();
scene.background = new THREE.Color(SKY.day.bg);
scene.fog = new THREE.Fog(SKY.day.fog, 78, 150);
const camera = new THREE.PerspectiveCamera(43, 1, 0.1, 260);
camera.position.set(2.2, 24.5, 25.5);
camera.lookAt(-0.4, 0.15, 1.4);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
view.appendChild(renderer.domElement);

const labelRenderer = new CSS2DRenderer();
labelRenderer.domElement.className = 'labels';
view.appendChild(labelRenderer.domElement);

const hemi = new THREE.HemisphereLight(SKY.day.sky, SKY.day.ground, SKY.day.hemi);
scene.add(hemi);
const dir = new THREE.DirectionalLight(SKY.day.sun, SKY.day.dir);
dir.position.set(10, 18, 12);
dir.castShadow = true;
dir.shadow.mapSize.set(1024, 1024);
dir.shadow.camera.left = -16;
dir.shadow.camera.right = 16;
dir.shadow.camera.top = 14;
dir.shadow.camera.bottom = -14;
dir.shadow.camera.near = 2;
dir.shadow.camera.far = 42;
dir.shadow.bias = -0.0004;
scene.add(dir);
scene.add(dir.target);
dir.target.position.set(-1, 0, -1);
const fill = new THREE.DirectionalLight(0xfff1dc, SKY.day.fill);
fill.position.set(4, 10, 16);
scene.add(fill);

const office = new THREE.Group();
office.position.y = FY;
scene.add(office);
const interior = new THREE.PointLight(0xffe2b8, SKY.day.interior, 28, 2);
interior.position.set(-1, 3.4, 0);
office.add(interior);

const sun = new THREE.Mesh(new THREE.SphereGeometry(1.3, 14, 10), basic(0xfff3c4));
sun.position.set(-6, 15, -24);
scene.add(sun);

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const dummy = new THREE.Object3D();

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function deptOf(bot) {
  if (DEPT[bot.id]) return DEPT[bot.id];
  return bot.team === 'buzz' ? 'jobs' : 'study';
}
function shortName(name) {
  if (name.startsWith('SR-')) return name.replace(/^SR-/, '').replace(/-Agent$/, '').split('-')[0];
  if (name.length <= 14) return name;
  return name.slice(0, 13) + '…';
}
function angLerp(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * Math.min(1, t);
}
function put(mesh, i, x, y, z, s = 1, ry = 0) {
  dummy.position.set(x, y, z);
  dummy.rotation.set(0, ry, 0);
  dummy.scale.setScalar(s);
  dummy.updateMatrix();
  mesh.setMatrixAt(i, dummy.matrix);
  mesh.instanceMatrix.needsUpdate = true;
}

function londonParts(date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London', weekday: 'short', day: 'numeric', month: 'short',
    hour: 'numeric', minute: 'numeric', hourCycle: 'h23'
  }).formatToParts(date);
  const get = (type) => (parts.find((p) => p.type === type) || {}).value || '';
  let hour = Number(get('hour'));
  if (!Number.isFinite(hour)) hour = 12;
  return {
    hour: ((hour % 24) + 24) % 24,
    minute: Number(get('minute')) || 0,
    label: (get('weekday') + ' ' + get('day') + ' ' + get('month')).replace(/,/g, '')
  };
}
function londonTime(date) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).format(date);
}
function skyPhase(hour) {
  if (hour >= 20 || hour < 5) return 'night';
  if (hour < 8) return 'dawn';
  if (hour >= 17) return 'dusk';
  return 'day';
}
function updateSky(parts) {
  const phase = skyLock || skyPhase(parts.hour);
  const look = SKY[phase];
  scene.background.set(look.bg);
  scene.fog.color.set(look.fog);
  hemi.color.set(look.sky);
  hemi.groundColor.set(look.ground);
  hemi.intensity = look.hemi;
  dir.color.set(look.sun);
  dir.intensity = look.dir;
  fill.intensity = look.fill;
  interior.intensity = look.interior;
  sun.visible = phase !== 'night';
  document.querySelectorAll('#skybar button').forEach((btn) => {
    const key = btn.dataset.sky;
    const on = key === 'now' ? !skyLock : (key === 'evening' ? skyLock === 'dusk' : skyLock === key);
    btn.classList.toggle('on', on);
  });
}

function resize() {
  const w = view.clientWidth || 1;
  const h = view.clientHeight || 1;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  labelRenderer.setSize(w, h);
}

function addCarpet(def) {
  const w = def.x1 - def.x0;
  const d = def.z1 - def.z0;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.025, d), lambert(def.color));
  mesh.position.set((def.x0 + def.x1) / 2, 0.02, (def.z0 + def.z1) / 2);
  mesh.receiveShadow = true;
  office.add(mesh);
  const mat = labelMaterial(def.color, def.title, false);
  sharpen(renderer, mat.map);
  const label = new THREE.Mesh(new THREE.PlaneGeometry(def.lw, def.ld), mat);
  label.rotation.x = -Math.PI / 2;
  label.position.set(def.lx, 0.045, def.lz);
  label.receiveShadow = true;
  office.add(label);
  obstacles.push({
    type: 'rect',
    x0: def.lx - def.lw / 2 - 0.12,
    x1: def.lx + def.lw / 2 + 0.12,
    z0: def.lz - def.ld / 2 - 0.12,
    z1: def.lz + def.ld / 2 + 0.12
  });
}

function desksFor(def, n) {
  const labelNorth = def.lz - def.ld / 2;
  const zStart = def.z0 + 0.95;
  const zLimit = labelNorth - 0.9;
  const width = def.x1 - def.x0 - 0.7;
  let cols = Math.max(1, Math.min(n, Math.floor(width / 1.12)));
  let rows = Math.ceil(n / cols);
  while (rows > 1 && zStart + (rows - 1) * 1.32 > zLimit && cols < n) {
    cols += 1;
    rows = Math.ceil(n / cols);
  }
  const seats = [];
  for (let i = 0; i < n; i++) {
    const c = i % cols;
    const r = Math.floor(i / cols);
    seats.push({
      x: def.x0 + 0.35 + width * ((c + 0.5) / cols),
      z: zStart + r * 1.32,
      face: 0
    });
  }
  return seats;
}

function buildShell() {
  const wood = new THREE.MeshLambertMaterial({ map: sharpen(renderer, woodTexture()) });
  const side = lambert(0x6a432c);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(24.6, 0.24, 17.3), [side, side, wood, side, side, side]);
  slab.position.set(0, -0.12, 0.2);
  slab.receiveShadow = true;
  office.add(slab);

  const frame = lambert(0x2c261f);
  const glassMat = basic(0xd7eef8);
  glassMat.transparent = true;
  glassMat.opacity = 0.2;
  glassMat.depthWrite = false;
  glassMat.side = THREE.DoubleSide;
  const leadGlass = basic(0xd7eef8);
  leadGlass.transparent = true;
  leadGlass.opacity = 0.1;
  leadGlass.depthWrite = false;
  leadGlass.side = THREE.DoubleSide;

  const north = new THREE.Mesh(new THREE.BoxGeometry(24.4, 0.22, 0.18), frame);
  north.position.set(0, 0.45, -8.55);
  office.add(north);
  const header = new THREE.Mesh(new THREE.BoxGeometry(24.4, 0.14, 0.2), frame);
  header.position.set(0, 2.35, -8.55);
  office.add(header);
  const nglass = new THREE.Mesh(new THREE.PlaneGeometry(23.6, 1.7), glassMat);
  nglass.position.set(0, 1.4, -8.5);
  office.add(nglass);
  const mullionGeo = new THREE.BoxGeometry(0.08, 2.2, 0.16);
  const northXs = [];
  for (let x = -12; x <= 12; x += 1.75) northXs.push(x);
  const northMullions = new THREE.InstancedMesh(mullionGeo, frame, northXs.length);
  northMullions.frustumCulled = false;
  const mullionM = new THREE.Matrix4();
  northXs.forEach((x, i) => {
    mullionM.makeTranslation(x, 1.2, -8.55);
    northMullions.setMatrixAt(i, mullionM);
  });
  office.add(northMullions);

  const westHead = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 17.1), frame);
  westHead.position.set(-12.15, 2.35, 0.2);
  office.add(westHead);
  const wsill = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 17.1), frame);
  wsill.position.set(-12.15, 0.45, 0.2);
  office.add(wsill);
  const wglass = new THREE.Mesh(new THREE.PlaneGeometry(16.4, 1.7), glassMat);
  wglass.rotation.y = Math.PI / 2;
  wglass.position.set(-12.08, 1.4, 0.2);
  office.add(wglass);
  const westZs = [];
  for (let z = -8.2; z <= 8.4; z += 1.75) westZs.push(z);
  const westMullions = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 2.2, 0.08), frame, westZs.length);
  westMullions.frustumCulled = false;
  westZs.forEach((z, i) => {
    mullionM.makeTranslation(-12.15, 1.2, z);
    westMullions.setMatrixAt(i, mullionM);
  });
  office.add(westMullions);

  const kneeS = new THREE.Mesh(new THREE.BoxGeometry(24.4, 0.36, 0.16), lambert(0x8a5a34));
  kneeS.position.set(0, 0.18, 8.75);
  office.add(kneeS);
  const kneeE = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 17.2), lambert(0x8a5a34));
  kneeE.position.set(12.2, 0.21, 0.2);
  office.add(kneeE);

  const roof = lambert(0x1c2822);
  const capN = new THREE.Mesh(new THREE.BoxGeometry(25.4, 0.18, 1.6), roof);
  capN.position.set(0, 2.95, -9.45);
  capN.rotation.x = -0.42;
  office.add(capN);
  const capW = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.16, 18.2), roof);
  capW.position.set(-13.05, 2.82, 0.2);
  capW.rotation.z = 0.45;
  office.add(capW);

  [ [-8, 10.15], [-2.6, 10.15], [2.8, 10.15], [8.2, 10.15] ].forEach(([x, z]) => {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.22, 12), lambert(0x161616));
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(x, 0.5 - FY, z);
    office.add(wheel);
  });

  const glassFrame = lambert(0x243044);
  const lead = ZONE_DEFS[0];
  const gh = 1.55;
  const edges = [
    { x: (lead.x0 + lead.x1) / 2, z: lead.z0, w: lead.x1 - lead.x0, rot: 0, gap: false },
    { x: lead.x0, z: (lead.z0 + lead.z1) / 2, w: lead.z1 - lead.z0, rot: Math.PI / 2, gap: false },
    { x: lead.x1, z: (lead.z0 + lead.z1) / 2, w: lead.z1 - lead.z0, rot: Math.PI / 2, gap: false }
  ];
  edges.forEach((e) => {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(e.w, gh), leadGlass);
    pane.position.set(e.x, gh / 2, e.z);
    pane.rotation.y = e.rot;
    office.add(pane);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(e.w, 0.06, 0.06), glassFrame);
    bar.position.set(e.x, gh, e.z);
    bar.rotation.y = e.rot;
    office.add(bar);
  });
  const doorW = 0.95;
  const southW = (lead.x1 - lead.x0 - doorW) / 2;
  [-1, 1].forEach((s) => {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(southW, gh), leadGlass);
    pane.position.set((lead.x0 + lead.x1) / 2 + s * (doorW / 2 + southW / 2), gh / 2, lead.z1);
    office.add(pane);
  });

  ZONE_DEFS.forEach(addCarpet);
  const discMat = labelMaterial(0x1e9a68, 'LOUNGE', true);
  sharpen(renderer, discMat.map);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(LOUNGE.disc, 40), discMat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.set(LOUNGE.x, 0.04, LOUNGE.z);
  disc.receiveShadow = true;
  office.add(disc);
  obstacles.push({ type: 'circle', x: LOUNGE.x, z: LOUNGE.z, r: LOUNGE.disc + 0.15 });

  buildProps();
}

function buildProps() {
  const potGeo = new THREE.CylinderGeometry(0.16, 0.12, 0.24, 7);
  const leafGeo = new THREE.IcosahedronGeometry(0.22, 0);
  const spots = [
    [-11.15, -7.35, 1], [11.05, -7.35, 1], [11.05, 7.7, 0.9], [-11.15, 7.7, 0.9],
    [-10.9, -0.9, 0.75], [2.6, 1.55, 0.85], [-3.4, 1.7, 0.8], [7.2, 2.55, 0.7]
  ];
  const pots = batch(potGeo, lambert(0xf7f4ef), spots.length, false);
  const leaves = batch(leafGeo, lambert(0x3f9a45), spots.length * 2, false);
  scene.add(pots, leaves);
  spots.forEach(([x, z, s], i) => {
    put(pots, i, x, FY + 0.12 * s, z, s);
    put(leaves, i * 2, x, FY + 0.38 * s, z, s);
    put(leaves, i * 2 + 1, x + 0.08 * s, FY + 0.52 * s, z + 0.04, s * 0.7);
  });

  buildLoungeSofas();

  const lamp = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.15, 6), lambert(0x2a241e));
  pole.position.y = 0.58;
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.22, 7), new THREE.MeshLambertMaterial({ color: 0xf0e2b8, emissive: 0xf0d7a0, emissiveIntensity: 0.35 }));
  shade.position.y = 1.2;
  lamp.add(pole, shade);
  lamp.position.set(2.55, 0, 1.85);
  office.add(lamp);

  const counter = new THREE.Group();
  counter.add(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.72, 1.3), lambert(0xf3efe8))).position.y = 0.36;
  const machine = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.36), lambert(0x2a3038));
  machine.position.set(0, 0.9, -0.25);
  counter.add(machine);
  const mug = lambert(0xf7f7f5);
  for (let i = 0; i < 3; i++) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.1, 8), mug);
    cup.position.set(-0.18 + i * 0.16, 0.78, 0.3);
    counter.add(cup);
  }
  counter.position.set(-11.05, 0, -1.05);
  office.add(counter);

  const rack = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.4, 0.38), lambert(0x171b22));
  box.position.y = 0.72;
  rack.add(box);
  for (let i = 0; i < 8; i++) {
    const lampMat = new THREE.MeshLambertMaterial({
      color: 0x102018,
      emissive: i % 2 ? 0x39ff7a : 0xffb03a,
      emissiveIntensity: 0.35
    });
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.02), lampMat);
    bulb.position.set(0, 0.28 + i * 0.13, 0.2);
    rack.add(bulb);
    serverLamps.push(lampMat);
  }
  rack.position.set(11.15, 0, -7.35);
  office.add(rack);

  [{ x: 6.7, accent: '#46e08a' }, { x: 9.3, accent: '#7ec8ff' }].forEach((spec) => {
    const screen = screenTexture();
    screen.accent = spec.accent;
    sharpen(renderer, screen.tex);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.76), new THREE.MeshBasicMaterial({ map: screen.tex }));
    panel.position.set(spec.x, 1.55, -7.55);
    office.add(panel);
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.86, 0.05), lambert(0x1a1e24));
    bezel.position.set(spec.x, 1.55, -7.6);
    office.add(bezel);
    wallScreens.push(screen);
  });
  addLifeProps();
}

/* Water cooler, bookshelf, and coat stand. The idea of a break corner
   and a little storage comes from Pixel Agents' furniture. These are
   original boxes, and they sit off the carpet titles. */
function addLifeProps() {
  const cooler = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.7, 0.32), lambert(0xd5dee6));
  body.position.y = 0.42;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.34), lambert(0x3d8fd0));
  cap.position.y = 0.82;
  const tap = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.08), lambert(0xb7c0c8));
  tap.position.set(0, 0.58, 0.18);
  cooler.add(body, cap, tap);
  cooler.position.set(-11.15, 0, 1.55);
  office.add(cooler);

  const shelf = new THREE.Group();
  const bookcase = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.7, 0.26), lambert(0x6a432c));
  bookcase.position.y = 0.38;
  shelf.add(bookcase);
  [0xc4483a, 0x2f6f86, 0xe0b03a, 0x3c6b4a, 0x243a6b].forEach((hex, i) => {
    const book = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, 0.18), lambert(hex));
    book.position.set(-0.32 + i * 0.16, 0.6, 0.01);
    shelf.add(book);
  });
  shelf.position.set(-9.15, 0, 7.82);
  office.add(shelf);

  const coat = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.02, 6), lambert(0x2a241e));
  pole.position.y = 0.51;
  const hook = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.045, 0.045), lambert(0x2a241e));
  hook.position.y = 1.0;
  const jacket = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.42, 0.07), lambert(0x1f4f86));
  jacket.position.set(-0.1, 0.7, 0.02);
  coat.add(pole, hook, jacket);
  coat.position.set(10.15, 0, 7.72);
  office.add(coat);
}

function buildGraph() {
  const nodes = [];
  const line = (x0, z0, x1, z1, step) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.ceil(len / step));
    for (let i = 0; i <= n; i++) nodes.push({ x: x0 + (x1 - x0) * i / n, z: z0 + (z1 - z0) * i / n });
  };
  line(-11.2, -3.35, 11.2, -3.35, 1.55);
  line(-11.2, 2.55, 11.2, 2.55, 1.55);
  line(-6.85, -7.2, -6.85, 7.7, 1.55);
  line(5.15, -7.2, 5.15, 7.7, 1.55);
  line(-11.2, -7.15, -7.4, -7.15, 1.4);
  line(-6.2, -7.15, 4.5, -7.15, 1.55);
  line(5.7, -7.15, 10.6, -7.15, 1.4);
  line(-11.2, -2.45, -7.4, -2.45, 1.4);
  line(5.7, -2.45, 11.1, -2.45, 1.4);
  line(-11.2, 3.35, -7.4, 3.35, 1.4);
  line(-6.2, 3.35, -2.6, 3.35, 1.3);
  line(-1.4, 3.35, 11.1, 3.35, 1.55);
  graph = nodes;
}

function segmentBlocked(a, b) {
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = a.x + (b.x - a.x) * t;
    const z = a.z + (b.z - a.z) * t;
    for (const o of obstacles) {
      if (o.type === 'circle') {
        const dx = x - o.x;
        const dz = z - o.z;
        if (dx * dx + dz * dz < o.r * o.r) return true;
      } else if (x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1) return true;
    }
  }
  return false;
}

function route(from, to) {
  if (!segmentBlocked(from, to)) return [to];
  const nodes = graph;
  const all = nodes.concat([from, to]);
  const start = nodes.length;
  const goal = nodes.length + 1;
  const adj = Array.from({ length: all.length }, () => []);
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const dx = nodes[i].x - nodes[j].x;
      const dz = nodes[i].z - nodes[j].z;
      if (dx * dx + dz * dz > 2.35 * 2.35) continue;
      if (segmentBlocked(nodes[i], nodes[j])) continue;
      adj[i].push(j);
      adj[j].push(i);
    }
  }
  [[start, from], [goal, to]].forEach(([idx, pt]) => {
    let best = 0;
    let bestD = Infinity;
    for (let j = 0; j < nodes.length; j++) {
      const d = Math.hypot(nodes[j].x - pt.x, nodes[j].z - pt.z);
      if (d < bestD) { bestD = d; best = j; }
      if (d < 4.4 && !segmentBlocked(pt, nodes[j])) {
        adj[idx].push(j);
        adj[j].push(idx);
      }
    }
    if (!adj[idx].length) {
      adj[idx].push(best);
      adj[best].push(idx);
    }
  });
  const prev = new Array(all.length).fill(-1);
  const q = [start];
  prev[start] = start;
  while (q.length) {
    const cur = q.shift();
    if (cur === goal) break;
    for (const n of adj[cur]) if (prev[n] < 0) { prev[n] = cur; q.push(n); }
  }
  if (prev[goal] < 0) return [to];
  const path = [];
  let cur = goal;
  const guard = new Set();
  while (cur !== start && !guard.has(cur)) {
    guard.add(cur);
    if (cur !== goal) path.push(all[cur]);
    cur = prev[cur];
  }
  path.reverse();
  path.push(to);
  return path;
}

function buildLoungeSofas() {
  const specs = [
    { x: -3.4, z: -0.4, ry: Math.PI / 2 },
    { x: 1.7, z: -0.4, ry: -Math.PI / 2 },
    { x: -0.85, z: -2.9, ry: 0 },
    { x: -0.85, z: 2.05, ry: Math.PI }
  ];
  const n = specs.length;
  const wide = 2.15;
  const seatM = new THREE.InstancedMesh(new THREE.BoxGeometry(wide, 0.24, 0.52), lambert(0x1aa890), n);
  const backM = new THREE.InstancedMesh(new THREE.BoxGeometry(wide, 0.72, 0.12), lambert(0x12786a), n);
  const armM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.32, 0.52), lambert(0x1aa890), n * 2);
  [seatM, backM, armM].forEach((mesh) => { mesh.frustumCulled = false; });
  const seats = [];
  specs.forEach((spec, i) => {
    const c = Math.cos(spec.ry);
    const s = Math.sin(spec.ry);
    const putLocal = (mesh, index, lx, ly, lz) => {
      dummy.position.set(spec.x + lx * c + lz * s, ly, spec.z - lx * s + lz * c);
      dummy.rotation.set(0, spec.ry, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    };
    putLocal(seatM, i, 0, 0.3, 0);
    putLocal(backM, i, 0, 0.72, -0.24);
    putLocal(armM, i * 2, -wide / 2 + 0.06, 0.42, 0);
    putLocal(armM, i * 2 + 1, wide / 2 - 0.06, 0.42, 0);
    [-0.64, 0, 0.64].forEach((lx) => {
      const lz = -0.02;
      seats.push({
        x: spec.x + lx * c + lz * s,
        z: spec.z - lx * s + lz * c,
        face: spec.ry
      });
    });
  });
  office.add(seatM, backM, armM);
  loungeSeats = seats;
}

const ACTIVE = new Set(['working', 'collaborating', 'waiting_user', 'error', 'done']);

function clipTask(text) {
  return String(text || '').replace(/\s+/g, ' ').trim().slice(0, 40);
}

function effective(entry) {
  if (!entry || typeof entry !== 'object') return { state: 'idle', task: '', with: [] };
  const state = entry.state;
  if (state === 'offline') return { state: 'offline', task: clipTask(entry.task), with: [] };
  if (state === 'idle') return { state: 'idle', task: '', with: [] };
  if (!ACTIVE.has(state)) return { state: 'idle', task: '', with: [] };
  const t = Date.parse(entry.updated_at || '');
  if (!Number.isFinite(t) || Date.now() - t > STALE_MS) return { state: 'idle', task: '', with: [] };
  return {
    state,
    task: clipTask(entry.task || entry.step),
    with: Array.isArray(entry.with) ? entry.with.map(String) : []
  };
}

function simFor(bot, now) {
  if (bot.id === 'sr-planner-agent') return { state: 'offline', task: 'Parked', with: [] };
  if (bot.id === 'kelvin') return { state: 'working', task: 'Weekly SEO check', with: [] };
  const bucket = Math.floor(now / 28000);
  const n = (hash(bot.id) + bucket * 3) % 12;
  const task = SIM_TASKS[hash(bot.id + ':' + bucket) % SIM_TASKS.length];
  if (n < 6) return { state: 'working', task, with: [] };
  if (n < 8) return { state: 'collaborating', task: 'Handoff to lead', with: ['kelvin'] };
  if (n === 8) return { state: 'waiting_user', task: SIM_WAIT[hash(bot.id + ':w:' + bucket) % SIM_WAIT.length], with: [] };
  if (n === 9) return { state: 'error', task: SIM_ERR[hash(bot.id + ':e:' + bucket) % SIM_ERR.length], with: [] };
  if (n === 10) return { state: 'done', task: SIM_DONE[hash(bot.id + ':d:' + bucket) % SIM_DONE.length], with: [] };
  return { state: 'idle', task: '', with: [] };
}

/* Lounge only when it is honest and the office would not look abandoned.
   Fresh working/collaborating always stay at a desk (a collaborator may
   step over to Kelvin and come back). Offline bots sit on a sofa.
   Buzz with no report, or none in 24h, sit on a sofa — that is Stewart's
   example for Phoenix and the jobs group. Everyone else with an old or
   missing report sits calmly at their own desk, lamp off. Never mark a
   stale task as working. */
function parkedFor(bot, entry, next, sim) {
  if (next.state === 'working' || next.state === 'collaborating' || next.state === 'waiting_user' || next.state === 'error' || next.state === 'done') return false;
  if (next.state === 'offline') return true;
  if (sim) return false;
  if (bot.team !== 'buzz') return false;
  if (liveMode && !entry) return false;
  const at = entry ? Date.parse(entry.updated_at || '') : NaN;
  return !Number.isFinite(at) || Date.now() - at > DAY_MS;
}

function aisleNear(bot) {
  if (bot.approach) return bot.approach;
  let best = null;
  let bestD = Infinity;
  graph.forEach((node) => {
    const d = Math.hypot(node.x - bot.desk.x, node.z - bot.desk.z);
    if (d < 0.55) return;
    if (d < bestD) { bestD = d; best = node; }
  });
  bot.approach = best
    ? { x: best.x, z: best.z, face: Math.atan2(bot.desk.x - best.x, bot.desk.z - best.z) }
    : { x: bot.desk.x, z: bot.desk.z - 1.05, face: 0 };
  return bot.approach;
}

function deskHot(bot) {
  return bot.state === 'working' || bot.state === 'collaborating' || bot.state === 'waiting_user' || bot.state === 'error' || bot.state === 'done';
}

function targetFor(bot) {
  if (bot.visit && (bot.visit.phase === 'walk' || bot.visit.phase === 'dwell')) {
    return bot.handoff || bot.desk;
  }
  return bot.parked ? bot.lounge : bot.desk;
}

function nearSpot(bot, spot) {
  if (!spot) return false;
  return Math.hypot(bot.rig.root.position.x - spot.x, bot.rig.root.position.z - spot.z) < 0.22;
}

function go(bot, dest) {
  if (!dest) return;
  const same = bot.dest && Math.hypot(bot.dest.x - dest.x, bot.dest.z - dest.z) < 0.08;
  if (same && (bot.settled || bot.path.length)) return;
  bot.dest = dest;
  bot.path = route(
    { x: bot.rig.root.position.x, z: bot.rig.root.position.z },
    { x: dest.x, z: dest.z }
  );
  bot.settled = false;
}

function tickVisit(bot, nowMs) {
  const collab = bot.state === 'collaborating' && bot.id !== 'kelvin';
  if (!collab) return;
  if (!bot.visit) bot.visit = { phase: 'walk', sent: false };
  if (bot.visit.phase === 'walk') {
    if (!bot.visit.sent) {
      bot.visit.sent = true;
      go(bot, bot.handoff || bot.desk);
    } else if (bot.settled && nearSpot(bot, bot.handoff)) {
      bot.visit = { phase: 'dwell', until: nowMs + VISIT_MS };
    }
  } else if (bot.visit.phase === 'dwell' && nowMs >= bot.visit.until) {
    bot.visit = { phase: 'return' };
    go(bot, bot.desk);
  } else if (bot.visit.phase === 'return' && bot.settled && nearSpot(bot, bot.desk)) {
    bot.visit = { phase: 'home' };
  }
}

function lampHex(bot) {
  if (bot.state === 'waiting_user') return 0xf0b03a;
  if (bot.state === 'error') return 0xe24b4b;
  if (bot.state === 'done') return 0x5b9bff;
  return bot.hex;
}

function placeLamp(bot) {
  if (!lampShade) return;
  const on = bot.state === 'working' || bot.state === 'collaborating' || bot.state === 'waiting_user' || bot.state === 'error';
  const x = bot.desk.x + 0.4;
  const z = bot.desk.z + 0.32;
  dummy.position.set(x, on ? FY + 0.82 : -6, z);
  dummy.rotation.set(Math.PI, 0, 0);
  dummy.scale.set(1, 1, 1);
  dummy.updateMatrix();
  lampShade.setMatrixAt(bot.index, dummy.matrix);
  dummy.rotation.set(0, 0, 0);
  dummy.position.set(x, on ? FY + 0.68 : -6, z);
  dummy.updateMatrix();
  lampPole.setMatrixAt(bot.index, dummy.matrix);
  dummy.rotation.set(0, 0, 0);
  lampColor.setHex(lampHex(bot));
  lampShade.setColorAt(bot.index, lampColor);
  if (!ringMesh) return;
  const hot = deskHot(bot) && !bot.parked;
  dummy.position.set(bot.desk.x, hot ? 0.12 : -8, bot.desk.z);
  dummy.rotation.set(0, 0, 0);
  dummy.scale.set(1, 1, 1);
  dummy.updateMatrix();
  ringMesh.setMatrixAt(bot.index, dummy.matrix);
  ringMesh.setColorAt(bot.index, lampColor);
}

function assignHandoffs() {
  const people = agents.filter((a) => a.state === 'collaborating' && a.id !== 'kelvin')
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  people.forEach((bot, i) => {
    const spot = HAND_SPOTS[i % HAND_SPOTS.length];
    const ring = Math.floor(i / HAND_SPOTS.length);
    bot.handoff = {
      x: spot.x,
      z: spot.z + ring * 0.45,
      face: Math.atan2(KELVIN_FOCUS.x - spot.x, KELVIN_FOCUS.z - spot.z)
    };
  });
}

function paintBot(bot) {
  const hex = bot.state === 'offline' ? 0xb0b4bc : bot.hex;
  const color = new THREE.Color(hex);
  const dark = color.clone().multiplyScalar(0.72);
  const cap = color.clone().multiplyScalar(0.8);
  bot.colors.forEach((slot) => {
    const c = slot.role === 'dark' ? dark : slot.role === 'cap' ? cap : color;
    slot.mesh.setColorAt(slot.i, c);
    slot.mesh.instanceColor.needsUpdate = true;
  });
  chairMesh.setColorAt(bot.index, new THREE.Color(bot.hex));
  chairMesh.instanceColor.needsUpdate = true;
  let screenHex = 0x24343c;
  if (bot.state === 'waiting_user') screenHex = 0xf0b03a;
  else if (bot.state === 'error') screenHex = 0xe24b4b;
  else if (bot.state === 'done') screenHex = 0x5b9bff;
  else if (bot.live) screenHex = ON_COLORS[bot.index % ON_COLORS.length];
  screenMesh.setColorAt(bot.index, new THREE.Color(screenHex));
  screenMesh.instanceColor.needsUpdate = true;
  placeLamp(bot);
}

function apply(first) {
  const now = performance.now();
  const statusMap = new Map();
  if (!liveMode && lastStatus && Array.isArray(lastStatus.bots)) {
    lastStatus.bots.forEach((entry) => { if (entry && entry.id) statusMap.set(entry.id, entry); });
  }
  agents.forEach((bot) => {
    const entry = liveMode ? (liveEntries.get(bot.id) || null) : statusMap.get(bot.id);
    const next = simulating ? simFor(bot, now) : effective(entry);
    const prev = bot.state;
    bot.state = next.state;
    bot.task = next.task;
    bot.with = next.with;
    bot.live = next.state === 'working' || next.state === 'collaborating';
    bot.parked = parkedFor(bot, entry, next, simulating);
    bot._becameWorking = next.state === 'working' && prev !== 'working';
    bot._wasAtDesk = nearSpot(bot, bot.desk);
    if (bot.state === 'collaborating' && bot.id !== 'kelvin') {
      if (prev !== 'collaborating' || !bot.visit) bot.visit = { phase: 'walk', sent: false };
    } else {
      bot.visit = null;
    }
    if (bot.state !== 'working') bot.arrival = null;
  });
  assignHandoffs();
  agents.forEach((bot) => {
    paintBot(bot);
    const home = bot.parked ? bot.lounge : bot.desk;
    const dest = targetFor(bot);
    const simWalk = simulating && !first && (hash(bot.id + ':' + bot.task) % 2 === 0);
    const liveWalk = liveMode && !simulating && liveBursts > 0;
    const walkIn = bot._becameWorking && bot.id !== 'kelvin' && bot._wasAtDesk && !bot.visit && (simWalk || liveWalk);
    if (bot.arrival === 'out' && bot.state === 'working') {
      /* still stepping out to the aisle; tickArrival brings them back */
    } else if (walkIn) {
      bot.arrival = 'out';
      bot.dest = null;
      go(bot, aisleNear(bot));
    } else if (first || bot.state === 'offline') {
      bot.rig.root.position.set(home.x, 0, home.z);
      bot.path = [];
      bot.settled = true;
      bot.walking = false;
      bot.face = home.face || 0;
      bot.rig.root.rotation.y = bot.face;
      bot.dest = home;
      if (Math.hypot(dest.x - home.x, dest.z - home.z) > 0.08) {
        bot.path = route(home, { x: dest.x, z: dest.z });
        bot.settled = false;
        bot.dest = dest;
        if (bot.visit) bot.visit.sent = true;
      } else if (first && simulating && bot.state === 'working' && bot.id !== 'kelvin' && (hash(bot.id) % 3 === 0)) {
        const from = aisleNear(bot);
        bot.rig.root.position.set(from.x, 0, from.z);
        bot.face = from.face || 0;
        bot.rig.root.rotation.y = bot.face;
        bot.dest = null;
        bot.settled = false;
        go(bot, bot.desk);
      }
    } else {
      const same = bot.dest && Math.hypot(bot.dest.x - dest.x, bot.dest.z - dest.z) < 0.08;
      bot.dest = dest;
      if (!same) {
        bot.path = route(
          { x: bot.rig.root.position.x, z: bot.rig.root.position.z },
          { x: dest.x, z: dest.z }
        );
        bot.settled = false;
        if (bot.visit && bot.visit.phase === 'walk') bot.visit.sent = true;
      }
    }
    bot.tag.querySelector('.short').textContent = shortName(bot.name);
    const bits = [bot.name, STATE_WORD[bot.state] || 'Idle'];
    if (bot.task) bits.push(bot.task);
    if (bot.state === 'collaborating' && bot.with && bot.with.length) {
      bits.push('with ' + bot.with.map((id) => (byId.get(id) ? byId.get(id).name : id)).join(', '));
    }
    bot.tag.querySelector('.full').textContent = bits.join(' · ');
  });
  if (lampShade) {
    lampShade.instanceMatrix.needsUpdate = true;
    lampPole.instanceMatrix.needsUpdate = true;
    if (lampShade.instanceColor) lampShade.instanceColor.needsUpdate = true;
  }
  if (ringMesh) {
    ringMesh.instanceMatrix.needsUpdate = true;
    if (ringMesh.instanceColor) ringMesh.instanceColor.needsUpdate = true;
  }
  const deskN = agents.filter((b) => !b.parked).length;
  window.__office.seated = {
    desk: deskN,
    lounge: agents.length - deskN,
    live: agents.filter((b) => b.live).length,
    parked: agents.filter((b) => b.parked).map((b) => b.id)
  };
  refreshTags();
  renderHud();
}

function refreshTags() {
  agents.forEach((bot) => {
    const hot = bot.id === hoverId || bot.id === pinned;
    bot.tag.classList.toggle('on', hot);
    const show = hot || bot.state === 'working' || bot.state === 'collaborating' || bot.state === 'offline' || bot.state === 'waiting_user' || bot.state === 'error' || bot.state === 'done';
    bot.tag.classList.toggle('show', show);
  });
  rosterEl.querySelectorAll('.bot-row').forEach((row) => {
    row.classList.toggle('hot', row.dataset.id === hoverId || row.dataset.id === pinned);
  });
}

function renderHud() {
  const counts = { working: 0, idle: 0, collaborating: 0, offline: 0, waiting_user: 0, error: 0, done: 0 };
  agents.forEach((bot) => { counts[bot.state] = (counts[bot.state] || 0) + 1; });
  countsEl.replaceChildren();
  const pills = [['working', 'working'], ['collaborating', 'together'], ['idle', 'idle'], ['offline', 'offline']];
  if (counts.waiting_user) pills.push(['waiting_user', 'waiting']);
  if (counts.error) pills.push(['error', 'error']);
  if (counts.done) pills.push(['done', 'done']);
  pills.forEach(([key, word]) => {
    const el = document.createElement('span');
    el.className = 'count ' + key;
    const dot = document.createElement('i');
    el.append(dot, document.createTextNode(counts[key] + ' ' + word));
    countsEl.appendChild(el);
  });
  simPill.hidden = !simulating;
  liveEl.hidden = simulating && !liveMode;
  liveEl.textContent = feedOk ? 'Live' : 'No feed';
  liveEl.classList.toggle('bad', !feedOk);
  simBtn.textContent = simulating ? 'Stop Simulation' : 'Simulate Work';
  simBtn.classList.toggle('on', simulating);
  window.__office.simulating = simulating;
  window.__office.live = liveMode && !simulating;

  const nextSig = agents.map((a) => a.id + a.state + a.task).join('|') + (simulating ? 'S' : liveMode ? 'N' : 'L');
  if (nextSig === sig) return;
  sig = nextSig;
  rosterEl.replaceChildren();
  ORDER.forEach((dept) => {
    const group = agents.filter((a) => a.dept === dept);
    if (!group.length) return;
    const h = document.createElement('div');
    h.className = 'dept';
    h.textContent = DEPT_NAME[dept];
    rosterEl.appendChild(h);
    group.forEach((bot) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'bot-row';
      row.dataset.id = bot.id;
      const dot = document.createElement('i');
      dot.style.background = '#' + bot.hex.toString(16).padStart(6, '0');
      const nm = document.createElement('span');
      nm.className = 'nm';
      nm.textContent = bot.name;
      const st = document.createElement('span');
      st.className = 'st ' + bot.state;
      st.textContent = STATE_WORD[bot.state] || 'Idle';
      row.append(dot, nm, st);
      if (bot.task) {
        const task = document.createElement('span');
        task.className = 'task';
        task.textContent = bot.task;
        row.append(task);
      }
      row.addEventListener('pointerenter', () => { hoverId = bot.id; refreshTags(); });
      row.addEventListener('pointerleave', () => { if (hoverId === bot.id) hoverId = null; refreshTags(); });
      row.addEventListener('click', () => { pinned = pinned === bot.id ? null : bot.id; refreshTags(); });
      rosterEl.appendChild(row);
    });
  });

  activityEl.replaceChildren();
  if (simulating) {
    const note = document.createElement('div');
    note.className = 'act';
    note.textContent = 'Simulated in this browser only.';
    activityEl.appendChild(note);
    agents.filter((a) => a.state === 'working' || a.state === 'collaborating' || a.state === 'waiting_user' || a.state === 'error' || a.state === 'done').slice(0, 6).forEach((bot) => {
      const line = document.createElement('div');
      line.className = 'act';
      const b = document.createElement('b');
      b.textContent = bot.name;
      line.append(b, document.createTextNode(' ' + (bot.task || STATE_WORD[bot.state])));
      activityEl.appendChild(line);
    });
  } else if (liveMode) {
    liveHistory.slice(-6).reverse().forEach((row) => {
      const line = document.createElement('div');
      line.className = 'act';
      const who = byId.get(row.id);
      const b = document.createElement('b');
      b.textContent = who ? who.name : row.id;
      line.append(b, document.createTextNode(' ' + (row.task || STATE_WORD[row.state] || '')));
      activityEl.appendChild(line);
    });
  } else if (lastStatus && Array.isArray(lastStatus.history)) {
    lastStatus.history.slice(-6).reverse().forEach((row) => {
      const line = document.createElement('div');
      line.className = 'act';
      const who = byId.get(row.id);
      const b = document.createElement('b');
      b.textContent = who ? who.name : row.id;
      const when = document.createElement('span');
      const d = new Date(row.at || '');
      when.textContent = Number.isNaN(d.getTime()) ? '' : ' ' + londonTime(d);
      line.append(b, document.createTextNode(' ' + (row.task || row.state || '')), when);
      activityEl.appendChild(line);
    });
  }
}

function tickArrival(bot) {
  if (bot.arrival !== 'out') return;
  const spot = aisleNear(bot);
  if (bot.settled && nearSpot(bot, spot)) {
    bot.arrival = null;
    bot.dest = null;
    go(bot, bot.desk);
  }
}

function stepAgent(bot, dt) {
  if (bot.path.length) {
    const target = bot.path[0];
    const dx = target.x - bot.rig.root.position.x;
    const dz = target.z - bot.rig.root.position.z;
    const dist = Math.hypot(dx, dz);
    const step = bot.speed * dt;
    bot.walking = true;
    bot.settled = false;
    if (dist <= step || dist < 0.001) {
      bot.rig.root.position.x = target.x;
      bot.rig.root.position.z = target.z;
      bot.path.shift();
    } else {
      bot.rig.root.position.x += (dx / dist) * step;
      bot.rig.root.position.z += (dz / dist) * step;
      bot.face = Math.atan2(dx, dz);
    }
  }
  if (!bot.path.length) {
    bot.walking = false;
    bot.settled = true;
    bot.face = bot.dest ? (bot.dest.face || 0) : 0;
  }
  bot.rig.root.rotation.y = angLerp(bot.rig.root.rotation.y, bot.face, 1 - Math.exp(-8 * dt));
}

function blink(bot, rig, time) {
  if (!bot.blinkAt) bot.blinkAt = time + 1.5 + (bot.seed % 5) * 0.4;
  let shut = 1;
  if (time >= bot.blinkAt) {
    const u = time - bot.blinkAt;
    if (u < 0.07) shut = Math.max(0.15, 1 - u / 0.07);
    else if (u < 0.16) shut = 0.15 + (u - 0.07) / 0.09;
    else bot.blinkAt = time + 2.6 + (bot.seed % 4);
  }
  rig.eyes.forEach((eye) => { eye.scale.y = shut; });
}

function applyPose(bot, dt, time) {
  const rig = bot.rig;
  const visiting = bot.visit && (bot.visit.phase === 'walk' || bot.visit.phase === 'dwell');
  const standingCollab = bot.state === 'collaborating' && bot.id !== 'kelvin' && !!visiting;
  const sit = bot.settled && !bot.walking && !standingCollab;
  const typing = sit && !!bot.live;
  const carrying = standingCollab;
  rig.folder.scale.setScalar(carrying ? 1 : 0.0001);
  rig.headPivot.rotation.set(0, 0, 0);
  rig.arms[0].shoulder.rotation.z = 0.18;
  rig.arms[1].shoulder.rotation.z = -0.18;
  rig.arms[0].shoulder.rotation.x = 0;
  rig.arms[1].shoulder.rotation.x = 0;
  rig.arms[0].elbow.rotation.x = 0;
  rig.arms[1].elbow.rotation.x = 0;
  rig.legs[0].hip.rotation.x = 0;
  rig.legs[1].hip.rotation.x = 0;
  rig.legs[0].knee.rotation.x = 0;
  rig.legs[1].knee.rotation.x = 0;
  rig.chest.rotation.x = 0;
  if (bot.walking) {
    bot.phase += dt * 7.5;
    const s = Math.sin(bot.phase);
    rig.hips.position.y = HIP_STAND + Math.abs(Math.cos(bot.phase)) * 0.018;
    rig.legs[0].hip.rotation.x = s * 0.55;
    rig.legs[1].hip.rotation.x = -s * 0.55;
    rig.legs[0].knee.rotation.x = Math.max(0, -s) * 0.7;
    rig.legs[1].knee.rotation.x = Math.max(0, s) * 0.7;
    rig.arms[0].shoulder.rotation.x = -s * 0.45;
    if (carrying) {
      rig.arms[1].shoulder.rotation.x = -1.05;
      rig.arms[1].elbow.rotation.x = -0.7;
    } else {
      rig.arms[1].shoulder.rotation.x = s * 0.45;
    }
    rig.chest.rotation.x = 0.06;
  } else if (sit) {
    rig.hips.position.y = HIP_SIT;
    rig.legs[0].hip.rotation.x = -1.5;
    rig.legs[1].hip.rotation.x = -1.5;
    rig.legs[0].knee.rotation.x = 1.5;
    rig.legs[1].knee.rotation.x = 1.5;
    if (bot.state === 'waiting_user') {
      rig.arms[1].shoulder.rotation.x = -2.35;
      rig.arms[1].elbow.rotation.x = -0.2;
      rig.arms[0].shoulder.rotation.x = -0.35;
      rig.arms[0].elbow.rotation.x = -0.45;
      rig.headPivot.rotation.y = Math.sin(time * 1.1 + bot.seed) * 0.28;
    } else if (bot.state === 'error') {
      rig.arms[0].shoulder.rotation.x = -0.25;
      rig.arms[1].shoulder.rotation.x = -0.25;
      rig.arms[0].elbow.rotation.x = -0.35;
      rig.arms[1].elbow.rotation.x = -0.35;
      rig.headPivot.rotation.z = Math.sin(time * 16 + bot.seed) * 0.1;
      rig.chest.rotation.x = 0.14;
    } else if (typing) {
      const type = Math.sin(time * 9 + bot.seed) * 0.14;
      rig.arms[0].shoulder.rotation.x = -0.55;
      rig.arms[1].shoulder.rotation.x = -0.55;
      rig.arms[0].elbow.rotation.x = -0.7 + type;
      rig.arms[1].elbow.rotation.x = -0.7 - type;
      rig.chest.rotation.x = 0.06;
    } else {
      rig.arms[0].shoulder.rotation.x = -0.35;
      rig.arms[1].shoulder.rotation.x = -0.35;
      rig.arms[0].elbow.rotation.x = -0.45;
      rig.arms[1].elbow.rotation.x = -0.45;
      if (!bot.parked) {
        rig.headPivot.rotation.y = Math.sin(time * 0.55 + bot.seed) * 0.4;
        if (Math.sin(time * 0.31 + bot.seed * 1.7) > 0.92) {
          rig.arms[0].shoulder.rotation.x = -2.45;
          rig.arms[0].elbow.rotation.x = -0.1;
        }
      }
    }
  } else {
    rig.hips.position.y = HIP_STAND;
    if (carrying) {
      rig.arms[1].shoulder.rotation.x = -1.05;
      rig.arms[1].elbow.rotation.x = -0.75;
      rig.arms[0].shoulder.rotation.x = -0.15;
    }
  }
  blink(bot, rig, time);
}

function syncBots() {
  agents.forEach((bot) => {
    bot.rig.root.updateMatrixWorld(true);
    bot.parts.forEach((part) => part.mesh.setMatrixAt(part.i, part.anchor.matrixWorld));
  });
  botMeshes.forEach((mesh) => { mesh.instanceMatrix.needsUpdate = true; });
}

function separateWalkers() {
  for (let i = 0; i < agents.length; i++) {
    const a = agents[i];
    if (!a.walking) continue;
    for (let j = i + 1; j < agents.length; j++) {
      const b = agents[j];
      if (!b.walking) continue;
      const dx = b.rig.root.position.x - a.rig.root.position.x;
      const dz = b.rig.root.position.z - a.rig.root.position.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.001 && d < 0.42) {
        const push = (0.42 - d) * 0.35;
        a.rig.root.position.x -= (dx / d) * push;
        a.rig.root.position.z -= (dz / d) * push;
        b.rig.root.position.x += (dx / d) * push;
        b.rig.root.position.z += (dz / d) * push;
      }
    }
  }
}

function pickBot(ev) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(botMeshes, false);
  for (const hit of hits) {
    const ids = hit.object.userData.ids;
    const id = ids && ids[hit.instanceId];
    if (id) return id;
  }
  return null;
}

function bindPointer() {
  view.addEventListener('pointermove', (ev) => {
    if (ev.target.closest && ev.target.closest('.tag')) return;
    const id = pickBot(ev);
    if (id !== hoverId) {
      hoverId = id;
      refreshTags();
      view.style.cursor = id ? 'pointer' : '';
    }
  });
  view.addEventListener('pointerdown', (ev) => {
    if (ev.target.closest && ev.target.closest('.tag')) return;
    const id = pickBot(ev);
    pinned = id && pinned === id ? null : id;
    refreshTags();
  });
}

function mountBots(list) {
  const byDept = new Map(ORDER.map((id) => [id, []]));
  list.forEach((bot) => {
    const dept = deptOf(bot);
    bot.dept = dept;
    if (!byDept.has(dept)) byDept.set(dept, []);
    byDept.get(dept).push(bot);
  });
  const seats = new Map();
  ZONE_DEFS.forEach((def) => {
    const group = byDept.get(def.id) || [];
    seats.set(def.id, desksFor(def, group.length));
  });
  const n = list.length;
  const bodyMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const geos = workstationGeos();
  const badges = badgeGeos();
  const headM = batch(new THREE.BoxGeometry(0.34, 0.32, 0.32), bodyMat, n, true);
  const capM = batch(new THREE.BoxGeometry(0.36, 0.08, 0.36), bodyMat, n, false);
  const torsoM = batch(new THREE.BoxGeometry(0.42, 0.36, 0.28), bodyMat, n, true);
  const thighM = batch(new THREE.BoxGeometry(0.13, 0.22, 0.13), bodyMat, n * 2, false);
  const shinM = batch(shinGeo(), bodyMat, n * 2, false);
  const upperM = batch(new THREE.BoxGeometry(0.11, 0.24, 0.11), bodyMat, n * 2, false);
  const foreM = batch(foreGeo(), bodyMat, n * 2, false);
  const eyeM = batch(new THREE.BoxGeometry(0.055, 0.06, 0.03), lambert(0x1a1a1a), n * 2, false);
  const folderM = batch(new THREE.BoxGeometry(0.16, 0.2, 0.04), lambert(0xd7b07a), n, false);
  const deskM = batch(geos.desk, lambert(0x2a3140), n, true);
  chairMesh = batch(geos.chair, bodyMat, n, true);
  const monitorM = batch(geos.monitor, lambert(0x16191e), n, false);
  screenMesh = batch(geos.screen, new THREE.MeshBasicMaterial({ color: 0xffffff }), n, false);
  lampMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xfff1cc, emissiveIntensity: 0.35 });
  lampShade = batch(new THREE.ConeGeometry(0.1, 0.14, 8), lampMat, n, false);
  lampPole = batch(new THREE.CylinderGeometry(0.018, 0.022, 0.22, 6), lambert(0x2a241e), n, false);
  const ringGeo = new THREE.RingGeometry(0.38, 0.58, 24);
  ringGeo.rotateX(-Math.PI / 2);
  ringMesh = batch(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }), n, false);
  const badgeMesh = {};
  ORDER.forEach((dept) => {
    const kind = ACCESSORY[dept];
    const count = (byDept.get(dept) || []).length;
    if (!count || badgeMesh[kind]) return;
    badgeMesh[kind] = batch(badges[kind], lambert(BADGE_COLOR[kind]), count, false);
  });
  botMeshes = [headM, capM, torsoM, thighM, shinM, upperM, foreM, eyeM, folderM, ...Object.values(badgeMesh)];
  scene.add(headM, capM, torsoM, thighM, shinM, upperM, foreM, eyeM, folderM, deskM, chairMesh, monitorM, screenMesh, lampShade, lampPole, ringMesh, ...Object.values(badgeMesh));
  const badgeIndex = {};
  const tagId = (mesh, i, id) => {
    if (!mesh.userData.ids) mesh.userData.ids = [];
    mesh.userData.ids[i] = id;
  };

  list.forEach((raw, index) => {
    const dept = raw.dept;
    const group = byDept.get(dept);
    const gi = group.indexOf(raw);
    const hex = PALETTE[dept][gi % PALETTE[dept].length];
    const rig = makeRig();
    office.add(rig.root);
    const desk = seats.get(dept)[gi];
    const tag = document.createElement('div');
    tag.className = 'tag';
    const short = document.createElement('div');
    short.className = 'short';
    const full = document.createElement('div');
    full.className = 'full';
    tag.append(short, full);
    tag.addEventListener('click', (ev) => {
      ev.stopPropagation();
      pinned = pinned === raw.id ? null : raw.id;
      refreshTags();
    });
    const label = new CSS2DObject(tag);
    label.position.set(0, 1.22, 0);
    label.center.set(0.5, 1);
    rig.root.add(label);
    const bubble = document.createElement('div');
    bubble.className = 'bubble';
    bubble.hidden = true;
    const bubbleLabel = new CSS2DObject(bubble);
    bubbleLabel.position.set(((hash(raw.id) >> 4) % 5) * 0.12 - 0.24, 1.68 + (hash(raw.id) % 3) * 0.1, 0);
    bubbleLabel.center.set(0.5, 1);
    rig.root.add(bubbleLabel);
    const badge = document.createElement('div');
    badge.className = 'badge';
    badge.hidden = true;
    const badgeLabel = new CSS2DObject(badge);
    badgeLabel.position.set(0.32, 1.05, 0);
    badgeLabel.center.set(0.5, 0.5);
    rig.root.add(badgeLabel);

    const bot = {
      ...raw, dept, hex, index, rig, tag, bubble, badge, desk, lounge: loungeSeats[0],
      state: 'idle', task: '', with: [], live: false, parked: false, visit: null,
      path: [], dest: null, walking: false, settled: true, face: 0,
      phase: 0, seed: hash(raw.id) % 10, speed: 2.05 + (hash(raw.id) % 5) * 0.08,
      parts: [], colors: []
    };
    const add = (mesh, anchor, i, role) => {
      bot.parts.push({ mesh, anchor, i });
      if (role) bot.colors.push({ mesh, i, role });
      tagId(mesh, i, raw.id);
    };
    add(headM, rig.head, index, 'body');
    add(capM, rig.cap, index, 'cap');
    add(torsoM, rig.torso, index, 'body');
    add(thighM, rig.legs[0].thigh, index * 2, 'dark');
    add(thighM, rig.legs[1].thigh, index * 2 + 1, 'dark');
    add(shinM, rig.legs[0].shin, index * 2, 'dark');
    add(shinM, rig.legs[1].shin, index * 2 + 1, 'dark');
    add(upperM, rig.arms[0].upper, index * 2, 'body');
    add(upperM, rig.arms[1].upper, index * 2 + 1, 'body');
    add(foreM, rig.arms[0].fore, index * 2, 'body');
    add(foreM, rig.arms[1].fore, index * 2 + 1, 'body');
    add(eyeM, rig.eyes[0], index * 2);
    add(eyeM, rig.eyes[1], index * 2 + 1);
    add(folderM, rig.folder, index);
    const kind = ACCESSORY[dept] || 'clip';
    const bi = badgeIndex[kind] || 0;
    badgeIndex[kind] = bi + 1;
    if (badgeMesh[kind]) add(badgeMesh[kind], rig.badge, bi);

    put(deskM, index, desk.x, FY, desk.z);
    put(chairMesh, index, desk.x, FY, desk.z);
    put(monitorM, index, desk.x, FY, desk.z);
    put(screenMesh, index, desk.x, FY, desk.z);
    chairMesh.setColorAt(index, new THREE.Color(hex));
    screenMesh.setColorAt(index, new THREE.Color(0x24343c));

    agents.push(bot);
    byId.set(raw.id, bot);
  });
  const buzz = agents.filter((bot) => bot.team === 'buzz');
  const rest = agents.filter((bot) => bot.team !== 'buzz');
  buzz.forEach((bot, i) => { bot.lounge = loungeSeats[i % loungeSeats.length]; });
  rest.forEach((bot, i) => { bot.lounge = loungeSeats[(buzz.length + i) % loungeSeats.length]; });
  chairMesh.instanceColor.needsUpdate = true;
  screenMesh.instanceColor.needsUpdate = true;
}

function flickerScreens(time) {
  let any = false;
  agents.forEach((bot) => {
    if (!bot.live) return;
    any = true;
    flickerA.setHex(ON_COLORS[bot.index % ON_COLORS.length]);
    const pulse = 0.5 + 0.5 * Math.sin(time * 10 + bot.seed);
    flickerA.lerp(flickerB, pulse * 0.62);
    screenMesh.setColorAt(bot.index, flickerA);
  });
  if (any && screenMesh.instanceColor) screenMesh.instanceColor.needsUpdate = true;
  if (lampMat) lampMat.emissiveIntensity = any ? 0.3 + Math.abs(Math.sin(time * 2.6)) * 0.45 : 0.2;
}

function dropShadows() {
  if (!shadowsOn) return;
  shadowsOn = false;
  renderer.shadowMap.enabled = false;
  dir.castShadow = false;
  scene.traverse((obj) => {
    if (obj.isMesh || obj.isInstancedMesh) obj.castShadow = false;
  });
}

let screenAcc = 0;
let simAcc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, fpsStamp ? (now - last) / 1000 : 0.016);
  last = now;
  const time = now / 1000;
  if (simulating) {
    simAcc += dt;
    if (simAcc > 28) {
      simAcc = 0;
      apply(false);
    }
  }
  agents.forEach((bot) => {
    tickVisit(bot, now);
    tickArrival(bot);
    stepAgent(bot, dt);
  });
  syncBubbles(now);
  separateWalkers();
  agents.forEach((bot) => applyPose(bot, dt, time));
  syncBots();
  stepYard(dt, time);
  flickerScreens(time);
  screenAcc += dt;
  if (screenAcc > 0.25) {
    screenAcc = 0;
    wallScreens.forEach((screen) => drawScreen(screen, time, screen.accent));
    const blink = Math.floor(time * 3);
    serverLamps.forEach((mat, i) => {
      mat.emissiveIntensity = (blink + i) % 4 === 0 ? 1.15 : 0.18;
    });
  }
  const parts = londonParts(new Date());
  clockEl.textContent = parts.label + '  ·  ' + londonTime(new Date());
  if (parts.minute !== lastMinute) {
    lastMinute = parts.minute;
    updateSky(parts);
  }
  renderer.render(scene, camera);
  labelRenderer.render(scene, camera);
  frames += 1;
  if (now - fpsStamp > 1000) {
    fps = Math.round(frames * 1000 / (now - fpsStamp));
    frames = 0;
    fpsStamp = now;
    window.__office.fps = fps;
    window.__office.calls = renderer.info.render.calls;
    if (SHOW_FPS) fpsEl.textContent = fps + ' fps · ' + renderer.info.render.calls + ' draws';
    if (fps < 30) lowFps += 1;
    else lowFps = 0;
    if (lowFps >= 3) dropShadows();
  }
}
let last = 0;

async function loadJSON(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(url, { cache: 'no-store', signal: ctrl.signal });
    if (!res.ok) throw new Error(url + ' ' + res.status);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function bindChrome() {
  simBtn.addEventListener('click', () => {
    simulating = !simulating;
    simAcc = 0;
    sig = '';
    apply(false);
  });
  document.querySelectorAll('#skybar button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.sky;
      if (key === 'now') skyLock = null;
      else if (key === 'evening') skyLock = 'dusk';
      else skyLock = key;
      updateSky(londonParts(new Date()));
    });
  });
  fullBtn.addEventListener('click', () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    else document.exitFullscreen();
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'f' && !ev.metaKey && !ev.ctrlKey && !ev.altKey) {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
      else document.exitFullscreen();
    }
  });
  view.addEventListener('dblclick', () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
  });
  let cursorTimer = 0;
  const wake = () => {
    document.body.classList.remove('hide-cursor');
    clearTimeout(cursorTimer);
    cursorTimer = setTimeout(() => document.body.classList.add('hide-cursor'), 4000);
  };
  document.addEventListener('pointermove', wake);
  wake();
  window.addEventListener('resize', resize);
  if (SHOW_FPS) fpsEl.hidden = false;
}

function syncBubbles(now) {
  const slot = Math.floor(now / 5000);
  const speakers = [];
  agents.forEach((bot) => {
    const attention = bot.state === 'waiting_user' || bot.state === 'error' || bot.state === 'done';
    const working = (bot.state === 'working' || bot.state === 'collaborating') && !!bot.task;
    let text = '';
    let kind = 'speech';
    if (attention) {
      text = bot.task || (bot.state === 'done' ? 'Done' : STATE_WORD[bot.state]);
      kind = bot.state === 'waiting_user' ? 'wait' : bot.state === 'error' ? 'bad' : 'done';
      if (bot.state === 'done' && bot.task) text = '✓ ' + bot.task;
    } else if (working) {
      text = bot.task;
      kind = 'speech';
    } else if (bot.state === 'idle' && !bot.parked && !bot.walking && bot.settled) {
      if ((Math.floor(now / 4500) + bot.seed) % 8 === 0) {
        text = '…';
        kind = 'thought';
      }
    }
    bot._say = text;
    bot._sayKind = kind;
    if (working) speakers.push(bot);
  });
  speakers.sort((a, b) => (a.id < b.id ? -1 : 1));
  const showWork = new Set();
  speakers.forEach((bot, i) => {
    if (bot.id === 'kelvin' || ((i + slot) % Math.max(speakers.length, 1) < 7 && showWork.size < 7)) showWork.add(bot.id);
  });
  if (speakers.length) {
    const lead = speakers.find((bot) => bot.id === 'kelvin');
    if (lead) showWork.add(lead.id);
    for (let n = 0; showWork.size < Math.min(7, speakers.length); n += 1) {
      showWork.add(speakers[(n + slot) % speakers.length].id);
    }
  }
  agents.forEach((bot) => {
    const working = (bot.state === 'working' || bot.state === 'collaborating') && !!bot.task;
    const show = !!bot._say && (!working || showWork.has(bot.id));
    bot.bubble.hidden = !show;
    if (show) {
      bot.bubble.className = 'bubble ' + bot._sayKind;
      bot.bubble.textContent = bot._say;
    }
    if (bot.state === 'waiting_user') {
      bot.badge.hidden = false;
      bot.badge.className = 'badge wait';
      bot.badge.textContent = '?';
    } else if (bot.state === 'error') {
      bot.badge.hidden = false;
      bot.badge.className = 'badge bad';
      bot.badge.textContent = '!';
    } else {
      bot.badge.hidden = true;
      bot.badge.textContent = '';
    }
  });
}

// Feed names that differ from the desk ids in data/bots.json.
const LIVE_ALIAS = new Map([
  ['vat-tax-desk', 'vat-desk'],
  ['bs-7671', '18th-edition']
]);

const LIVE_STATE = new Set(['working', 'idle', 'waiting_user', 'error', 'done', 'collaborating', 'offline']);

function matchBot(name) {
  const raw = String(name || '').trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (byId.has(lower)) return byId.get(lower);
  const slug = lower.replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (byId.has(slug)) return byId.get(slug);
  for (const bot of agents) {
    if (bot.name.toLowerCase() === lower) return bot;
  }
  if (LIVE_ALIAS.has(slug)) return byId.get(LIVE_ALIAS.get(slug)) || null;
  return null;
}

function onLiveRecord(record) {
  if (!record || typeof record !== 'object') return false;
  if (!record.bot) return false;
  const state = String(record.status || '').toLowerCase();
  if (!LIVE_STATE.has(state)) return false;
  const bot = matchBot(record.bot);
  if (!bot) return false;
  const task = state === 'idle' ? '' : clipTask(record.step || record.task);
  const at = record._at || new Date().toISOString();
  liveEntries.set(bot.id, { id: bot.id, state, task, with: [], updated_at: at });
  liveHistory.push({ id: bot.id, state, task, at });
  if (liveHistory.length > 20) liveHistory.shift();
  return true;
}

function queueLiveApply() {
  clearTimeout(liveTimer);
  liveTimer = setTimeout(() => {
    if (!simulating) {
      sig = '';
      apply(false);
    } else renderHud();
    liveBursts += 1;
  }, 40);
}

async function boot() {
  resize();
  buildYard(scene);
  buildShell();
  buildGraph();
  let bots;
  try {
    bots = await loadJSON('data/bots.json');
  } catch (err) {
    throw new Error('Could not read data/bots.json');
  }
  if (!Array.isArray(bots)) throw new Error('data/bots.json must be a list');
  if (!liveMode) {
    try {
      lastStatus = await loadJSON('status.json');
      feedOk = true;
    } catch (err) {
      lastStatus = null;
      feedOk = false;
    }
  } else {
    feedOk = false;
  }
  mountBots(bots);
  bindPointer();
  bindChrome();
  apply(true);
  syncBots();
  updateSky(londonParts(new Date()));
  wallScreens.forEach((screen) => drawScreen(screen, 0, screen.accent));
  window.__office.booted = true;
  window.__office.bots = agents.length;
  window.__office.camera = camera;
  window.__office.live = liveMode;
  window.__office.snapshot = () => agents.map((bot) => ({
    id: bot.id,
    state: bot.state,
    task: bot.task,
    walking: bot.walking,
    parked: bot.parked,
    bubble: bot.bubble && !bot.bubble.hidden ? bot.bubble.textContent : '',
    badge: bot.badge && !bot.badge.hidden ? bot.badge.textContent : ''
  }));
  requestAnimationFrame(frame);
  if (liveTopic) {
    liveHandle = startLive(liveTopic, {
      onRecord: (record, at) => {
        if (onLiveRecord({ ...record, _at: at })) queueLiveApply();
      },
      onFeed: (ok) => {
        feedOk = !!ok;
        window.__office.feed = feedOk;
        renderHud();
      }
    });
    window.addEventListener('hashchange', () => location.reload());
  }
  setInterval(async () => {
    if (liveMode && !simulating) return;
    try {
      lastStatus = await loadJSON('status.json');
      feedOk = true;
    } catch (err) {
      feedOk = false;
    }
    if (!simulating) apply(false);
    else renderHud();
  }, POLL_MS);
}

window.__office = { booted: false, fps: 0, calls: 0, simulating, bots: 0 };
boot().catch((err) => {
  console.error(err);
  const d = document.createElement('div');
  d.className = 'fatal';
  d.textContent = 'The 3D office did not start. ' + (err && err.message ? err.message : '');
  document.body.appendChild(d);
});
