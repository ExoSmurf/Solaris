import * as THREE from 'three';
import { randomFrom } from '../math.ts';
import { layeredNoise, noise } from './noise.ts';

/** One block of an unexplored planet. Places and sizes are counted in radii of the planet. */
export interface Block {
    home: THREE.Vector3;
    size: THREE.Vector3;
    color: THREE.Color;
    /** Where and how far the block moves; every survey style uses it in its own way. */
    outward?: THREE.Vector3;
    /** Shines with its own color, from 0 to 1. */
    glow?: number;
    /** Blocks with the same phase move together. */
    phase?: number;
}

interface Cell {
    color: string;
    glow?: number;
}

type Point = [x: number, y: number, z: number];

/** Half of the width of a planet, in blocks. */
const HALF = 8;
/** How square a planet is: 2 is a ball, more is closer to a box. */
const SQUARE = 11;

const pick = (colors: string[], part: number) => colors[THREE.MathUtils.clamp(Math.floor(part * colors.length), 0, colors.length - 1)];
const reachOf = ([x, y, z]: Point, power = SQUARE) => (Math.abs(x) ** power + Math.abs(y) ** power + Math.abs(z) ** power) ** (1 / power);
const colorOf = (color: string, [x, y, z]: Point) => new THREE.Color(color).multiplyScalar(0.92 + 0.16 * randomFrom(x * 7 + y * 131 + z * 1709));

/**
 * Visits every block of a cube, from its middle to `half` blocks each way.
 */
function visitCube(half: number, visit: (point: Point) => void) {
    for (let x = -half; x <= half; x++) {
        for (let y = -half; y <= half; y++) {
            for (let z = -half; z <= half; z++) visit([x, y, z]);
        }
    }
}

/**
 * A solid shape of blocks. Gives only the blocks that can be seen.
 */
function carve(half: number, cellAt: (point: Point) => Cell | null) {
    const cells = new Map<string, { point: Point; cell: Cell }>();
    visitCube(half, (point) => {
        const cell = cellAt(point);
        if (cell) cells.set(point.join(), { point, cell });
    });
    const isHidden = ([x, y, z]: Point) => [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
        .every(([a, b, c]) => cells.has([x + a, y + b, z + c].join()));
    return [...cells.values()].filter(({ point }) => !isHidden(point));
}

function toBlock(point: Point, { color, glow }: Cell, unit: number): Block {
    return { home: new THREE.Vector3(...point).multiplyScalar(unit), size: new THREE.Vector3().setScalar(unit), color: colorOf(color, point), glow };
}

/**
 * Skarnis: rock on the bright side, frozen ground with cracks and crystals on the dark one, which is always turned
 * away from the black hole.
 * Every column is flat until it is mapped; `outward` tells how many blocks it grows.
 */
function createDarkSide(): Block[] {
    const unit = 0.88 / HALF;
    const isDark = ([x, y, z]: Point) => z * 0.95 + y * 0.12 + x * 0.1 + (layeredNoise(x * 0.3, y * 0.3, z * 0.3) - 0.5) * 6 > 0;
    const isCrack = ([x, y, z]: Point) => Math.abs(layeredNoise(x * 0.24, y * 0.24, z * 0.24, 31) - 0.5) < 0.03;

    return carve(HALF, (point) => {
        if (reachOf(point) > HALF) return null;
        const [x, y, z] = point;
        if (!isDark(point)) return { color: pick(['#8b8a90', '#a5a4aa', '#6f6e76', '#bcbbc2'], noise(x * 0.7, y * 0.7, z * 0.7)) };
        if (isCrack(point)) return { color: pick(['#8c7dff', '#b7abff'], noise(x, y, z)), glow: 1 };
        return { color: pick(['#23243a', '#2d2f4c', '#1b1c2e', '#3a3d63'], noise(x * 0.6, y * 0.6, z * 0.6)) };
    }).map(({ point, cell }, i) => {
        const [x, y, z] = point;
        const axis = point.findIndex((side) => Math.abs(side) === Math.max(...point.map(Math.abs)));
        const hill = layeredNoise(x * 0.3, y * 0.3, z * 0.3, 5) > 0.52 ? 1 : 0;
        const isCrystal = isDark(point) && !cell.glow && randomFrom(i + 0.5) > 0.965;
        const height = cell.glow ? 0 : isCrystal ? 2 : hill;
        const block = toBlock(point, isCrystal ? { color: pick(['#c9e6ff', '#8fc4ff', '#7a8cff'], randomFrom(i + 3)), glow: 0.9 } : cell, unit);
        return { ...block, outward: new THREE.Vector3().setComponent(axis, Math.sign(point[axis]) * height) };
    });
}

/**
 * Aerolith: big islands and a few small pieces around a glowing heart. All of them drift away and come back.
 */
function createIslands(): Block[] {
    const unit = 0.6 / HALF;
    const count = 12;
    const heart = 4;
    const middles = Array.from({ length: count }, (_, i) => new THREE.Vector3(...[1, 2, 3].map((k) => (randomFrom(i * 3.7 + k * 11.3) * 2 - 1) * HALF)));
    const spot = new THREE.Vector3();
    const islandAt = (point: Point) => {
        const sorted = middles.map((middle, i) => ({ i, distance: middle.distanceTo(spot.set(...point)) })).sort((a, b) => a.distance - b.distance);
        const isGap = sorted[1].distance - sorted[0].distance < 1.5;
        return reachOf(point) > HALF || reachOf(point) < heart + 1 || isGap ? -1 : sorted[0].i;
    };

    const islandOf = new Map<string, number>();
    visitCube(HALF, (point) => islandOf.set(point.join(), islandAt(point)));

    const islands = middles.flatMap((middle, i) => {
        const away = middle.clone().normalize();
        const start = away.clone().multiplyScalar(1.2 + randomFrom(i) * 1.4).round();
        return carve(HALF, (point) => {
            if (islandOf.get(point.join()) !== i) return null;
            const [x, y, z] = point;
            return reachOf(point) > HALF - 1
                ? { color: pick(['#aebccd', '#c9d5e2', '#94a4b8'], noise(x * 0.7, y * 0.7, z * 0.7)) }
                : { color: pick(['#5e6b80', '#74829a', '#4d586b'], noise(x, y, z, 5)) };
        }).map(({ point, cell }) => {
            const block = toBlock(point, cell, unit);
            block.home.addScaledVector(start, unit);
            return { ...block, phase: randomFrom(i + 60), outward: away.clone().multiplyScalar(unit * (0.8 + randomFrom(i + 80) * 0.9)) };
        });
    });

    const pieces = Array.from({ length: 60 }, (_, i): Block => {
        const away = new THREE.Vector3(...[1, 2, 3].map((k) => randomFrom(i * 5.3 + k * 17.9) * 2 - 1)).normalize();
        const point = away.clone().multiplyScalar(heart + 2 + randomFrom(i + 900) * 5.5);
        return {
            home: point.clone().multiplyScalar(unit),
            size: new THREE.Vector3().setScalar(unit * (0.35 + randomFrom(i + 400) * 0.6)),
            color: colorOf(pick(['#aebccd', '#74829a', '#5e6b80', '#c9d5e2'], randomFrom(i + 7)), [i, 0, 0]),
            phase: randomFrom(i + 200),
            outward: away.multiplyScalar(unit * (0.5 + randomFrom(i + 300) * 1.1)),
        };
    });

    const core = carve(heart, (point) => (reachOf(point) > heart
        ? null
        : { color: pick(['#6fb8ff', '#a9dcff', '#4f8df0'], noise(...point)), glow: 1 }))
        .map(({ point, cell }) => toBlock(point, cell, unit));

    return [...islands, ...pieces, ...core];
}

/**
 * Joins the blocks into bigger ones with their middle color.
 */
function coarsen(blocks: Block[], size: number): Block[] {
    const groups = new Map<string, { home: THREE.Vector3; colors: THREE.Color[] }>();
    for (const { home, color } of blocks) {
        const corner = home.clone().divideScalar(size).floor();
        const key = corner.toArray().join();
        if (!groups.has(key)) groups.set(key, { home: corner.addScalar(0.5).multiplyScalar(size), colors: [] });
        groups.get(key)!.colors.push(color);
    }
    return [...groups.values()].map(({ home, colors }) => ({
        home,
        size: new THREE.Vector3().setScalar(size),
        color: colors.reduce((sum, color) => sum.add(color), new THREE.Color(0)).multiplyScalar(1 / colors.length),
    }));
}

/**
 * Neptune: broken plates of ice on a deep glowing ocean. `outward.x` is the level of detail, 2 is the best one.
 */
function createFrozenOcean(half: number): Block[] {
    const unit = half / HALF;
    const plates = Array.from({ length: 34 }, (_, i) => {
        const point = [1, 2, 3].map((k) => randomFrom(i * 4.1 + k * 7.7) * 2 - 1) as Point;
        return { middle: new THREE.Vector3(...point).multiplyScalar(HALF / reachOf(point)), height: randomFrom(i + 90) };
    });
    const spot = new THREE.Vector3();
    const iceAt = (point: Point) => {
        const reach = reachOf(point) || 1;
        spot.set(...point).multiplyScalar(HALF / reach);
        const [first, second] = plates.map(({ middle, height }) => ({ height, distance: middle.distanceTo(spot) })).sort((a, b) => a.distance - b.distance);
        if (second.distance - first.distance < 1.1 || first.height < 0.15) return -1;
        return first.height > 0.72 ? 1 : 0;
    };
    const blocks = carve(HALF + 1, (point) => {
        const [x, y, z] = point;
        const reach = reachOf(point);
        if (reach < HALF - 3) return { color: '#0f3f8c' };
        const ice = iceAt(point);
        if (reach > HALF + ice) return null;
        if (ice < 0) return { color: pick(['#0f3f8c', '#1557b0', '#1d74d6'], noise(x * 0.7, y * 0.7, z * 0.7)), glow: 0.8 };
        if (reach > HALF + ice - 1) return { color: pick(['#e6f4fb', '#cfe7f3', '#b4d6e8'], noise(x * 0.7, y * 0.7, z * 0.7)) };
        return { color: pick(['#6fa9cd', '#5a97c0'], noise(x, y, z)) };
    }).map(({ point, cell }) => toBlock(point, cell, unit));

    return [coarsen(blocks, unit * 4), coarsen(blocks, unit * 2), blocks]
        .flatMap((level, i) => level.map((block) => ({ ...block, outward: new THREE.Vector3(i, 0, 0) })));
}

/**
 * Color of the ring of Saturn, from its inner edge (0) to the outer one (1); null in the gap between its two parts.
 */
function ringColor(part: number) {
    if (part < 0 || part > 1 || (part > 0.56 && part < 0.68)) return null;
    if (part < 0.6) return pick(['#8d7050', '#c9a877', '#f0ddb0', '#e3c790', '#f5e8c6'], part / 0.56);
    return pick(['#d9bf8d', '#b99a6b', '#8f7552'], (part - 0.68) / 0.32);
}

/**
 * Saturn: a cube 8 blocks wide with bands of clouds, two of them a bit wider, inside a round flat ring.
 */
function createBands(): Block[] {
    const half = 4;
    const unit = 0.27 / half;
    const colors = ['#c08a4a', '#e9cf98', '#f6e6bd', '#dcb06c', '#f3dba6', '#c99858', '#efd59b', '#b57f45'];
    const body = carve(half, (point) => (point.includes(half) ? null : { color: colors[point[1] + half] })).map(({ point, cell }) => {
        const block = toBlock(point, cell, unit);
        block.home.addScalar(unit / 2);
        const isWide = point[1] === 1 || point[1] === -2;
        if (isWide) {
            const wider = new THREE.Vector3(1.08, 1, 1.08);
            block.home.multiply(wider);
            block.size.multiply(wider);
        }
        return block;
    });

    const plate = 0.05;
    const inner = 0.42;
    const outer = 0.98;
    const ring: Block[] = [];
    visitCube(Math.ceil(outer / plate), (point) => {
        const color = point[1] === 0 && ringColor((Math.hypot(point[0], point[2]) * plate - inner) / (outer - inner));
        if (!color) return;
        const block = toBlock(point, { color }, plate);
        block.size.y = plate * 0.35;
        ring.push(block);
    });
    return [...body, ...ring];
}

/** Planets built only out of blocks, in place of the model from the file. */
export const blockWorlds: Record<string, () => Block[]> = {
    saturn: createBands,
    skarnis: createDarkSide,
    aerolith: createIslands,
    neptune: () => createFrozenOcean(0.34),
};
