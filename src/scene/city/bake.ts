import { hash } from './blockGrid.ts';
import type { BlockGrid, Place } from './blockGrid.ts';

interface Lamp {
    at: Place;
    color: number;
    power: number;
    /** The light ends this many blocks away. */
    range: number;
    hasShadow?: boolean;
}

/** Light of a model. It is saved in the colors of the blocks, so no lamps are needed later. */
export interface BakeLight {
    /** Direction to the sun. */
    sun: Place;
    sunColor: { color: number; power: number };
    above: number;
    below: number;
    lamps: Lamp[];
}

/** Arrays ready to become a geometry. They can be moved out of a worker without copying. */
export interface BakedBlocks {
    /** Attributes: the array and how many numbers one corner has. */
    attributes: Record<string, { array: Float32Array; size: number }>;
    index: Uint32Array;
}

interface Growth {
    /** When the block shows up: from 0 to 1 the first ones, above 1 the late ones. */
    order: (x: number, y: number, z: number) => number;
    /** The same world without the late blocks. Its shadows are used while the world is gray. */
    bare: BlockGrid;
}

const FACES: { n: Place; u: Place; v: Place }[] = [
    { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
    { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
    { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
    { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
    { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
    { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
];
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
/** Light in a corner between blocks, by how many of the three neighbors are missing. */
const CORNER_LIGHT = [0.34, 0.58, 0.8, 1];
const FAR = 400;

const dot = (a: Place, b: Place) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const along = (from: Place, way: Place, far: number): Place => [from[0] + way[0] * far, from[1] + way[1] * far, from[2] + way[2] * far];

/**
 * Color from the sRGB hex number to linear light, multiplied by `power`.
 */
export function toLinear(hex: number, power = 1) {
    return [hex >> 16, hex >> 8, hex].map((value) => {
        const c = (value & 255) / 255;
        return (c < 0.04045 ? c * 0.0773993808 : (c * 0.9478672986 + 0.0521327014) ** 2.4) * power;
    }) as Place;
}

/** How dark each corner of a face is because of the blocks around it. */
function cornerLights({ get }: BlockGrid, start: Place, u: Place, v: Place) {
    return CORNERS.map(([a, b]) => {
        const sideways = along(start, u, a);
        const isSide = get(...sideways) > 0;
        const isAbove = get(...along(start, v, b)) > 0;
        const isDiagonal = get(...along(sideways, v, b)) > 0;
        return CORNER_LIGHT[isSide && isAbove ? 0 : 3 - Number(isSide) - Number(isAbove) - Number(isDiagonal)];
    });
}

/**
 * Turns the grid into one mesh. Faces that nobody can see are left out, so no two surfaces lie in the same place.
 * Light, shadows and dark corners are computed here once and saved in the colors.
 * With `growth` the mesh keeps all its faces and gets what it needs to be built block by block.
 */
export function bakeBlocks(grid: BlockGrid, { sun, sunColor, above, below, lamps }: BakeLight, growth?: Growth): BakedBlocks {
    const position: number[] = [];
    const shade: number[] = [];
    const light: number[] = [];
    const info: number[] = [];
    const uv: number[] = [];
    const cell: number[] = [];
    const clay: number[] = [];
    const index: number[] = [];
    const length = Math.hypot(...sun);
    const sunWay = sun.map((value) => value / length) as Place;
    const key = toLinear(sunColor.color, sunColor.power);
    const sky = toLinear(above);
    const ground = toLinear(below);
    const paints = grid.materials.map((material) => material && { kind: material.kind, color: toLinear(material.color), light: toLinear(material.light, material.power) });
    const bulbs = lamps.map((lamp) => ({ ...lamp, color: toLinear(lamp.color, lamp.power) }));
    const isOutside = grid.findOutside();

    /** Light from the sky and the sun on a face; `blocks` are the ones that throw shadows. */
    function daylight(blocks: BlockGrid, middle: Place, n: Place): Place {
        const facing = dot(n, sunWay);
        const isLit = facing > 0 && !blocks.isBlocked(along(middle, n, 0.02), sunWay, FAR);
        return sky.map((value, i) => ground[i] + (value - ground[i]) * (0.5 + 0.5 * n[1]) + (isLit ? key[i] * facing : 0)) as Place;
    }

    function addLamps(shine: Place, middle: Place, n: Place) {
        for (const { at, color, range, hasShadow = true } of bulbs) {
            const way = along(at, middle, -1);
            const far = Math.hypot(...way);
            const angle = dot(n, way) / Math.max(far, 0.001);
            if (far > range || angle <= 0) continue;
            if (hasShadow && grid.isBlocked(middle, way.map((value) => value / far) as Place, far - 0.8)) continue;
            const strength = angle * (1 - far / range) ** 2;
            for (let i = 0; i < 3; i += 1) shine[i] += color[i] * strength;
        }
    }

    function addFace(x: number, y: number, z: number, { n, u, v }: (typeof FACES)[number]) {
        const paint = paints[grid.get(x, y, z)]!;
        const middle = along([x, y, z], n, 0.52);
        const start = along([x, y, z], n, 1);
        const shine = daylight(grid, middle, n);
        if (!grid.get(...start)) addLamps(shine, middle, n);
        const dark = cornerLights(grid, start, u, v);
        const plain = growth && daylight(growth.bare, middle, n);
        const plainDark = growth && cornerLights(growth.bare, start, u, v);
        const seed = hash(x, y, z);
        const first = position.length / 3;

        CORNERS.forEach(([a, b], i) => {
            position.push(...along(along(along([x, y, z], n, 0.5), u, a / 2), v, b / 2));
            for (let c = 0; c < 3; c += 1) shade.push(paint.color[c] * shine[c] * dark[i]);
            light.push(...paint.light);
            uv.push((a + 1) / 2, (b + 1) / 2);
            info.push(paint.kind, seed);
            if (!growth || !plain || !plainDark) return;
            const gray = 0.17 * (plain[0] + plain[1] + plain[2]);
            clay.push(gray * plainDark[i], (gray + 0.012) * plainDark[i], (gray + 0.024) * plainDark[i]);
            cell.push(x, y, z, growth.order(x, y, z));
        });
        if (dark[0] + dark[2] > dark[1] + dark[3]) index.push(first, first + 1, first + 2, first, first + 2, first + 3);
        else index.push(first + 1, first + 2, first + 3, first + 1, first + 3, first);
    }

    const { min, max } = grid;
    for (let x = min[0]; x <= max[0]; x += 1) {
        for (let y = min[1]; y <= max[1]; y += 1) {
            for (let z = min[2]; z <= max[2]; z += 1) {
                if (!grid.get(x, y, z)) continue;
                for (const face of FACES) {
                    if (growth || isOutside(x + face.n[0], y + face.n[1], z + face.n[2])) addFace(x, y, z, face);
                }
            }
        }
    }

    const attributes: BakedBlocks['attributes'] = {
        position: { array: new Float32Array(position), size: 3 },
        shade: { array: new Float32Array(shade), size: 3 },
        light: { array: new Float32Array(light), size: 3 },
        uv: { array: new Float32Array(uv), size: 2 },
        info: { array: new Float32Array(info), size: 2 },
    };
    if (growth) {
        attributes.cell = { array: new Float32Array(cell), size: 4 };
        attributes.clay = { array: new Float32Array(clay), size: 3 };
    }
    return { attributes, index: new Uint32Array(index) };
}

/**
 * Ends of the lines along the edges of a shape, where its surface turns. Flat areas stay empty, so it looks like a sketch.
 */
export function sketchLines({ min, max, get }: BlockGrid) {
    const ends: number[] = [];
    const isBlock = (x: number, y: number, z: number) => get(x, y, z) > 0;

    function addEdge(corner: Place, axis: number) {
        const a = (axis + 1) % 3;
        const b = (axis + 2) % 3;
        const near = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([i, j]) => {
            const cell: Place = [...corner];
            cell[a] -= i;
            cell[b] -= j;
            return isBlock(...cell);
        });
        const count = near.filter(Boolean).length;
        const isTurn = count === 1 || count === 3 || (count === 2 && near[0] === near[3]);
        if (!isTurn) return;
        const start = corner.map((value) => value - 0.5);
        const end = [...start];
        end[axis] += 1;
        ends.push(...start, ...end);
    }

    for (let x = min[0]; x <= max[0] + 1; x += 1) {
        for (let y = min[1]; y <= max[1] + 1; y += 1) {
            for (let z = min[2]; z <= max[2] + 1; z += 1) {
                for (let axis = 0; axis < 3; axis += 1) addEdge([x, y, z], axis);
            }
        }
    }
    return new Float32Array(ends);
}
