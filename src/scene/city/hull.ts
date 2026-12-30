import { KIND, hash } from './blockGrid.ts';
import type { BlockGrid, Paint } from './blockGrid.ts';

interface HullColors {
    hull: number[];
    dark: number;
    deep: number;
    accent: number;
    second: number;
}

interface Machines {
    x: [number, number];
    z: [number, number];
    /** Height of the lowest block of the machines. */
    y: number;
    /** 1 when they stand on the surface, -1 when they hang under it. */
    up?: 1 | -1;
    /** Part of the surface with groups of machines. */
    share: number;
    paints: Paint[];
    seed: number;
    tall?: number;
}

export const VIOLET = 0xa06bff;
const WARM = 0xffd9a0;

/**
 * Materials shared by the city and the carrier; each of them gives its own hull colors.
 */
export function createPalette(grid: BlockGrid, { hull, dark, deep, accent, second }: HullColors) {
    const shades = hull.map((color) => grid.add(color));
    const slits = hull.map((color) => grid.add(color, { kind: KIND.windows, light: WARM, power: 1.5 }));
    const pick = {
        dark: grid.add(dark),
        deep: grid.add(deep),
        vent: grid.add(dark, { kind: KIND.vent }),
        accent: grid.add(accent),
        second: grid.add(second),
        rooms: grid.add(dark, { kind: KIND.windows, light: WARM, power: 1.9 }),
        lamp: grid.add(0x303038, { kind: KIND.glow, light: 0xfff0d8, power: 1.25 }),
        violet: grid.add(0x303038, { kind: KIND.glow, light: VIOLET, power: 1.9 }),
        engine: grid.add(0x303038, { kind: KIND.glow, light: 0x8fb8ff, power: 1.5 }),
        beacon: grid.add(0x5a2320, { kind: KIND.blink, light: 0xff4a35, power: 3 }),
        line: grid.add(dark, { kind: KIND.stripe, light: 0xfff0d8, power: 1.4 }),
        violetLine: grid.add(dark, { kind: KIND.stripe, light: VIOLET, power: 1.6 }),
    };
    /** Hull made of big plates: every plate has its own shade, and there is a darker one from time to time. */
    const plates = (x: number, y: number, z: number) => {
        const shade = hash(Math.floor((x + 200) / 5), Math.floor((y + 200) / 4), Math.floor((z + 200) / 9));
        return shades[Math.min(shades.length - 1, Math.floor(shade ** 1.6 * shades.length))];
    };
    /** The same plates with small lit windows here and there. */
    const lived = (share: number) => (x: number, y: number, z: number) => {
        if (hash(x * 3, y * 5, z * 7) > share) return plates(x, y, z);
        return slits[Math.floor(hash(y, z, x) * slits.length)];
    };
    return { ...pick, plates, lived };
}

/**
 * Small machines on a flat surface: a few sizes, more of them in groups, and empty plates between the groups.
 */
export function addMachines(grid: BlockGrid, { x: [x0, x1], z: [z0, z1], y, up = 1, share, paints, seed, tall = 2 }: Machines) {
    for (let x = x0; x <= x1; x += 1) {
        for (let z = z0; z <= z1; z += 1) {
            const isBusy = hash(Math.floor((x + 100) / 6), Math.floor((z + 100) / 8), seed) < share;
            if (!isBusy || hash(x, z, seed + 9) > 0.2 || !grid.get(x, y - up, z)) continue;
            const wide = hash(x, z, seed + 1) < 0.35 ? 1 : 0;
            const long = Math.floor(hash(x, z, seed + 2) * 4);
            const height = Math.floor(hash(x, z, seed + 3) ** 2 * tall + 0.35);
            const paint = paints[Math.floor(hash(x, z, seed + 4) * paints.length)];
            for (let a = x; a <= Math.min(x1, x + wide); a += 1) {
                for (let b = z; b <= Math.min(z1, z + long); b += 1) {
                    if (grid.get(a, y - up, b)) grid.box(a, a, y, y + up * height, b, b, paint);
                }
            }
        }
    }
}

/**
 * Builds the same thing on the left and on the right.
 */
export function onBothSides(build: (side: number) => void) {
    [-1, 1].forEach(build);
}
