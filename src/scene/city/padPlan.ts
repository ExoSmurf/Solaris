import { city, cityHull, cityLight } from '../../config/city.ts';
import type { BakeLight } from './bake.ts';
import { createGrid } from './blockGrid.ts';
import type { Paint } from './blockGrid.ts';
import { VIOLET, createPalette } from './hull.ts';

/**
 * The round landing pad in front of the harbor, with a bridge to the city. The plate of the kitchen lies on it.
 */
export function planPad() {
    const { at: [, , middle], radius } = city.pad;
    const grid = createGrid([-22, -16, 56], [22, 14, middle + radius + 4]);
    const p = createPalette(grid, cityHull);
    const distance = (x: number, z: number) => Math.hypot(x, z - middle);

    function disc(size: number, y0: number, y1: number, paint: Paint) {
        grid.box(-size, size, y0, y1, middle - size, middle + size, (x, y, z) => {
            if (distance(x, z) > size + 0.3) return grid.get(x, y, z);
            return typeof paint === 'function' ? paint(x, y, z) : paint;
        });
    }

    disc(12, -9, -7, p.dark);
    disc(5, -15, -10, p.lived(0.3));
    disc(16, -6, -4, p.lived(0.22));
    disc(18, -3, -3, p.violetLine);
    disc(radius, -2, -1, (x, y, z) => (y === -1 ? p.rooms : p.plates(x, y, z)));
    disc(radius, 0, 0, (x, _y, z) => {
        const far = distance(x, z);
        if (far > radius - 0.8) return p.dark;
        if (far <= radius - 2.4) return p.deep;
        const angle = Math.atan2(z - middle, x) * 180 / Math.PI;
        return Math.abs(((angle + 375) % 30) - 15) < 3 ? p.violet : p.dark;
    });

    const bridgeEnd = middle - radius + 1;
    grid.box(-3, 3, -2, 0, 56, bridgeEnd, (x, y, z) => {
        if (y < 0) return p.plates(x, y, z);
        if (Math.abs(x) < 3) return p.deep;
        return z % 3 === 0 ? p.violet : p.dark;
    });
    grid.box(-2, 2, -3, -3, 56, bridgeEnd, p.vent);

    const light: BakeLight = {
        ...cityLight,
        lamps: [
            { at: [0, 3, bridgeEnd], color: VIOLET, power: 1.2, range: 22 },
            { at: [0, -14, middle], color: VIOLET, power: 1.3, range: 30 },
        ],
    };
    return { grid, light };
}
