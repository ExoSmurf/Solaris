import * as THREE from 'three';
import { blocks, toRgb, waters } from './blocks.ts';
import type { Rgb } from './blocks.ts';
import { createCubes } from './drops.ts';
import { HALF, SIZE, columnOf, hash, rowOf } from './ground.ts';
import type { Ground } from './ground.ts';
import type { Trees } from './trees.ts';

interface Column {
    /** Height in big blocks. */
    top: number;
    color: Rgb;
    side: Rgb;
}

const MOST_CUBES = 40_000;

/** The number that repeats the most. */
function mostCommon(counts: Map<number, number>) {
    return [...counts].reduce((best, next) => (next[1] > best[1] ? next : best), [0, 0])[0];
}

/**
 * The same world from bigger blocks. From far away the real blocks are smaller than a pixel and they flicker.
 * @param step - how many blocks one big block is wide; it has to divide the plate evenly
 */
export function createMiniature(step: number, clipping: THREE.MaterialParameters) {
    const { mesh, put, flush } = createCubes(MOST_CUBES, new THREE.MeshLambertMaterial(clipping));
    const side = SIZE / step;
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    function measure({ height, water, stream, block, isPlate, surface, waterKind, under }: Ground, column: number, row: number): Column | null {
        const counts = new Map<number, number>();
        let total = 0;
        let count = 0;
        let wet = 0;
        for (let z = row * step; z < (row + 1) * step; z += 1) {
            for (let x = column * step; x < (column + 1) * step; x += 1) {
                const cell = z * SIZE + x;
                if (!isPlate[cell]) continue;
                count += 1;
                total += surface(cell);
                if (water[cell] || stream[cell]) wet += 1;
                else if (height[cell]) counts.set(block[cell], (counts.get(block[cell]) ?? 0) + 1);
            }
        }
        if (count < (step * step) / 2 || total === 0) return null;
        const top = Math.max(1, Math.round(total / count / step));
        if (wet > count / 2) return { top, color: waters[waterKind].usual, side: waters[waterKind].usual };
        if (!counts.size) return null;
        const main = mostCommon(counts);
        return { top, color: blocks[main].top, side: main ? blocks[under].side : blocks[main].side };
    }

    return {
        mesh,

        /** Builds the world again from what lies on the plate now. */
        build(ground: Ground, { placed, crownOf }: Pick<Trees, 'placed' | 'crownOf'>) {
            const columns = Array.from({ length: side * side }, (_, i) => measure(ground, i % side, Math.floor(i / side)));
            const topAt = (x: number, z: number) => (x < 0 || z < 0 || x >= side || z >= side ? 0 : columns[z * side + x]?.top ?? 0);
            const place = (x: number, y: number, z: number, color: Rgb) =>
                put((x + 0.5) * step - HALF, (y + 0.5) * step, (z + 0.5) * step - HALF, step, color, 0.92 + 0.16 * hash(x, y, z));
            mesh.count = 0;
            columns.forEach((column, i) => {
                if (!column) return;
                const x = i % side;
                const z = Math.floor(i / side);
                const lowest = Math.min(topAt(x - 1, z), topAt(x + 1, z), topAt(x, z - 1), topAt(x, z + 1), column.top - 1);
                for (let y = lowest; y < column.top; y += 1) place(x, y, z, y === column.top - 1 ? column.color : column.side);
            });
            const planted = new Set<number>();
            for (const prop of placed) {
                const x = Math.floor(columnOf(prop.cell) / step);
                const z = Math.floor(rowOf(prop.cell) / step);
                if (planted.has(z * side + x)) continue;
                planted.add(z * side + x);
                const { color, height } = crownOf(prop);
                const top = topAt(x, z);
                for (let y = 0; y < Math.round(height / step); y += 1) place(x, top + y, z, toRgb(color));
            }
            flush();
        },
    };
}
