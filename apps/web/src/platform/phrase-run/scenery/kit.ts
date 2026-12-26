import * as THREE from "three";

export type Random = () => number;
export const seeded = (seed: number): Random => {
  let n = seed;
  return () => {
    n = (n * 16807) % 2147483647;
    return n / 2147483647;
  };
};
export const pickOf = <T>(random: Random, items: readonly T[]): T => items[Math.floor(random() * items.length)] as T;
export const between = (random: Random, low: number, high: number): number => low + random() * (high - low);
export const ring = (count: number, draw: (angle: number, index: number) => void): void => {
  for (let i = 0; i < count; i += 1) draw((i / count) * Math.PI * 2, i);
};

/** Metres between the middles of two lanes. */
export const LANE = 2.05;
/** The bubble around a runner with a shield. */
export const SHIELD = "#7fd0f5";
/** Metres of way in one stretch of scenery. */
export const LEN = 24;

/** How the way curves: sideways and down, more with distance. Shared by every material on the way. */
export const bend = { value: new THREE.Vector2(0, 0.0016) };

export function curved<M extends THREE.Material>(material: M): M {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uBend = bend;
    shader.vertexShader = `uniform vec2 uBend;\n${shader.vertexShader.replace(
      "#include <project_vertex>",
      `#include <project_vertex>
      float far = min(mvPosition.z + 9., 0.);
      mvPosition.xy -= uBend * far * far;
      gl_Position = projectionMatrix * mvPosition;`,
    )}`;
  };
  return material;
}

export const PAINT = curved(new THREE.MeshLambertMaterial({ vertexColors: true }));
export const FLAT = curved(new THREE.MeshBasicMaterial({ vertexColors: true }));

const lathe = (points: readonly (readonly [number, number])[], sides: number) =>
  new THREE.LatheGeometry(
    points.map(([x, y]) => new THREE.Vector2(x, y)),
    sides,
  );

/** The shapes everything is built of, each about one metre large. */
export const SHAPE = {
  box: new THREE.BoxGeometry(1, 1, 1),
  ball: new THREE.IcosahedronGeometry(0.5, 1),
  rock: new THREE.IcosahedronGeometry(0.5, 0),
  orb: new THREE.SphereGeometry(0.5, 20, 14),
  cone: new THREE.ConeGeometry(0.5, 1, 7),
  tube: new THREE.CylinderGeometry(0.5, 0.5, 1, 10),
  disc: new THREE.CylinderGeometry(0.5, 0.5, 1, 20),
  pill: new THREE.CapsuleGeometry(0.5, 1, 6, 16),
  // A cactus is made of these: with full pills a stretch of desert took thirty thousand triangles.
  bud: new THREE.CapsuleGeometry(0.5, 1, 2, 7),
  pyramid: new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4),
  roof: new THREE.ExtrudeGeometry(
    new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)]),
    { depth: 1, bevelEnabled: false },
  ).translate(0, 0, -0.5),
  onion: lathe(
    [
      [0, 0],
      [0.34, 0],
      [0.47, 0.16],
      [0.5, 0.3],
      [0.42, 0.5],
      [0.2, 0.72],
      [0.07, 0.9],
      [0, 1.15],
    ],
    14,
  ),
  flare: lathe(
    [
      [0.5, 0],
      [0.3, 0.2],
      [0.24, 0.5],
      [0.3, 0.75],
      [0.5, 1],
    ],
    12,
  ),
} as const;
export type Shape = THREE.BufferGeometry;

type Point = readonly [x: number, y: number, z: number];
type Place = [
  shape: Shape,
  color: string,
  x: number,
  y: number,
  z: number,
  width?: number,
  height?: number,
  depth?: number,
  turnY?: number,
  turnX?: number,
  turnZ?: number,
];

/** Gathers coloured shapes into one mesh: a phone draws a dozen of those, not a thousand separate shapes. */
export class Kit {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];

  add(...[shape, color, x, y, z, width = 1, height = 1, depth = 1, turnY = 0, turnX = 0, turnZ = 0]: Place): this {
    const placed = (shape.index ? shape.toNonIndexed() : shape.clone()).applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(turnX, turnY, turnZ)),
        new THREE.Vector3(width, height, depth),
      ),
    );
    const { r, g, b } = new THREE.Color(color);
    const position = placed.getAttribute("position");
    const normal = placed.getAttribute("normal");
    for (let i = 0; i < position.count; i += 1) {
      this.positions.push(position.getX(i), position.getY(i), position.getZ(i));
      this.normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      this.colors.push(r, g, b);
    }
    return this;
  }

  mesh(material: THREE.Material = PAINT): THREE.Mesh {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
    const mesh = new THREE.Mesh(geometry, material);
    // The shader bends the way, so the box three.js would cull by is not where the mesh is drawn.
    mesh.frustumCulled = false;
    return mesh;
  }
}

/** Draws in the building's own coordinates; `at` decided where it stands and how large it is. */
export interface Draw {
  (...place: Place): Draw;
  beam(color: string, from: Point, to: Point, width: number): Draw;
  clock(y: number, radius: number, depth: number, rim: string): Draw;
}

export function at(kit: Kit, originX: number, originZ: number, scale = 1): Draw {
  const draw = ((shape, color, x, y, z, width = 1, height = 1, depth = 1, turnY = 0, turnX = 0, turnZ = 0) => {
    kit.add(
      shape,
      color,
      originX + x * scale,
      y * scale,
      originZ + z * scale,
      width * scale,
      height * scale,
      depth * scale,
      turnY,
      turnX,
      turnZ,
    );
    return draw;
  }) as Draw;
  draw.beam = (color, from, to, width) => {
    const start = new THREE.Vector3(...from);
    const way = new THREE.Vector3(...to).sub(start);
    const turn = new THREE.Euler().setFromQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()),
    );
    const middle = start.addScaledVector(way, 0.5);
    return draw(SHAPE.box, color, middle.x, middle.y, middle.z, width, way.length(), width, turn.y, turn.x, turn.z);
  };
  draw.clock = (y, radius, depth, rim) => {
    const { disc, box } = SHAPE;
    const face = "#fffbe8";
    for (const side of [-1, 1]) {
      draw(disc, rim, 0, y, side * depth, radius * 2.3, 0.12, radius * 2.3, 0, Math.PI / 2);
      draw(disc, face, 0, y, side * (depth + 0.05), radius * 2, 0.12, radius * 2, 0, Math.PI / 2);
      draw(box, rim, 0, y + radius * 0.35, side * (depth + 0.12), radius * 0.14, radius * 0.8, 0.05);
      draw(box, rim, radius * 0.25, y, side * (depth + 0.12), radius * 0.6, radius * 0.14, 0.05);
      draw(disc, face, side * (depth + 0.02), y, 0, radius * 2, 0.12, radius * 2, 0, 0, Math.PI / 2);
    }
    return draw;
  };
  return draw;
}
