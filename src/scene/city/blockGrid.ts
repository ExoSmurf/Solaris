/** Kinds of block faces, drawn as 4 by 4 pixels in the shader. */
export const KIND = { plain: 0, windows: 1, glow: 2, vent: 3, blink: 4, stripe: 5 };

export type Place = [number, number, number];
/** Number of a material, or a function that picks it for a block. 0 is empty space. */
export type Paint = number | ((x: number, y: number, z: number) => number);
export type BlockGrid = ReturnType<typeof createGrid>;

interface Material {
    color: number;
    kind: number;
    light: number;
    power: number;
}

/**
 * Always the same random number from 0 to 1 for the same place.
 */
export function hash(x: number, y = 0, z = 0) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647 ^ 0x5bd1e995);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * A box of space that keeps the material of every block in it. It does not use Three.js, so it also works in a worker.
 */
export function createGrid(min: Place, max: Place) {
    const size = max.map((value, i) => value - min[i] + 1);
    const cells = new Uint8Array(size[0] * size[1] * size[2]);
    const materials: (Material | null)[] = [null];
    const at = (x: number, y: number, z: number) => ((x - min[0]) * size[1] + y - min[1]) * size[2] + z - min[2];
    const isInside = (x: number, y: number, z: number) => x >= min[0] && y >= min[1] && z >= min[2] && x <= max[0] && y <= max[1] && z <= max[2];
    const get = (x: number, y: number, z: number) => (isInside(x, y, z) ? cells[at(x, y, z)] : 0);

    function set(x: number, y: number, z: number, paint: Paint) {
        if (isInside(x, y, z)) cells[at(x, y, z)] = typeof paint === 'function' ? paint(x, y, z) : paint;
    }

    function box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, paint: Paint) {
        for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x += 1) {
            for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y += 1) {
                for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z += 1) set(x, y, z, paint);
            }
        }
    }

    return {
        min,
        max,
        materials,

        /** Material of the block, or 0 when there is none. */
        get,

        /** Puts one block. */
        set,

        /** Fills a box, corners included. Paint 0 cuts a hole. */
        box,

        /** Adds a material and returns its number. The colors are those of the block and of its light. */
        add(color: number, { kind = KIND.plain, light = 0, power = 1 } = {}) {
            materials.push({ color, kind, light, power });
            return materials.length - 1;
        },

        /** Changes only the blocks that already exist. */
        paint(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, paint: Paint) {
            box(x0, x1, y0, y1, z0, z1, (x, y, z) => {
                const old = get(x, y, z);
                if (!old) return 0;
                return typeof paint === 'function' ? paint(x, y, z) || old : paint;
            });
        },

        /** Finds the empty cells that can be reached from the corner. Only the blocks next to them can be seen. */
        findOutside() {
            const open = new Uint8Array(cells.length);
            const queue = new Int32Array(cells.length);
            const [wide, tall, deep] = size;
            let waiting = 0;
            const visit = (cell: number) => {
                if (open[cell] || cells[cell]) return;
                open[cell] = 1;
                queue[waiting] = cell;
                waiting += 1;
            };
            visit(0);
            while (waiting > 0) {
                waiting -= 1;
                const cell = queue[waiting];
                const z = cell % deep;
                const y = Math.floor(cell / deep) % tall;
                const x = Math.floor(cell / (deep * tall));
                if (x > 0) visit(cell - deep * tall);
                if (x < wide - 1) visit(cell + deep * tall);
                if (y > 0) visit(cell - deep);
                if (y < tall - 1) visit(cell + deep);
                if (z > 0) visit(cell - 1);
                if (z < deep - 1) visit(cell + 1);
            }
            return (x: number, y: number, z: number) => !isInside(x, y, z) || open[at(x, y, z)] === 1;
        },

        /** Whether a ray hits a block before it goes this far. */
        isBlocked(from: Place, way: Place, limit: number) {
            const cell = from.map(Math.round) as Place;
            const step = way.map(Math.sign);
            const delta = way.map((value) => (value ? Math.abs(1 / value) : Infinity));
            const next = way.map((value, i) => (value ? (cell[i] + step[i] * 0.5 - from[i]) / value : Infinity));
            for (;;) {
                const side = next[1] < next[2] ? 1 : 2;
                const axis = next[0] < next[side] ? 0 : side;
                if (next[axis] > limit) return false;
                cell[axis] += step[axis];
                next[axis] += delta[axis];
                if (!isInside(...cell)) return false;
                if (cells[at(...cell)]) return true;
            }
        },
    };
}
