import * as THREE from 'three';
import type { SurveyConfig } from '../../config/surveys.ts';
import { randomFrom } from '../math.ts';
import type { CelestialBody } from './body.ts';
import { createSatellites } from './satellites.ts';
import { addSurveyStyle } from './surveyMaterial.ts';
import { modelBounds, voxelize } from './voxels.ts';
import type { Voxel } from './voxels.ts';

export type Survey = ReturnType<typeof createSurvey>;

/** Side of one place, in radii of the planet. A place is mapped as a whole. */
const PLACE_SIZE = 0.25;
/** Places of one patch, this many in a row, are lost at a similar time. */
const PATCH = 3;
const MAPPING_SPEED = 0.3;
const LOSING_SPEED = 0.22;
/** The survey starts as if it had been going on for this many seconds. */
const WARMUP = 60;
const WARMUP_STEP = 0.5;

/** Beams have full strength when the radius of the planet takes this part of half the screen height. On smaller planets they fade. */
const GLOW_SIZE = 0.4;
const MIN_GLOW = 0.15;

/** Mountains of Skarnis, in blocks. */
const MOUNTAIN_HEIGHT = 4;

const CLOUD_COUNT = 620;
const CLOUD_COLOR = 0x8f9a8c;

/** One place of Aerolith changes for `cycle` seconds, and every `every` seconds the next one starts. */
const SHIFT = { cycle: 24, every: 17 };
const SHIFT_SPOTS = [[-0.5, 0.75, 0.6], [0.55, 0.7, 0.55], [0, 0.95, 0.15], [-0.75, 0.35, 0.6]].map((spot) => new THREE.Vector3(...spot).normalize());
/** Blocks further than this are the rings, and they do not change. */
const SHIFT_REACH = 0.95;

interface Block extends Voxel {
    size: THREE.Vector3;
    outward?: THREE.Vector3;
}

interface Mapping {
    /** One pixel for each place: how well it is mapped, and in blue how many blocks it has grown. */
    pixels: Float32Array;
    /** Number of the pixel for each block. */
    placeOf: number[];
    /** Moves the state by `dt` seconds and gives the mapped part of the planet, from 0 to 1. */
    step: (dt: number, time: number) => number;
}

/**
 * Clouds around the planet, closer to a box than to a sphere.
 */
function createClouds(): Block[] {
    return Array.from({ length: CLOUD_COUNT }, (_, i) => {
        const y = 1 - (2 * (i + 0.5)) / CLOUD_COUNT;
        const angle = i * 2.39996;
        const home = new THREE.Vector3(Math.cos(angle) * Math.sqrt(1 - y * y), y, Math.sin(angle) * Math.sqrt(1 - y * y));
        const toBox = 1 / Math.max(...home.toArray().map(Math.abs));
        const size = 0.15 + randomFrom(i + 1) * 0.17;
        return {
            home: home.multiplyScalar(THREE.MathUtils.lerp(1, toBox, 0.7) * (1.12 + randomFrom(i) * 0.3)),
            size: new THREE.Vector3(size * 1.6, size * 0.85, size * 1.6),
            color: new THREE.Color(CLOUD_COLOR).multiplyScalar(0.8 + randomFrom(i + 5) * 0.35),
        };
    });
}

/**
 * Ridges and valleys, as a whole number of blocks.
 */
function mountainHeight({ x, y, z }: THREE.Vector3) {
    const ridge = 1 - Math.abs(Math.sin(x * 3.1 + Math.sin(z * 2.3) + y * 1.7) + Math.cos(z * 3.7 - x * 1.3 + y * 2.9)) / 2;
    return Math.round(MOUNTAIN_HEIGHT * ridge ** 3);
}

/**
 * One point of the surface for each place, the middle of its blocks.
 */
function groundOf(blocks: Block[]) {
    const places = new Map<string, THREE.Vector3[]>();
    for (const { home } of blocks) {
        const key = home.clone().divideScalar(PLACE_SIZE).floor().toArray().join();
        places.set(key, [...(places.get(key) ?? []), home]);
    }
    return [...places.values()].map((homes) => homes.reduce((sum, home) => sum.add(home), new THREE.Vector3()).divideScalar(homes.length));
}

/**
 * Blocks of the model. With more levels of detail, `outward.x` is the number of the level.
 */
function createBlocks(root: THREE.Object3D, { style, detail }: SurveyConfig): Block[] {
    if (style === 'fog') return createClouds();
    return detail.flatMap((parts, level) => {
        const { voxels, cell } = voxelize(root, parts);
        return voxels.map((voxel) => {
            const sides = voxel.home.toArray();
            const axis = sides.findIndex((side) => Math.abs(side) === Math.max(...sides.map(Math.abs)));
            const height = style === 'raise' ? mountainHeight(voxel.home) : 1;
            const outward = detail.length > 1
                ? new THREE.Vector3(level, 0, 0)
                : new THREE.Vector3().setComponent(axis, Math.sign(sides[axis]) * height);
            return { ...voxel, outward, size: new THREE.Vector3().setScalar(cell) };
        });
    });
}

/**
 * Places are mapped while a beam lights them, stay mapped for some time, and then get lost.
 */
function createMapping(blocks: Block[], memory: number, isLit: (point: THREE.Vector3) => boolean): Mapping {
    const numbers = new Map<string, number>();
    const places: { middle: THREE.Vector3; patch: number; seen: number; rest: number; visits: number }[] = [];
    const placeOf = blocks.map(({ home }) => {
        const corner = home.clone().divideScalar(PLACE_SIZE).floor();
        const key = corner.toArray().join();
        if (!numbers.has(key)) {
            numbers.set(key, places.length);
            const [x, y, z] = corner.toArray().map((side) => Math.floor(side / PATCH));
            places.push({ middle: corner.addScalar(0.5).multiplyScalar(PLACE_SIZE), patch: x * 7 + y * 13 + z * 29, seen: 0, rest: 0, visits: 0 });
        }
        return numbers.get(key)!;
    });
    const pixels = new Float32Array(places.length * 4);

    return {
        pixels,
        placeOf,
        step(dt) {
            let mapped = 0;
            places.forEach((place, i) => {
                if (isLit(place.middle)) {
                    if (place.rest === 0) place.visits += 1;
                    place.seen = Math.min(1, place.seen + MAPPING_SPEED * dt);
                    place.rest = memory * (0.3 + randomFrom(place.patch + place.visits) + randomFrom(i) * 0.2);
                } else if (place.rest > 0) place.rest = Math.max(0, place.rest - dt);
                else place.seen = Math.max(0, place.seen - LOSING_SPEED * dt);
                if (place.seen > 0.5) mapped += 1;
                pixels[i * 4] = place.seen;
            });
            return mapped / places.length;
        },
    };
}

/**
 * The planet stands still, and one place at a time slowly grows into another shape and comes back.
 */
function createShifting(blocks: Block[]): Mapping {
    const { smoothstep } = THREE.MathUtils;
    const directions = blocks.map(({ home }) => home.clone().normalize());
    const pixels = new Float32Array(blocks.length * 4);
    const growth = ({ home: { x, y, z } }: Block, k: number) => (
        Math.max(0, Math.round((Math.sin(x * 5 + k * 2.1) + Math.cos(z * 6 - k * 1.7) + Math.sin(y * 5 + k) + 1.2) * 0.9))
    );

    return {
        pixels,
        placeOf: blocks.map((_, i) => i),
        step(_, time) {
            const current = Math.floor(time / SHIFT.every);
            const changes = [current, current - 1].map((k) => {
                const at = (time - k * SHIFT.every) / SHIFT.cycle;
                const back = 1 - smoothstep(at, 0.7, 1);
                const spot = SHIFT_SPOTS[THREE.MathUtils.euclideanModulo(k, SHIFT_SPOTS.length)];
                return { k, spot, lost: smoothstep(at, 0, 0.2) * back, grown: smoothstep(at, 0.18, 0.5) * back };
            });
            let lostBlocks = 0;
            blocks.forEach((block, i) => {
                let unknown = 0;
                let grown = 0;
                if (block.home.length() < SHIFT_REACH) {
                    for (const change of changes) {
                        const near = smoothstep(directions[i].dot(change.spot) + (randomFrom(i) - 0.5) * 0.05, 0.72, 0.8);
                        if (near === 0) continue;
                        unknown = Math.max(unknown, near * change.lost);
                        grown = Math.max(grown, near * change.grown * growth(block, change.k + 1));
                    }
                }
                if (unknown > 0.1) lostBlocks += 1;
                pixels[i * 4] = unknown;
                pixels[i * 4 + 2] = grown;
            });
            return 1 - lostBlocks / blocks.length;
        },
    };
}

/**
 * All blocks as one object. `place` is where the shader finds the state of the block.
 */
function createBlockMesh(blocks: Block[], placeOf: number[], material: THREE.Material) {
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const placeCount = Math.max(...placeOf) + 1;
    const setPerBlock = (name: string, size: number, value: (block: Block, i: number) => number[]) => {
        geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(blocks.flatMap(value)), size));
    };
    setPerBlock('place', 1, (_, i) => [(placeOf[i] + 0.5) / placeCount]);
    setPerBlock('seed', 1, (_, i) => [randomFrom(i)]);
    setPerBlock('outward', 3, ({ outward }) => outward?.toArray() ?? [0, 0, 0]);

    const mesh = new THREE.InstancedMesh(geometry, material, blocks.length);
    const matrix = new THREE.Matrix4();
    blocks.forEach(({ home, size, color }, i) => {
        mesh.setMatrixAt(i, matrix.makeScale(size.x, size.y, size.z).setPosition(home));
        mesh.setColorAt(i, color);
    });
    mesh.frustumCulled = false;
    return mesh;
}

/**
 * A planet without renders, mapped by satellites that never finish. Its model is replaced with blocks:
 * `crumble` falls apart, `fog` hides under clouds, `shift` changes its shape, `raise` is flat until mountains rise under the beams,
 * `far` is only a few big blocks where it is not mapped.
 * @param satelliteSize - in world units, the same for all planets of one system
 */
export function createSurvey(body: CelestialBody, config: SurveyConfig, satelliteSize: number) {
    const { style, memory } = config;
    const { center, scale } = modelBounds(body.mesh);
    const blocks = createBlocks(body.mesh, config);
    const satellites = createSatellites(config.satellites, satelliteSize / (scale * body.mesh.scale.x), groundOf(blocks));
    const planet = new THREE.Group();
    planet.position.copy(center);
    planet.scale.setScalar(scale);

    const toPlanet = new THREE.Matrix4();
    const point = new THREE.Vector3();
    const { pixels, placeOf, step } = style === 'shift' ? createShifting(blocks) : createMapping(blocks, memory, satellites.covers);
    const places = new THREE.DataTexture(pixels, pixels.length / 4, 1, THREE.RGBAFormat, THREE.FloatType);
    const uniforms = { places: { value: places }, time: { value: 0 }, lights: { value: satellites.lights } };

    const isFog = style === 'fog';
    if (!isFog) {
        body.mesh.traverse((node) => {
            if ((node as THREE.Mesh).isMesh) node.visible = false;
        });
    }
    const material = new THREE.MeshLambertMaterial(isFog ? { transparent: true, opacity: 0.4, depthWrite: false } : {});
    const mesh = createBlockMesh(blocks, placeOf, addSurveyStyle(material, style, uniforms));
    planet.add(mesh);
    body.mesh.add(planet);
    body.mesh.parent?.add(satellites.object);
    body.companions.push(satellites.object);

    let time = 0;
    let mapped = 0;

    function advance(dt: number) {
        time += dt;
        uniforms.time.value = time;
        body.mesh.updateMatrix();
        satellites.object.position.copy(center).applyMatrix4(body.mesh.matrix);
        satellites.object.scale.copy(body.mesh.scale).multiplyScalar(scale);
        satellites.object.updateMatrix();
        planet.updateMatrix();
        toPlanet.multiplyMatrices(body.mesh.matrix, planet.matrix).invert().multiply(satellites.object.matrix);
        satellites.move(time, dt, toPlanet);
        mapped = step(dt, time);
        places.needsUpdate = true;
    }

    for (let i = 0; i < WARMUP / WARMUP_STEP; i++) advance(WARMUP_STEP);

    return {
        bodyId: body.id,

        /** Mapped part of the planet, from 0 to 1. */
        get mapped() {
            return mapped;
        },

        /** Writes the place of the station in the world to `target`. */
        findStation(target: THREE.Vector3) {
            satellites.station.getWorldPosition(target);
        },

        /** One frame; call after the planet has got its final rotation. */
        update(dt: number, camera: THREE.PerspectiveCamera) {
            const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            advance(isStill ? 0 : dt);
            const halfView = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.distanceTo(body.worldCenter(point));
            satellites.setGlow(THREE.MathUtils.clamp((body.radius / halfView / GLOW_SIZE) ** 1.5, MIN_GLOW, 1));
        },

        /** Frees the GPU memory. */
        dispose() {
            satellites.dispose();
            places.dispose();
            mesh.geometry.dispose();
            material.dispose();
            mesh.dispose();
        },
    };
}
