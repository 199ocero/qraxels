import * as THREE from "three";
import { label3d, stone, toon, type Kind } from "./Figure3D.tsx";
import { SIT, hooded, type Pose } from "./Mono.tsx";

// Reusable 3D worlds for <Three> scenes, in the character's units (hooded() is ~480 tall, feet on y = 0). Each set
// returns a THREE.Group with the floor at y = 0 and `userData.at`: named points to place the character, props and
// the camera (e.g. room().userData.at.sofa). Everything is grey: stone() for the world, the character stays toon().
// Sets recur across a video, so the same store or street looks the same every time it comes back.
// Furniture is sized to the character, whose legs are short: sitting, its hip is ~107 above its feet, so seats are
// 95 high and shallow (the knees overhang the front edge and the shins hang in front of it), and desks are ~190.

type V3 = [number, number, number];
const glass = (grey = "#bbbbbb") => new THREE.MeshBasicMaterial({ color: grey }); // lit windows, screens: no shading
const hash = (i: number, m: number) => (i * 97 + 13) % m; // deterministic scatter

function add(g: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, [x, y, z]: V3, rotY = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.y = rotY;
  g.add(m);
  return m;
}
// A box resting on y (its bottom at y).
const block = (g: THREE.Object3D, w: number, h: number, d: number, mat: THREE.Material, [x, y, z]: V3, rotY = 0) => add(g, new THREE.BoxGeometry(w, h, d), mat, [x, y + h / 2, z], rotY);
// Every set stands on wide dark ground that runs off into the haze, so no camera (a tall Short's included) sees it end.
// `seats`: the seat anchors (in `at`, the point on the seat's top where the hip goes) and the way a sitter faces.
function set(at: Record<string, V3>, ground = true, seats: Record<string, number> = {}) {
  const g = new THREE.Group();
  g.userData.at = Object.fromEntries(Object.entries(at).map(([k, v]) => [k, new THREE.Vector3(...v)]));
  g.userData.seats = seats;
  if (!ground) return g;
  const disc = new THREE.Mesh(new THREE.CircleGeometry(30000, 48), stone("#1c1c1c", "asphalt", 60));
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = -22;
  disc.userData.ground = true;
  g.add(disc);
  return g;
}
// A floor slab, its top at y = 0.
const floor = (g: THREE.Object3D, w: number, d: number, grey = "#3a3a3a", kind: Kind = "concrete", [x, z] = [0, 0]) => block(g, w, 20, d, stone(grey, kind, Math.max(2, Math.round(Math.max(w, d) / 400))), [x, -20, z]);

// A building front with a grid of windows, some lit. Its face is at z = 0 facing +z.
function facade(g: THREE.Object3D, w: number, h: number, x: number, z: number, seed: number, grey = "#2a2a2a") {
  block(g, w, h, 400, stone(grey, "concrete", 3), [x, 0, z - 200]);
  const cols = Math.max(2, Math.floor(w / 180));
  const rows = Math.max(2, Math.floor((h - 200) / 220));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const lit = hash(seed + r * cols + c, 5) < 2;
      add(g, new THREE.PlaneGeometry(90, 130), lit ? glass("#cfcfcf") : stone("#141414", "metal", 1), [x - w / 2 + (c + 0.5) * (w / cols), 200 + r * 220 + 65, z + 2]);
    }
}

// A city street running along x: asphalt road with lane dashes, kerbs and pavements on both sides, building fronts
// and street lamps behind the far pavement. at: near (front pavement), road, far (far pavement).
export function street(length = 6000) {
  const g = set({ near: [0, 20, 700], road: [0, 0, 0], far: [0, 20, -700] });
  block(g, length, 20, 1000, stone("#383838", "asphalt", Math.round(length / 500)), [0, -20, 0]);
  for (let x = -length / 2 + 200; x < length / 2; x += 500) block(g, 240, 2, 24, stone("#999999"), [x, 0, 0]);
  for (const s of [-1, 1]) {
    block(g, length, 20, 400, stone("#555555", "concrete", 10), [0, 0, s * 700]);
    for (let x = -length / 2 + 400; x < length / 2; x += 1200) {
      block(g, 18, 900, 18, stone("#3a3a3a", "metal"), [x, 20, s * 830]);
      add(g, new THREE.SphereGeometry(40, 16, 12), glass("#ffffff"), [x, 940, s * 830]);
    }
  }
  for (let i = 0, x = -length / 2; x < length / 2; i++) {
    const w = 600 + hash(i, 4) * 150;
    facade(g, w - 40, 1400 + hash(i * 3, 5) * 500, x + w / 2, -900, i * 11, hash(i, 3) ? "#2a2a2a" : "#333333");
    x += w;
  }
  return g;
}

// A living room: wood floor, two walls, a bright window, a sofa facing +z, a coffee table and a floor lamp.
// at: sofa and sofa2 (seats: sitOn(room, "sofa")), table (top), door (open floor in front), window.
export function room() {
  const g = set({ sofa: [-380, 95, -590], sofa2: [-20, 95, -590], table: [-200, 70, -360], door: [700, 0, 300], window: [400, 900, -1190] }, true, { sofa: -Math.PI / 2, sofa2: -Math.PI / 2 });
  floor(g, 2600, 2600, "#555555", "wood");
  block(g, 2600, 1800, 40, stone("#333333"), [0, 0, -1220]);
  block(g, 40, 1800, 2600, stone("#2a2a2a"), [-1300, 0, 0]);
  add(g, new THREE.PlaneGeometry(700, 600), glass("#d8d8d8"), [400, 1000, -1198]);
  for (const [w, h, x, y] of [[740, 30, 400, 700], [740, 30, 400, 1300], [30, 600, 40, 1000], [30, 600, 760, 1000], [20, 600, 400, 1000]] as const) add(g, new THREE.BoxGeometry(w, h, 30), stone("#1a1a1a", "wood"), [x, y, -1190]);
  const fab = stone("#777777", "fabric", 2);
  block(g, 900, 95, 130, fab, [-200, 0, -605]); // seat: front edge at z −540, the hips 50 behind it
  block(g, 900, 220, 60, fab, [-200, 0, -700]); // back
  for (const s of [-1, 1]) block(g, 70, 150, 190, fab, [-200 + s * 485, 0, -635]);
  block(g, 480, 14, 150, stone("#8a8a8a", "wood"), [-200, 56, -360]);
  for (const [dx, dz] of [[-215, -60], [215, -60], [-215, 60], [215, 60]]) block(g, 16, 56, 16, stone("#333333", "wood"), [-200 + dx, 0, -360 + dz]);
  block(g, 16, 1100, 16, stone("#444444", "metal"), [-1000, 0, -900]);
  add(g, new THREE.CylinderGeometry(70, 130, 160, 20, 1, true), glass("#eeeeee"), [-1000, 1150, -900]);
  return g;
}

// A shop: shelves of boxed goods in rows, a checkout counter with a till and a conveyor at the front.
// at: counter (top, where goods go), till, aisle (between the shelves), entrance.
export function store() {
  const g = set({ counter: [-200, 200, 900], till: [300, 200, 900], aisle: [0, 0, -300], entrance: [-1500, 0, 1300] });
  floor(g, 4000, 3600, "#4a4a4a", "concrete");
  block(g, 4000, 1600, 40, stone("#2a2a2a"), [0, 0, -1800]);
  for (const sx of [-1, 1])
    for (const row of [0, 1]) {
      const x = sx * (500 + row * 900);
      const sh = stone("#555555", "metal");
      block(g, 600, 1100, 300, stone("#2f2f2f", "metal"), [x, 0, -700]);
      for (let k = 0; k < 4; k++) {
        block(g, 620, 14, 320, sh, [x, 120 + k * 250, -540]);
        for (let i = 0; i < 6; i++) block(g, 70, 90 + hash(i + k, 4) * 30, 70, stone(["#bbbbbb", "#999999", "#dddddd", "#777777"][hash(i * 7 + k + row, 4)], "fabric", 1), [x - 250 + i * 100, 134 + k * 250, -500]);
      }
    }
  block(g, 1400, 200, 300, stone("#333333", "wood"), [0, 0, 900]); // waist high on the character
  block(g, 1000, 8, 260, stone("#1a1a1a", "asphalt"), [-150, 200, 900]);
  block(g, 160, 120, 130, stone("#555555", "metal"), [300, 200, 880]);
  add(g, new THREE.PlaneGeometry(130, 70), glass("#cccccc"), [300, 290, 946]);
  for (let x = -1600; x <= 1600; x += 800) add(g, new THREE.BoxGeometry(500, 10, 60), glass("#ffffff"), [x, 1590, -400]);
  return g;
}

// An open office: rows of desks with glowing monitors and chairs, the chairs facing −z toward the desks.
// at: chair (seat: sitOn(office, "chair")), desk (top of the front desk, where hands rest), screen (front monitor).
export function office() {
  const g = set({ chair: [0, 95, 380], desk: [0, 190, 260], screen: [0, 285, 140] }, true, { chair: Math.PI / 2 });
  floor(g, 3200, 2800, "#3a3a3a", "fabric");
  block(g, 3200, 1500, 40, stone("#2a2a2a"), [0, 0, -1400]);
  for (const z of [200, -700])
    for (const x of [-700, 0, 700]) {
      const lit = z > 0 && x === 0;
      block(g, 520, 16, 260, stone("#777777", "wood"), [x, 174, z]);
      for (const dx of [-240, 240]) block(g, 16, 174, 240, stone("#333333", "metal"), [x + dx, 0, z]);
      block(g, 190, 120, 12, stone("#1a1a1a", "metal"), [x, 225, z - 70]);
      add(g, new THREE.PlaneGeometry(170, 100), glass(lit ? "#e6e6e6" : "#888888"), [x, 285, z - 63]);
      block(g, 14, 35, 14, stone("#1a1a1a", "metal"), [x, 190, z - 70]);
      // Chair: seat 95 high, from 50 in front of the hips to 70 behind; its back behind that.
      const cz = z + 180;
      block(g, 130, 16, 120, stone("#333333", "fabric"), [x, 79, cz + 10]);
      block(g, 16, 79, 16, stone("#222222", "metal"), [x, 0, cz + 10]);
      block(g, 130, 150, 16, stone("#333333", "fabric"), [x, 95, cz + 78]);
    }
  return g;
}

// Inside a car, looking out: dashboard, steering wheel, seats and the windshield frame; the car faces +x and the
// driver sits at the origin. Put a street under it and slide it along −x to drive, long enough to never run out
// (v units per frame): const road = street(8000 + dur * v); road.position.set(4000 + dur * v / 2 - 1500 - f * v, -150, -200). First person: pov() from at.eye, with no driver added (the camera
// is where its head would be). at: driver and passenger (seats: sitOn(car, "driver")), eye, wheel.
export function carInterior() {
  // the street outside is its ground
  const g = set({ driver: [0, 245, 0], passenger: [0, 245, -420], eye: [-80, 500, 0], wheel: [230, 370, 0] }, false, { driver: 0, passenger: 0 });
  const seat = stone("#4a4a4a", "fabric", 2);
  block(g, 1000, 150, 900, stone("#2a2a2a", "fabric", 3), [100, 0, -210]); // cabin floor, top at 150
  block(g, 300, 170, 900, stone("#555555", "metal", 2), [470, 150, -210]); // dashboard, low so the road shows over it
  for (const z of [0, -420]) {
    block(g, 120, 95, 150, seat, [-10, 150, z]); // seat top 245: the hips 50 behind its front edge
    add(g, new THREE.BoxGeometry(30, 260, 150), seat, [-95, 370, z]).rotation.z = 0.2;
  }
  const wheel = add(g, new THREE.TorusGeometry(75, 10, 10, 36), stone("#3a3a3a", "metal"), [230, 370, 0], Math.PI / 2);
  wheel.rotation.z = 0.35; // leaning back toward the driver
  block(g, 14, 60, 14, stone("#333333", "metal"), [300, 320, 0]);
  add(g, new THREE.PlaneGeometry(90, 45), glass("#bbbbbb"), [321, 340, -210], -Math.PI / 2); // centre screen, facing the cabin
  // Windshield pillars: the frame the road is seen through (no roof, which would shade the whole cabin).
  for (const z of [240, -660]) add(g, new THREE.BoxGeometry(30, 420, 30), stone("#262626", "metal"), [640, 470, z]).rotation.z = 0.55;
  return g;
}

// A skyline of blocks with lit windows on a square ground, for flyovers. at: centre, tallest (its roof).
export function city(n = 7, spacing = 700) {
  const g = set({ centre: [0, 0, 0], tallest: [0, 0, 0] });
  floor(g, n * spacing + 600, n * spacing + 600, "#262626", "asphalt");
  let top = 0;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const k = i * n + j;
      const h = 600 + hash(k, 9) * 260 + (Math.abs(i - n / 2) + Math.abs(j - n / 2) < 3 ? 1200 : 0);
      const [x, z] = [(i - (n - 1) / 2) * spacing, (j - (n - 1) / 2) * spacing];
      block(g, 420, h, 420, stone(hash(k, 3) ? "#2a2a2a" : "#3a3a3a", "concrete", 2), [x, 0, z]);
      for (let y = 160; y < h - 100; y += 200) if (hash(k + y, 4) < 2) add(g, new THREE.PlaneGeometry(300, 40), glass("#bdbdbd"), [x, y, z + 211]);
      if (h > top) {
        top = h;
        (g.userData.at.tallest as THREE.Vector3).set(x, h, z);
      }
    }
  return g;
}

// A bank vault: a thick round door (opened by `open`, 0 shut → 1 swung wide), steel walls, and stacks of cash
// bricks and gold bars inside. at: door, inside (floor among the stacks), stack (top of the front stack).
export function vault(open = 0) {
  const g = set({ door: [0, 0, 500], inside: [0, 0, -400], stack: [-500, 360, -300] });
  floor(g, 3000, 2800, "#555555", "metal");
  block(g, 3000, 1800, 40, stone("#3a3a3a", "metal", 4), [0, 0, -1400]);
  for (const s of [-1, 1]) block(g, 1100, 1800, 80, stone("#444444", "metal", 4), [s * 950, 0, 520]);
  // The door hinges on its left edge.
  const hinge = new THREE.Group();
  hinge.position.set(-400, 700, 560);
  hinge.rotation.y = -open * 1.9;
  const door = new THREE.Group();
  door.position.x = 400;
  door.rotation.x = Math.PI / 2;
  door.add(new THREE.Mesh(new THREE.CylinderGeometry(420, 420, 140, 48), stone("#666666", "metal")));
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(90, 90, 40, 24), stone("#999999", "metal"));
  hub.position.y = 90;
  door.add(hub);
  for (let i = 0; i < 3; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(380, 30, 30), stone("#999999", "metal"));
    spoke.position.y = 110;
    spoke.rotation.y = (i * Math.PI) / 3;
    door.add(spoke);
  }
  hinge.add(door);
  g.add(hinge);
  const cash = stone("#dddddd", "fabric", 1);
  const gold = stone("#ffffff", "metal", 1);
  for (let s = 0; s < 4; s++)
    for (let l = 0; l < 5 + hash(s, 3); l++) block(g, 220, 60, 120, s % 2 ? gold : cash, [-700 + s * 450, l * 62, -300 - hash(s * 5 + l, 3) * 8]);
  return g;
}

// A bank's front: steps, columns, a pediment with BANK across it. at: steps (top step), door, sign.
export function bank() {
  const g = set({ steps: [0, 180, 500], door: [0, 180, 100], sign: [0, 1700, 220] });
  floor(g, 4000, 2600, "#262626", "concrete", [0, 400]);
  for (let i = 0; i < 3; i++) block(g, 2600 - i * 120, 60, 900 - i * 100, stone("#777777"), [0, i * 60, 200 - i * 50]);
  block(g, 2300, 1300, 300, stone("#3a3a3a"), [0, 180, -200]);
  block(g, 360, 700, 20, stone("#111111", "wood"), [0, 180, -40]);
  for (let i = 0; i < 6; i++) add(g, new THREE.CylinderGeometry(70, 80, 1240, 24), stone("#999999"), [-1000 + i * 400, 180 + 620, 150]);
  block(g, 2500, 120, 400, stone("#888888"), [0, 1420, 100]);
  const ped = new THREE.Shape([new THREE.Vector2(-1250, 0), new THREE.Vector2(1250, 0), new THREE.Vector2(0, 450)]);
  add(g, new THREE.ExtrudeGeometry(ped, { depth: 300, bevelEnabled: false }), stone("#777777"), [0, 1540, -50]);
  const sign = label3d("BANK", 160, "#e6e6e6");
  sign.position.set(0, 1480, 302);
  g.add(sign);
  return g;
}

// Numbers as solid things: bars standing on a plinth, grown by `k` (0 → 1), with each value written above its bar.
// values in any unit; the tallest bar is `height` tall. Bars go along x, centred. at: bar0, bar1… (top of each bar).
export function chart3d(values: number[], { k = 1, height = 1400, labels = [] as string[], highlight = -1 } = {}) {
  const max = Math.max(...values, 1e-9);
  const w = 220, gap = 120, span = values.length * (w + gap) - gap;
  const g = set({});
  block(g, span + 300, 60, 600, stone("#3a3a3a", "concrete", 3), [0, 0, 0]);
  values.forEach((v, i) => {
    const h = Math.max(4, (v / max) * height * k);
    const x = -span / 2 + w / 2 + i * (w + gap);
    block(g, w, h, w, i === highlight ? toon("#ffffff") : stone(i === values.length - 1 ? "#cccccc" : "#888888", "metal", 1), [x, 60, 0]);
    g.userData.at[`bar${i}`] = new THREE.Vector3(x, 60 + h, 0);
    const text = labels[i] ?? String(Math.round(v * k));
    if (text && k > 0.05) {
      const l = label3d(text, 110);
      l.position.set(x, 60 + h + 90, 0);
      g.add(l);
    }
  });
  return g;
}

// The character sitting on a set's seat (sitOn(office(), "chair")), hips on the seat, facing the way the seat faces.
// For a seat you build: sitAt(point on the seat top where the hips go, yaw); make it 95 high, the front edge 50 ahead
// of the hips, so the knees overhang it and the shins hang in front. Works for a set moved or turned in the scene.
export function sitAt(at: THREE.Vector3, yaw = 0, { pose = SIT, headDown = 0, hands, color }: { pose?: Pose; headDown?: number; hands?: [[number, number], [number, number]]; color?: string } = {}) {
  const guy = hooded({ pose, headDown, hands, color });
  const hip = guy.children[0].position.y; // hooded() lifts the body so its feet touch y = 0: that's the hip's height
  guy.position.set(at.x, at.y + 12 - hip, at.z); // 12: the leg's radius, so the thighs rest on the seat, not in it
  guy.rotation.y = yaw;
  return guy;
}
export function sitOn(where: THREE.Object3D, seat: string, opts: Parameters<typeof sitAt>[2] = {}) {
  const at = where.userData.at?.[seat] as THREE.Vector3 | undefined;
  const yaw = where.userData.seats?.[seat] as number | undefined;
  if (!at || yaw === undefined) throw new Error(`no seat "${seat}" here; seats: ${Object.keys(where.userData.seats ?? {}).join(", ") || "none"}`);
  where.updateMatrixWorld(true);
  return sitAt(where.localToWorld(at.clone()), yaw + where.rotation.y, opts);
}

// Cameras: smooth functions of the frame, so every frame renders the same. All look at `target`.
const ss = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};
function cam(pos: THREE.Vector3, target: V3 | THREE.Vector3, fov: number) {
  const c = new THREE.PerspectiveCamera(fov, 1, 10, 60000);
  c.position.copy(pos);
  c.lookAt(...(Array.isArray(target) ? target : ([target.x, target.y, target.z] as V3)));
  return c;
}
// Circles `target` at radius r and height h, `speed` radians per frame from angle `from`.
export const orbit = (f: number, { target = [0, 300, 0] as V3, r = 3500, h = 1400, speed = 0.003, from = 0.6, fov = 40 } = {}) =>
  cam(new THREE.Vector3(Math.sin(from + f * speed) * r + (Array.isArray(target) ? target[0] : 0), h, Math.cos(from + f * speed) * r + (Array.isArray(target) ? target[2] : 0)), target, fov);
// Glides from `from` to `to` over the scene (eased), looking at `target`.
export const dolly = (f: number, dur: number, from: V3, to: V3, target: V3 = [0, 300, 0], fov = 40) =>
  cam(new THREE.Vector3(...from).lerp(new THREE.Vector3(...to), ss(f / Math.max(1, dur))), target, fov);
// First person: the eye at `eye`, looking `yaw` radians from +x (positive turns toward −z), a slight sway with f.
export function pov(f: number, eye: V3 | THREE.Vector3, yaw = 0, fov = 62) {
  const e = Array.isArray(eye) ? new THREE.Vector3(...eye) : eye.clone();
  e.y += Math.sin(f * 0.07) * 4;
  return cam(e, [e.x + Math.cos(yaw) * 1000, e.y - 60, e.z - Math.sin(yaw) * 1000], fov);
}
