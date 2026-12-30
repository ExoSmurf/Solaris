import * as THREE from 'three';
import type { Color } from '../../config/terrain.ts';
import { randomFrom } from '../math.ts';

/** Width of a planet in blocks, the same as of a head in Minecraft. */
const HEAD = 8;
/** Part of the blocks missing along the edges. */
const MISSING = 0.07;
/** Part of the corners that lose four blocks; the others lose one. */
const BIG_CORNERS = 0.35;
const CORE: Color[] = [[255, 96, 14], [255, 140, 22], [226, 62, 10], [58, 44, 40], [40, 34, 34]];

type AddSquare = (corners: THREE.Vector3[], normal: THREE.Vector3, color: Color) => void;

/**
 * Breaks blocks off the corners and edges of a cube, down to a core of lava one block deeper.
 * The choice depends only on the place, so all sides that share a block lose it together.
 */
export function createChips(box: THREE.Box3) {
    const center = box.getCenter(new THREE.Vector3());
    const depth = (box.max.x - box.min.x) / HEAD;
    const half = HEAD / 2;

    return {
        /** Size of one block. */
        depth,

        /** Whether the block at this place of the surface is broken off. */
        isMissing(place: THREE.Vector3) {
            const blocks = place.clone().sub(center).divideScalar(depth).toArray()
                .map((value) => Math.sign(value) * Math.min(half - 1, Math.floor(Math.abs(value) + 1e-4)) + (value < 0 ? -0.5 : 0.5));
            const steps = blocks.map((value) => half - 0.5 - Math.abs(value)).sort((a, b) => a - b);
            const corner = blocks.reduce((sum, value) => sum * 2 + Number(value > 0), 1);
            const reach = Number(randomFrom(corner * 37) < BIG_CORNERS);
            if (steps[0] + steps[1] + steps[2] <= reach) return true;
            return steps[1] === 0 && randomFrom(blocks[0] * 13 + blocks[1] * 131 + blocks[2] * 1709) < MISSING;
        },

        /** Adds the sides of the core, block by block. */
        addCore(add: AddSquare) {
            const size = HEAD - 2;
            for (let side = 0; side < 6; side++) {
                const axis = side >> 1;
                const sign = side % 2 ? 1 : -1;
                const point = (u: number, v: number) => new THREE.Vector3()
                    .setComponent(axis, (sign * size) / 2)
                    .setComponent((axis + 1) % 3, u - size / 2)
                    .setComponent((axis + 2) % 3, v - size / 2)
                    .multiplyScalar(depth).add(center);
                const normal = new THREE.Vector3().setComponent(axis, sign);
                for (let u = 0; u < size; u++) {
                    for (let v = 0; v < size; v++) {
                        const color = CORE[Math.floor(randomFrom(side * 100 + u * 10 + v) * CORE.length)];
                        add([point(u, v), point(u + 1, v), point(u + 1, v + 1), point(u, v + 1)], normal, color);
                    }
                }
            }
        },
    };
}
