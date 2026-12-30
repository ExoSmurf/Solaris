import { cityLight } from '../../config/city.ts';
import { createGrid } from './blockGrid.ts';
import type { Place } from './blockGrid.ts';
import type { BakeLight } from './bake.ts';
import { VIOLET, addMachines, createPalette, onBothSides } from './hull.ts';

/**
 * A carrier like a tuning fork: two long hulls and an open dock between them. The bridge joins both hulls above the dock.
 * @param sun - direction to the sun, as seen from the carrier
 */
export function planCarrier(sun: Place) {
    const grid = createGrid([-40, -26, -74], [40, 34, 74]);
    const p = createPalette(grid, {
        hull: [0x9a9eab, 0x8a8e9c, 0xa9adb8, 0x747886], dark: 0x4a4d5a, deep: 0x2b2d38, accent: 0xc9832f, second: 0xa8433a,
    });

    /** Cross-section of one hull: widest in the middle, thinner and lower towards the bow. */
    const outer = (z: number) => (z < -8 ? 30 : 30 - 2 * Math.floor((z + 8) / 12));
    const half = (z: number) => (z < -20 ? 9 : Math.max(4, 9 - Math.floor((z + 20) / 16)));
    onBothSides((side) => {
        for (let z = -62; z <= 66; z += 1) {
            const wide = outer(z);
            const high = half(z);
            for (let y = -high; y <= high; y += 1) {
                const edge = wide - Math.ceil(Math.max(0, Math.abs(y) - 2) / 3) * 4;
                for (let x = 12; x <= edge; x += 1) grid.set(side * x, y, z, p.plates);
            }
        }
        for (let z = -58; z <= 60; z += 1) {
            const wide = outer(z);
            for (let x = wide - 2; x <= wide; x += 1) grid.box(side * x, side * x, -1, 1, z, z, 0);
            grid.box(side * (wide - 3), side * (wide - 3), -1, 1, z, z, z % 13 === 0 ? p.vent : p.rooms);
            if (z % 4 === 0) grid.box(side * (wide - 2), side * (wide - 2), -1, z % 8 === 0 ? 1 : 0, z, z, p.dark);
            if (z % 24 < 2) grid.box(side * (wide - 1), side * wide, -1, 1, z, z, p.plates);
        }
        for (let z = -34; z <= 60; z += 1) {
            const high = half(z);
            grid.set(side * 12, high - 2, z, p.violetLine);
            grid.set(side * 12, -high + 2, z, p.violetLine);
            if (high > 4) {
                for (let y = -high + 3; y <= high - 3; y += 1) grid.set(side * 12, y, z, z % 10 === 0 ? p.dark : (y % 3 === 0 ? p.rooms : p.vent));
            }
            if (z % 10 === 0) grid.box(side * 11, side * 11, -high + 1, high - 1, z, z + 1, p.dark);
        }
        for (const [from, to] of [[56, 58], [61, 62]]) grid.paint(side * 12, side * 34, -9, 9, from, to, p.accent);
        grid.paint(side * 17, side * 19, 0, 12, -10, 40, (x, y, z) => (grid.get(x, y + 1, z) ? 0 : p.accent));
        grid.box(side * 12, side * 14, -1, 1, 67, 70, p.dark);
        grid.box(side * 13, side * 13, 0, 0, 71, 73, p.dark);
        grid.set(side * 13, 0, 74, p.beacon);
    });

    grid.box(-30, 30, -9, 9, -62, -38, (x, y, z) => (Math.abs(x) + Math.ceil(Math.max(0, Math.abs(y) - 2) / 3) * 4 <= 30 ? p.plates(x, y, z) : 0));
    onBothSides((side) => {
        for (let z = -60; z <= -39; z += 1) {
            grid.box(side * 28, side * 30, -1, 1, z, z, 0);
            grid.set(side * 27, 0, z, p.rooms);
        }
    });
    grid.box(-11, 11, -8, 8, -39, -34, p.plates);
    grid.box(-9, 9, -5, 5, -48, -34, 0);
    grid.box(-9, 9, -5, 5, -49, -49, (x, y) => (Math.abs(x) % 4 === 0 ? p.dark : y % 3 === 0 ? p.lamp : p.rooms));
    grid.box(-9, 9, -6, -6, -48, -34, (x) => (Math.abs(x) === 4 ? p.lamp : p.dark));
    grid.box(-10, 10, 6, 6, -33, -33, p.violet);
    grid.box(-10, 10, -6, -6, -33, -33, p.violet);
    onBothSides((side) => grid.box(side * 10, side * 10, -6, 6, -33, -33, p.violet));

    const deck = [[-26, 26, 10, 12, -60, -36], [-21, 21, 13, 15, -58, -38], [-15, 15, 16, 18, -56, -41]];
    for (const [x0, x1, y0, y1, z0, z1] of deck) {
        grid.box(x0, x1, y0, y1, z0, z1, p.plates);
        grid.box(x0, x1, y0 + 1, y0 + 1, z1, z1, p.rooms);
        grid.box(x0, x0, y0 + 1, y0 + 1, z0, z1, p.rooms);
        grid.box(x1, x1, y0 + 1, y0 + 1, z0, z1, p.rooms);
    }
    grid.box(-12, -5, 19, 30, -54, -46, p.lived(0.1));
    grid.box(-12, -5, 27, 28, -45, -45, p.lamp);
    grid.box(-14, -3, 26, 29, -55, -46, p.plates);
    grid.box(-14, -3, 27, 28, -45, -45, p.rooms);
    grid.box(-11, -11, 31, 33, -52, -52, p.dark);
    grid.set(-11, 34, -52, p.beacon);
    grid.box(5, 10, 19, 23, -53, -46, p.lived(0.12));
    grid.box(7, 7, 24, 32, -50, -50, p.dark);
    grid.box(5, 9, 28, 28, -50, -50, p.dark);
    grid.set(7, 33, -50, p.beacon);

    onBothSides((side) => {
        grid.box(side * 13, side * 22, 8, 14, -8, 4, (x, y, z) => (Math.abs(x) - 13 > 16 - y ? 0 : p.plates(x, y, z)));
        grid.box(side * 15, side * 17, 15, 17, -6, 2, p.plates);
        grid.box(side * 22, side * 22, 10, 10, -7, 3, p.rooms);
    });
    grid.box(-17, 17, 15, 19, -7, 3, p.plates);
    grid.box(-17, 17, 17, 17, 4, 4, p.rooms);
    grid.box(-17, 17, 16, 16, 4, 4, p.dark);
    grid.box(-17, 17, 18, 18, 4, 4, p.plates);
    grid.box(-9, 9, 20, 22, -6, 1, p.plates);
    grid.box(-8, 8, 21, 21, 2, 2, p.rooms);
    grid.box(-4, 4, 23, 23, -5, -1, p.accent);
    grid.box(-13, 13, 14, 14, -4, 0, (x) => (x % 5 === 0 ? p.violet : p.dark));

    for (const [y, x] of [[0, -21], [0, 21], [0, -8], [0, 8]]) {
        const wide = Math.abs(x) > 10 ? 6 : 4;
        grid.box(x - wide, x + wide, y - wide, y + wide, -68, -62, p.dark);
        grid.box(x - wide + 1, x + wide - 1, y - wide + 1, y + wide - 1, -68, -66, 0);
        grid.box(x - wide + 1, x + wide - 1, y - wide + 1, y + wide - 1, -65, -65, p.engine);
    }

    for (const [from, to, level] of [[-34, -12, 9], [6, 24, 8], [26, 38, 6], [40, 52, 5]]) {
        onBothSides((side) => {
            const range: [number, number] = side > 0 ? [13, 24] : [-24, -13];
            for (let y = level + 2; y >= 2; y -= 1) {
                addMachines(grid, { x: range, z: [from, to], y, share: 0.55, seed: 11 + side, paints: [p.dark, p.plates, p.plates, p.vent, p.deep] });
                addMachines(grid, { x: range, z: [from, to], y: -y, up: -1, share: 0.5, seed: 31 + side, paints: [p.dark, p.plates, p.vent] });
            }
        });
    }
    addMachines(grid, { x: [-26, 26], z: [-60, -38], y: 13, share: 0.6, seed: 3, paints: [p.dark, p.plates, p.vent] });
    addMachines(grid, { x: [-21, 21], z: [-58, -40], y: 16, share: 0.6, seed: 4, paints: [p.dark, p.plates, p.vent] });
    addMachines(grid, { x: [-15, 15], z: [-56, -43], y: 19, share: 0.5, seed: 5, paints: [p.dark, p.plates] });
    addMachines(grid, { x: [-28, 28], z: [-60, -40], y: -10, up: -1, share: 0.7, seed: 6, paints: [p.dark, p.plates, p.vent], tall: 4 });

    onBothSides((side) => {
        for (const z of [22, 46]) {
            grid.box(side * 12, side * 13, -1, 1, z - 1, z + 1, p.accent);
            grid.set(side * 11, 0, z, p.violet);
        }
    });

    const light: BakeLight = {
        sun,
        sunColor: cityLight.sunColor,
        above: 0x343a55,
        below: 0x282238,
        lamps: [
            { at: [0, 0, 34], color: VIOLET, power: 1.1, range: 34 },
            { at: [0, 0, -36], color: 0x7f9dff, power: 2, range: 36 },
            { at: [0, 0, -40], color: 0xfff0d8, power: 1.6, range: 16 },
            { at: [0, 13, -2], color: VIOLET, power: 0.8, range: 24 },
            { at: [0, 0, -72], color: 0x8fb8ff, power: 2, range: 26, hasShadow: false },
        ],
    };
    return { grid, light };
}
