import * as THREE from 'three';
import { toRgb } from './blocks.ts';
import type { Rgb } from './blocks.ts';
import { sendCopies } from './copies.ts';
import { MOST_DROPS } from './falling.ts';
import type { Falling } from './falling.ts';
import { HALF, columnOf, rowOf } from './ground.ts';

const MOST_STEAM = 260;
const STEAM_LIFE = 1.6;
const STEAM = toRgb('#e8eef8');

/** Many small cubes in one mesh. Every frame they are written again from the start of the list. */
export function createCubes(count: number, material: THREE.Material) {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, count);
    const places = mesh.instanceMatrix.array;
    const colors = new Float32Array(count * 3);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
    for (let i = 0; i < count; i += 1) places[i * 16 + 15] = 1;
    mesh.count = 0;

    return {
        mesh,

        /** Adds one cube. */
        put(x: number, y: number, z: number, size: number, color: Rgb, light = 1) {
            if (mesh.count >= count) return;
            const at = mesh.count * 16;
            places[at] = size;
            places[at + 5] = size;
            places[at + 10] = size;
            places[at + 12] = x;
            places[at + 13] = y;
            places[at + 14] = z;
            for (let k = 0; k < 3; k += 1) colors[mesh.count * 3 + k] = color[k] * light;
            mesh.count += 1;
        },

        /** Sends the cubes to the GPU. */
        flush: () => sendCopies(mesh),
    };
}

/**
 * Draws everything that falls on the plate, and the steam over lava.
 * @param heightOf - height of the surface at a cell
 */
export function createDrops({ drops }: Pick<Falling, 'drops'>, heightOf: (cell: number) => number) {
    const rain = createCubes(MOST_DROPS, new THREE.MeshLambertMaterial());
    const steam = createCubes(MOST_STEAM, new THREE.MeshLambertMaterial());
    const puffs: { x: number; y: number; z: number; age: number }[] = [];
    const group = new THREE.Group();
    group.add(rain.mesh, steam.mesh);

    return {
        group,

        /** Lets a puff of steam out of the cell. */
        puff(cell: number) {
            if (puffs.length >= MOST_STEAM) return;
            puffs.push({ x: columnOf(cell) - HALF + 0.5, y: heightOf(cell) + 1, z: rowOf(cell) - HALF + 0.5, age: 0 });
        },

        /** Lets the steam rise. */
        update(dt: number) {
            for (let i = puffs.length - 1; i >= 0; i -= 1) {
                puffs[i].age += dt;
                if (puffs[i].age > STEAM_LIFE) puffs.splice(i, 1);
            }
        },

        /** Writes the cubes for this frame. */
        draw() {
            rain.mesh.count = 0;
            steam.mesh.count = 0;
            for (const { serving: { cell, type }, y, color } of drops) {
                rain.put(columnOf(cell) - HALF + 0.5, y, rowOf(cell) - HALF + 0.5, type === 'tree' ? 3.4 : 2.2, color);
            }
            for (const { x, y, z, age } of puffs) {
                steam.put(x + Math.sin(age * 3 + x) * 2, y + age * 28, z, 5 * (1 - age / (STEAM_LIFE + 0.1)), STEAM, 0.95);
            }
            rain.flush();
            steam.flush();
        },

        /** Forgets the steam. */
        clear() {
            puffs.length = 0;
        },
    };
}
