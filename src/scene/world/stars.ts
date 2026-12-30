import * as THREE from 'three';

/** The Sun and the black hole are made of blocks that a shader moves and paints. */
const NOISE = `
float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float noise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
        mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
        mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
`;

/** Plasma: a block rises by its own height and gets brighter where the noise is high. `outward` is the way out of the Sun. */
const PLASMA = `
float heat = noise(home * 0.28 + vec3(0.0, time * 0.05, time * 0.03)) * 0.65 + noise(home * 0.55 - vec3(time * 0.07, 0.0, 0.0)) * 0.35;
moved += outward * step(0.0, dot(position, outward)) * smoothstep(0.5, 0.56, heat);
float tone = floor(clamp(heat * 1.9 - 0.45, 0.0, 0.99) * 5.0);
vTone = tone < 1.0 ? vec3(0.87, 0.25, 0.012) : tone < 2.0 ? vec3(1.0, 0.46, 0.027) : tone < 3.0 ? vec3(1.0, 0.65, 0.08) : tone < 4.0 ? vec3(1.0, 0.79, 0.22) : vec3(1.0, 0.9, 0.48);
`;

/** Flares: `outward.x` is the place in the arc from 0 to 1, `outward.y` is the turn of the arc to appear. */
const FLARE = `
float turn = fract(time * 0.16 + outward.y);
float shown = smoothstep(outward.x * 0.3, outward.x * 0.3 + 0.08, turn) * (1.0 - smoothstep(0.45 + outward.x * 0.3, 0.52 + outward.x * 0.3, turn));
moved *= shown;
vTone = mix(vec3(1.0, 0.32, 0.03), vec3(1.0, 0.6, 0.1), outward.z);
`;

/** The disk: three arms that turn and stream to the middle. The blocks stay in the grid, only their size changes. */
const DISK = `
float far = length(home.xz);
float angle = atan(home.z, home.x);
float part = clamp((far - 9.0) / 17.0, 0.0, 1.0);
float wobble = noise(vec3(home.xz * 0.3, time * 0.12)) * 1.4;
float arm = sin(angle * 3.0 + far * 0.42 + time * 1.1 + wobble);
moved *= smoothstep(-1.12, -0.92, arm - part * 1.25);
float tone = floor(clamp(part + noise(vec3(home.xz * 0.9, time * 0.5)) * 0.14 - 0.02, 0.0, 0.99) * 6.0);
vTone = tone < 1.0 ? vec3(1.0, 0.9, 0.46) * 1.15 : tone < 2.0 ? vec3(1.0, 0.66, 0.06) : tone < 3.0 ? vec3(1.0, 0.34, 0.025) : tone < 4.0 ? vec3(0.88, 0.14, 0.013) : tone < 5.0 ? vec3(0.48, 0.045, 0.006) : vec3(0.2, 0.018, 0.004);
`;

interface Piece {
    /** Place in the grid of blocks. */
    at: THREE.Vector3;
    outward?: THREE.Vector3;
}

/**
 * Blocks in a grid, one unit wide, moved and painted by a piece of a shader.
 */
function createLivingBlocks(pieces: Piece[], program: string, time: THREE.IUniform<number>, strength: number) {
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    geometry.setAttribute('outward', new THREE.InstancedBufferAttribute(new Float32Array(pieces.flatMap(({ outward }) => outward?.toArray() ?? [0, 0, 0])), 3));
    const material = new THREE.MeshBasicMaterial();
    material.onBeforeCompile = (shader) => {
        shader.uniforms.time = time;
        shader.vertexShader = `uniform float time;\nattribute vec3 outward;\nvarying vec3 vTone;\n${NOISE}${shader.vertexShader}`
            .replace('#include <begin_vertex>', `vec3 home = instanceMatrix[3].xyz;\nvec3 moved = position;\n${program}\nvec3 transformed = moved;`);
        shader.fragmentShader = `varying vec3 vTone;\n${shader.fragmentShader}`
            .replace('#include <color_fragment>', `diffuseColor.rgb = vTone * ${strength.toFixed(2)};`);
    };
    material.customProgramCacheKey = () => program + strength;
    const mesh = new THREE.InstancedMesh(geometry, material, pieces.length);
    const matrix = new THREE.Matrix4();
    pieces.forEach(({ at }, i) => mesh.setMatrixAt(i, matrix.makeTranslation(at)));
    return mesh;
}

const squareReach = (x: number, y: number, z: number) => (Math.abs(x) ** 9 + Math.abs(y) ** 9 + Math.abs(z) ** 9) ** (1 / 9);

/**
 * Blocks on the surface of a cube with round corners, each with its way out.
 */
function shellOf(half: number) {
    const pieces: Piece[] = [];
    for (let x = -half; x <= half; x++) {
        for (let y = -half; y <= half; y++) {
            for (let z = -half; z <= half; z++) {
                const reach = squareReach(x, y, z);
                if (reach > half || reach < half - 2) continue;
                const at = new THREE.Vector3(x, y, z);
                const sides = at.toArray();
                const axis = sides.findIndex((side) => Math.abs(side) === Math.max(...sides.map(Math.abs)));
                pieces.push({ at, outward: new THREE.Vector3().setComponent(axis, Math.sign(sides[axis])) });
            }
        }
    }
    return pieces;
}

/** Arcs over the Sun: the side they stand on, the place on it, the length and the moment of the first flare. */
const FLARES = [
    { axis: 1, side: 1, place: [-3, 2], length: 3, start: 0 },
    { axis: 2, side: 1, place: [3, -3], length: 2, start: 0.35 },
    { axis: 0, side: -1, place: [1, 3], length: 4, start: 0.6 },
    { axis: 0, side: 1, place: [-4, -1], length: 3, start: 0.8 },
    { axis: 2, side: -1, place: [-1, 2], length: 3, start: 0.15 },
];

function createFlares(half: number) {
    return FLARES.flatMap(({ axis, side, place, length, start }) => {
        const places = new Map<string, Piece>();
        for (let part = 0; part <= 1; part += 0.02) {
            const at = new THREE.Vector3()
                .setComponent(axis, side * (half + 1 + Math.round(Math.sin(part * Math.PI) * (length + 1))))
                .setComponent((axis + 1) % 3, place[0] + Math.round((part * 2 - 1) * length))
                .setComponent((axis + 2) % 3, place[1]);
            const key = at.toArray().join();
            if (!places.has(key)) places.set(key, { at, outward: new THREE.Vector3(part, start, places.size % 2) });
        }
        return [...places.values()];
    });
}

function createSun(time: THREE.IUniform<number>) {
    const half = 8;
    return [createLivingBlocks(shellOf(half), PLASMA, time, 1.3), createLivingBlocks(createFlares(half), FLARE, time, 1.1)];
}

function createBlackHole(time: THREE.IUniform<number>) {
    const inside = 9;
    const outside = 26;
    const disk: Piece[] = [];
    for (let x = -outside; x <= outside; x++) {
        for (let z = -outside; z <= outside; z++) {
            const far = Math.hypot(x, z);
            if (far >= inside && far <= outside) disk.push({ at: new THREE.Vector3(x, Math.round(Math.sin(Math.atan2(z, x) * 2) * (far - inside) * 0.06), z) });
        }
    }
    const ring = new Map<string, Piece>();
    for (let angle = 0; angle < Math.PI * 2; angle += 0.02) {
        const at = new THREE.Vector3(Math.round(Math.cos(angle) * inside), Math.round(Math.sin(angle) * inside), 0);
        if (at.y !== 0) ring.set(at.toArray().join(), { at });
    }
    return [
        createLivingBlocks(shellOf(7), 'vTone = vec3(0.0);', time, 1),
        createLivingBlocks(disk, DISK, time, 1.1),
        createLivingBlocks([...ring.values()], 'vTone = vec3(1.0, 0.69, 0.2);', time, 1.25),
    ];
}

/** Width of one block in the units of the model. */
const STARS: Record<string, { create: (time: THREE.IUniform<number>) => THREE.Object3D[]; block: number }> = {
    sun: { create: createSun, block: 0.084 },
    blackhole: { create: createBlackHole, block: 0.027 },
};

/**
 * Replaces the model of a star with living blocks. Other bodies stay as they are.
 */
export function buildStar(id: string, model: THREE.Object3D) {
    const star = STARS[id];
    if (!star) return null;
    const middle = new THREE.Box3().setFromObject(model).getCenter(new THREE.Vector3());
    model.traverse((node) => {
        const { isMesh, geometry, material } = node as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
        if (!isMesh) return;
        geometry.dispose();
        material.map?.dispose();
        material.dispose();
    });
    const time = { value: 0 };
    const blocks = new THREE.Group().add(...star.create(time));
    blocks.scale.setScalar(star.block);
    blocks.position.copy(middle);
    model.clear();
    model.add(blocks);

    return {
        /** Moves the plasma or the disk by this many seconds. */
        update(dt: number) {
            time.value += dt;
        },
    };
}
