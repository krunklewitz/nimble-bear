// 3D dice for the roll window (Lab, user request 2026-12-11: "a genuine 3D dice animation"). Drawn with three.js and
// loaded only when the first roll is made. The numbers are rolled by the app first; each die drops, bounces and
// tumbles, and its rotation is worked out backwards from the face it must land on, so it always shows the real
// result. No physics engine: that keeps it quick (under a second) and the same for every die size.
import * as THREE from "three";
import type { ShownDie } from "./DiceRoll";

export interface DiceSceneOptions {
  /** Die body and number colours (the colour scheme's). */
  body: string;
  ink: string;
  /** Skip the tumble (prefers-reduced-motion). */
  still: boolean;
}

export interface DiceScene {
  dispose: () => void;
}

/** Tumble time for each die, and the most the last die can start after the first. */
export const TUMBLE_3D_MS = 700;
const MAX_STAGGER_MS = 150;

/** How long after the start the last of `n` dice lands (ms). */
export const landingMs = (n: number): number => TUMBLE_3D_MS + (n > 1 ? Math.min(45, MAX_STAGGER_MS / (n - 1)) : 0) * Math.max(0, n - 1);
const HEIGHT = 120;

export interface Face {
  normal: THREE.Vector3;
  centre: THREE.Vector3;
  /** In-face axes: u points right and v up when the face is turned to the viewer. */
  u: THREE.Vector3;
  v: THREE.Vector3;
  radius: number;
  triangles: THREE.Vector3[][];
}

/** The polyhedron used for a die size; sizes without their own shape use the nearest. */
function shapeFor(sides: number): 4 | 6 | 8 | 10 | 12 | 20 {
  if (sides <= 4) return 4;
  if (sides <= 6) return 6;
  if (sides <= 8) return 8;
  if (sides <= 10) return 10;
  if (sides <= 12) return 12;
  return 20;
}

function baseGeometry(shape: 4 | 6 | 8 | 10 | 12 | 20): THREE.BufferGeometry {
  switch (shape) {
    case 4:
      return new THREE.TetrahedronGeometry(1.15);
    case 6:
      return new THREE.BoxGeometry(1.25, 1.25, 1.25);
    case 8:
      return new THREE.OctahedronGeometry(1.05);
    case 10:
      return trapezohedron();
    case 12:
      return new THREE.DodecahedronGeometry(1.0);
    case 20:
      return new THREE.IcosahedronGeometry(1.05);
  }
}

/** A d10: a pentagonal trapezohedron. The rings sit at ±z0 so that each kite face is flat. */
function trapezohedron(): THREE.BufferGeometry {
  const h = 1.05;
  const c = Math.cos(Math.PI / 5);
  const z0 = (h * (1 - c)) / (1 + c);
  const top = new THREE.Vector3(0, 0, h);
  const bottom = new THREE.Vector3(0, 0, -h);
  const ring = Array.from({ length: 10 }, (_, i) => {
    const a = (i * Math.PI) / 5;
    return new THREE.Vector3(Math.cos(a), Math.sin(a), i % 2 === 0 ? z0 : -z0);
  });
  const at = (i: number) => ring[((i % 10) + 10) % 10] as THREE.Vector3;
  const tris: THREE.Vector3[] = [];
  for (let k = 0; k < 5; k++) {
    const i = 2 * k;
    // Upper kite: top, ring i, ring i+1, ring i+2 (counter-clockwise seen from outside).
    tris.push(top, at(i), at(i + 1), top, at(i + 1), at(i + 2));
    // Lower kite: bottom, ring i+3, ring i+2, ring i+1.
    tris.push(bottom, at(i + 3), at(i + 2), bottom, at(i + 2), at(i + 1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(tris.flatMap((p) => [p.x, p.y, p.z]), 3));
  return g;
}

/** Triangles grouped into the die's flat faces (coplanar triangles share a face). */
function facesOf(geometry: THREE.BufferGeometry): Face[] {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const pos = g.getAttribute("position");
  const faces: Face[] = [];
  for (let i = 0; i < pos.count; i += 3) {
    const a = new THREE.Vector3().fromBufferAttribute(pos, i);
    const b = new THREE.Vector3().fromBufferAttribute(pos, i + 1);
    const c = new THREE.Vector3().fromBufferAttribute(pos, i + 2);
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
    // Same direction means the same face (comparing directions, not rounded numbers, which split faces at 0).
    let f = faces.find((x) => x.normal.dot(n) > 0.9999);
    if (!f) {
      f = { normal: n, centre: new THREE.Vector3(), u: new THREE.Vector3(), v: new THREE.Vector3(), radius: 0, triangles: [] };
      faces.push(f);
    }
    f.triangles.push([a, b, c]);
  }
  for (const f of faces) {
    const corners: THREE.Vector3[] = [];
    for (const t of f.triangles) for (const p of t) if (!corners.some((q) => q.distanceTo(p) < 1e-4)) corners.push(p);
    f.centre = corners.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(corners.length);
    // "Up" on the face points at its first corner, so every number reads upright towards a corner or edge.
    const towards = new THREE.Vector3().subVectors(corners[0] as THREE.Vector3, f.centre);
    f.v = towards.sub(f.normal.clone().multiplyScalar(towards.dot(f.normal))).normalize();
    f.u = new THREE.Vector3().crossVectors(f.v, f.normal).normalize();
    f.radius = Math.max(...corners.map((p) => p.distanceTo(f.centre)));
  }
  return faces;
}

const textureCache = new Map<string, THREE.CanvasTexture>();

function faceTexture(label: string, body: string, ink: string, size: number): THREE.CanvasTexture {
  const key = `${label}|${body}|${ink}|${size}`;
  const hit = textureCache.get(key);
  if (hit) return hit;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = body;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 ${label.length > 1 ? size * 0.82 : size}px system-ui, "Segoe UI", sans-serif`;
    ctx.fillText(label, 64, 68);
    // 6 and 9 get a bar so they can be told apart.
    if (label === "6" || label === "9") ctx.fillRect(64 - size * 0.22, 68 + size * 0.42, size * 0.44, Math.max(3, size * 0.07));
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(key, tex);
  return tex;
}

let shadowTex: THREE.CanvasTexture | null = null;
function shadowTexture(): THREE.CanvasTexture {
  if (shadowTex) return shadowTex;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, "rgba(0,0,0,0.45)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  shadowTex = new THREE.CanvasTexture(canvas);
  return shadowTex;
}

interface Built {
  mesh: THREE.Mesh;
  /** The rotation that shows the landing face to the viewer, upright. */
  final: THREE.Quaternion;
  materials: THREE.MeshStandardMaterial[];
  edges: THREE.LineSegments;
}

/** A die's faces, the one it lands on, and the rotation (without the twist) that shows that face to the viewer. */
export function landingOf(d: ShownDie): { shape: 4 | 6 | 8 | 10 | 12 | 20; faces: Face[]; landing: Face; rotation: THREE.Quaternion } {
  const shape = shapeFor(d.sides);
  const faces = facesOf(baseGeometry(shape));
  // Standard dice number their faces 1..N; any other size just shows its number on the landing face.
  const landing = faces[(d.value - 1 + faces.length) % faces.length] as Face;
  // Rotation taking the landing face's (u, v, normal) to the screen's (x, y, towards the viewer).
  const rotation = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(landing.u, landing.v, landing.normal)).invert();
  return { shape, faces, landing, rotation };
}

/** One die, with the rolled number on the face that will land towards the viewer. */
function buildDie(d: ShownDie, body: string, ink: string): Built {
  const { shape, faces, landing, rotation } = landingOf(d);
  const labelFor = (i: number) => {
    if (faces[i] === landing) return String(d.value);
    if (shape === d.sides) return String(i + 1);
    return String(1 + ((i * 7) % Math.max(d.sides, 1)));
  };
  const fontSize = shape === 4 || shape === 8 || shape === 20 ? 40 : shape === 10 ? 46 : 58;

  const positions: number[] = [];
  const uvs: number[] = [];
  const geometry = new THREE.BufferGeometry();
  const materials: THREE.MeshStandardMaterial[] = [];
  let start = 0;
  faces.forEach((f, i) => {
    for (const t of f.triangles) {
      for (const p of t) {
        positions.push(p.x, p.y, p.z);
        const rel = new THREE.Vector3().subVectors(p, f.centre);
        // The face's corners reach the texture's edge; the number sits in the middle.
        uvs.push(0.5 + rel.dot(f.u) / (2 * f.radius), 0.5 + rel.dot(f.v) / (2 * f.radius));
      }
    }
    const count = f.triangles.length * 3;
    geometry.addGroup(start, count, i);
    start += count;
    materials.push(new THREE.MeshStandardMaterial({ map: faceTexture(labelFor(i), body, ink, fontSize), roughness: 0.42, metalness: 0.05, flatShading: true, transparent: true }));
  });
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, materials);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 10), new THREE.LineBasicMaterial({ color: ink, transparent: true, opacity: 0.35 }));
  mesh.add(edges);

  const final = rotation.clone();
  // A little twist so a row of dice doesn't look stamped out.
  final.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (Math.random() - 0.5) * 0.5));
  return { mesh, final, materials, edges };
}

const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** Draws the dice in `host` and plays the roll. The caller removes it with dispose(). */
export function createDiceScene(host: HTMLElement, dice: ShownDie[], opts: DiceSceneOptions): DiceScene {
  const width = Math.max(200, host.clientWidth || 320);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, HEIGHT);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.appendChild(renderer.domElement);

  // Units are pixels at the table (z = 0): the camera looks straight down at it.
  // A narrow view from further back: dice at the sides still face the viewer instead of leaning away.
  const fov = 11;
  const camera = new THREE.PerspectiveCamera(fov, width / HEIGHT, 1, 4000);
  camera.position.set(0, 0, HEIGHT / 2 / Math.tan((fov * Math.PI) / 360));
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8890aa, 2.3));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  sun.position.set(-0.6, 0.9, 1.4);
  scene.add(sun);

  const n = dice.length;
  const size = Math.min(38, (width - 16) / (n * 2.3));
  const gap = size * 2.4;
  const stagger = n > 1 ? Math.min(45, MAX_STAGGER_MS / (n - 1)) : 0;
  const built = dice.map((d, i) => {
    const b = buildDie(d, opts.body, opts.ink);
    b.mesh.scale.setScalar(size);
    scene.add(b.mesh);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }));
    shadow.position.z = -size * 1.1;
    scene.add(shadow);
    const target = new THREE.Vector3((i - (n - 1) / 2) * gap, (i % 2 === 0 ? 1 : -1) * Math.min(6, size * 0.15), 0);
    // Thrown in from the left and above the table, each a little differently.
    const from = new THREE.Vector3(target.x - 90 - Math.random() * 60, target.y + (Math.random() - 0.5) * 60, 0);
    const axis = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    const turns = (2.5 + Math.random() * 1.5) * Math.PI * 2;
    return { ...b, shadow, target, from, axis, turns, delay: i * stagger, dropped: d.dropped === true };
  });

  const total = landingMs(n);
  const t0 = performance.now();
  let frame = 0;
  let disposed = false;
  const spin = new THREE.Quaternion();

  const place = (now: number) => {
    let moving = false;
    for (const b of built) {
      const raw = opts.still ? 1 : Math.min(1, Math.max(0, (now - t0 - b.delay) / TUMBLE_3D_MS));
      if (raw < 1) moving = true;
      const t = easeOut(raw);
      b.mesh.position.lerpVectors(b.from, b.target, t);
      // Height above the table: a drop and two bounces, getting smaller.
      const height = raw < 1 ? Math.abs(Math.cos(raw * Math.PI * 2.5)) * (1 - raw) ** 1.6 * size * 3.2 : 0;
      b.mesh.position.z = height;
      spin.setFromAxisAngle(b.axis, b.turns * (1 - t));
      b.mesh.quaternion.copy(spin).multiply(b.final);
      b.shadow.position.set(b.mesh.position.x + size * 0.18, b.mesh.position.y - size * 0.22, -size * 1.1);
      b.shadow.scale.setScalar(size * (2.4 + height / size / 2));
      (b.shadow.material as THREE.MeshBasicMaterial).opacity = 1 - Math.min(0.7, height / (size * 5));
      if (b.dropped && raw >= 1) {
        for (const m of b.materials) m.opacity = 0.35;
        (b.edges.material as THREE.LineBasicMaterial).opacity = 0.12;
      }
    }
    return moving;
  };

  const tick = (now: number) => {
    if (disposed) return;
    const moving = place(now);
    renderer.render(scene, camera);
    // Stop drawing once every die has landed (and one last frame after the slowest).
    if (moving || now - t0 < total + 50) frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);

  return {
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(frame);
      for (const b of built) {
        b.mesh.geometry.dispose();
        b.edges.geometry.dispose();
        (b.edges.material as THREE.Material).dispose();
        for (const m of b.materials) m.dispose();
        b.shadow.geometry.dispose();
        (b.shadow.material as THREE.Material).dispose();
      }
      renderer.dispose();
      // Give the WebGL context back now: browsers allow only a few at once, and a session has many rolls.
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
