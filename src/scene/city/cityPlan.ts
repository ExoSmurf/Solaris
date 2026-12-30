import { cityLight } from '../../config/city.ts';
import { createGrid, hash } from './blockGrid.ts';
import type { Paint } from './blockGrid.ts';
import type { BakeLight } from './bake.ts';
import { VIOLET, addMachines, createPalette, onBothSides } from './hull.ts';

/**
 * A city on a wide plate with cut corners. A stepped keel hangs under it, and a harbor cuts deep into its front.
 */
export function planCity() {
    const grid = createGrid([-60, -58, -60], [60, 66, 60]);
    const p = createPalette(grid, {
        hull: [0xb4b6b8, 0xa3a6aa, 0xc6c6c4, 0x868a92], dark: 0x4b4f5c, deep: 0x2b2d38, accent: 0x2f8f9c, second: 0xb8533c,
    });
    /** Eight sides, with the cut corners made of big steps. */
    const isOn = (x: number, z: number, radius: number) => {
        const a = Math.max(Math.abs(x), Math.abs(z));
        const b = Math.min(Math.abs(x), Math.abs(z));
        return a <= radius && Math.ceil(a / 4) + Math.ceil(b / 4) <= Math.ceil((radius * 1.46) / 4);
    };
    const layer = (radius: number, y0: number, y1: number, paint: Paint) => grid.box(-radius, radius, y0, y1, -radius, radius, (x, y, z) => {
        if (!isOn(x, z, radius)) return grid.get(x, y, z);
        return typeof paint === 'function' ? paint(x, y, z) : paint;
    });
    layer(56, -2, 0, p.plates);
    layer(52, -4, -3, (x, y, z) => (y === -3 && hash(x + z, y) > 0.12 ? p.rooms : p.dark));
    layer(56, -8, -5, p.plates);
    layer(48, -11, -9, p.plates);
    layer(44, -12, -12, p.violetLine);
    layer(38, -17, -13, p.lived(0.1));
    layer(28, -20, -18, p.plates);
    layer(25, -21, -21, p.violetLine);
    layer(22, -29, -22, p.lived(0.2));
    layer(15, -31, -30, p.plates);
    layer(11, -42, -32, p.lived(0.24));
    layer(7, -47, -43, p.dark);
    grid.box(0, 0, -56, -48, 0, 0, p.dark);
    grid.set(0, -57, 0, p.beacon);
    for (const [radius, y, seed] of [[47, -12, 21], [37, -18, 22], [27, -21, 23]]) {
        addMachines(grid, { x: [-radius, radius], z: [-radius, radius], y, up: -1, share: 0.5, seed, paints: [p.dark, p.vent, p.plates], tall: 4 });
    }

    const isAvenue = (x: number, z: number) => Math.abs(x) + Math.abs(z) > 0 && (Math.abs(z + 18) <= 1 || Math.abs(Math.abs(x) - 30) <= 1);
    layer(40, 1, 2, p.plates);
    layer(30, 3, 4, p.plates);

    /** Splits the ground into lots of different sizes; the closer to the middle, the taller the house. */
    function build(x0: number, x1: number, z0: number, z1: number, depth: number) {
        const wide = x1 - x0;
        const long = z1 - z0;
        const chance = hash(x0, z0, depth + 50);
        if (Math.max(wide, long) > 13 || (Math.max(wide, long) > 7 && chance < 0.72)) {
            const cut = 0.35 + 0.3 * hash(x1, z1, depth);
            if (wide > long) {
                const at = Math.round(x0 + wide * cut);
                build(x0, at - 1, z0, z1, depth + 1);
                build(at + 1, x1, z0, z1, depth + 1);
            } else {
                const at = Math.round(z0 + long * cut);
                build(x0, x1, z0, at - 1, depth + 1);
                build(x0, x1, at + 1, z1, depth + 1);
            }
            return;
        }
        const x = (x0 + x1) / 2;
        const z = (z0 + z1) / 2;
        const isGround = [[x0, z0], [x0, z1], [x1, z0], [x1, z1]].every(([a, b]) => isOn(a, b, 46));
        if (!isGround || isAvenue(Math.round(x), Math.round(z)) || Math.min(wide, long) < 1) return;
        const far = Math.hypot(x, z + 18);
        const height = Math.round(3 + 34 * Math.exp(-((far / 21) ** 2)) * (0.35 + 0.9 * chance) + 5 * hash(x0, z1, 61) ** 2);
        const lit = p.lived(0.1 + 0.25 * hash(z0, x1, 62));
        grid.box(x0, x1, 1, Math.max(2, Math.round(height * 0.6)), z0, z1, lit);
        if (Math.min(wide, long) >= 3) grid.box(x0 + 1, x1 - 1, 1, height, z0 + 1, z1 - 1, lit);
        const roof = hash(x0, z0, 63);
        const top = Math.min(wide, long) >= 3 ? 1 : 0;
        if (roof < 0.16) grid.paint(x0 + top, x1 - top, height, height, z0 + top, z1 - top, p.accent);
        else if (roof < 0.6) grid.box(Math.round(x), Math.round(x) + 1, height + 1, height + 1, Math.round(z), Math.round(z) + 1, p.vent);
        if (height > 16 && roof > 0.55) {
            grid.box(Math.round(x), Math.round(x), height + 1, height + 6, Math.round(z), Math.round(z), p.dark);
            grid.set(Math.round(x), height + 7, Math.round(z), p.beacon);
        }
    }
    build(-46, -18, -46, 46, 0);
    build(18, 46, -46, 46, 1);
    build(-17, 17, -46, -30, 2);

    const tiers = [[9, 1, 22], [7, 23, 36], [5, 37, 47], [3, 48, 54]];
    for (const [half, y0, y1] of tiers) {
        grid.box(-half, half, y0, y1, -18 - half, -18 + half, p.lived(0.3));
        onBothSides((side) => onBothSides((other) => grid.box(side * half, side * half, y0, y1 + 2, -18 + other * half, -18 + other * half, p.plates)));
        grid.box(-half, half, y1, y1, -18 - half, -18 + half, p.dark);
    }
    grid.box(-11, 11, 29, 31, -29, -7, p.plates);
    grid.box(-11, 11, 30, 30, -29, -7, (x, _y, z) => (Math.abs(x) === 11 || z === -29 || z === -7 ? p.rooms : p.dark));
    grid.box(0, 0, 14, 27, -11, -11, p.violet);
    grid.box(0, 0, 32, 46, -13, -13, p.violet);
    grid.box(0, 0, 55, 63, -18, -18, p.dark);
    grid.set(0, 64, -18, p.beacon);

    addMachines(grid, { x: [-55, 55], z: [-55, 55], y: 1, share: 0.5, seed: 27, paints: [p.dark, p.vent, p.plates], tall: 2 });

    grid.box(-15, 15, -30, 66, 4, 60, 0);
    grid.box(-17, 17, -11, 13, -6, 3, p.lived(0.14));
    grid.box(-14, 14, 14, 16, -6, 1, p.plates);
    grid.box(-14, 14, 15, 15, 2, 2, p.rooms);
    grid.box(-11, 11, -8, 9, -8, 3, 0);
    grid.box(-11, 11, -8, 9, -9, -9, (x, y) => (Math.abs(x) % 5 === 0 ? p.dark : y % 5 === 0 ? p.line : p.rooms));
    grid.box(-11, 11, -9, -9, -8, 3, (x) => (Math.abs(x) === 5 ? p.lamp : p.dark));
    const harborWall = (x: number, y: number, z: number) => {
        if (z % 8 === 0) return p.dark;
        if (y === -9) return p.violetLine;
        if (y === -3 || y === -4) return p.rooms;
        return y > -2 ? p.plates(x, y, z) : p.vent;
    };
    grid.box(-12, 12, 10, 10, 4, 4, p.violet);
    grid.box(-12, 12, -9, -9, 4, 4, p.violet);
    onBothSides((side) => {
        grid.box(side * 12, side * 12, -9, 10, 4, 4, p.violet);
        for (let z = 5; z <= 56; z += 1) {
            if (!grid.get(side * 16, -1, z)) continue;
            grid.paint(side * 16, side * 16, -11, 0, z, z, harborWall);
            grid.set(side * 16, 1, z, z % 8 < 4 ? p.accent : p.dark);
            grid.box(side * 17, side * 17, 1, 12, z, z, 0);
        }
        for (const z of [18, 38]) {
            grid.box(side * 12, side * 16, -5, -3, z - 1, z + 1, p.second);
            grid.set(side * 11, -4, z, p.violet);
        }
        for (const [x, z] of [[24, 49], [49, 14], [49, -14]]) {
            grid.box(side * (x - 5), side * (x + 5), 1, 14, z - 5, z + 5, 0);
            grid.box(side * (x - 5), side * (x + 5), 1, 1, z - 5, z + 5, (a, _y, b) => (Math.abs(Math.abs(a) - x) === 5 || Math.abs(b - z) === 5 ? p.line : p.dark));
        }
    });

    const light: BakeLight = {
        ...cityLight,
        lamps: [
            { at: [0, 0, 26], color: VIOLET, power: 1.4, range: 30 },
            { at: [0, 0, 6], color: 0x6f9dff, power: 1.3, range: 34 },
            { at: [0, 0, -3], color: 0xfff0d8, power: 1, range: 18 },
            { at: [0, 22, -4], color: VIOLET, power: 1.2, range: 30 },
            { at: [0, -46, 40], color: VIOLET, power: 1.6, range: 90 },
        ],
    };
    return { grid, light };
}
