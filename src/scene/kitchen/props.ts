import * as THREE from 'three';
import { cooking } from '../../config/kitchen.ts';
import { createBreaks } from '../breaks.ts';
import { toRgb } from './blocks.ts';
import { sendCopies } from './copies.ts';
import { HALF, columnOf, hash, rowOf } from './ground.ts';
import { drop, propKinds } from './trees.ts';
import type { Prop, PropKind, PropModel, PropModels, Trees } from './trees.ts';

/** Faces of a block: the way out and the corners. */
const FACES = [
    { way: [1, 0, 0], corners: [1, 0, 1, 1, 0, 0, 1, 1, 0, 1, 1, 1] },
    { way: [-1, 0, 0], corners: [0, 0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0] },
    { way: [0, 1, 0], corners: [0, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0] },
    { way: [0, -1, 0], corners: [0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1] },
    { way: [0, 0, 1], corners: [0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1] },
    { way: [0, 0, -1], corners: [0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0] },
];

/** Joins the visible faces of all blocks into one geometry, with the light under the crown already in the colors. */
export function propGeometry({ size, colors, blocks: list, middle }: PropModel) {
    const positions: number[] = [];
    const normals: number[] = [];
    const shades: number[] = [];
    const index: number[] = [];
    const paints = colors.map(toRgb);
    for (let i = 0; i < list.length; i += 5) {
        const [x, y, z, color, visible] = list.slice(i, i + 5);
        const from = [x - middle[0], y, z - middle[1]];
        const light = (0.88 + 0.2 * hash(x, y, z)) * (0.78 + 0.22 * Math.min(1, ((y + 2) / size[1]) * 1.6));
        FACES.forEach(({ way, corners }, side) => {
            if (!((visible >> side) & 1)) return;
            const start = positions.length / 3;
            corners.forEach((corner, k) => positions.push(corner + from[k % 3]));
            for (let k = 0; k < 4; k += 1) {
                normals.push(...way);
                shades.push(...paints[color].map((part) => Math.min(1, part * light)));
            }
            index.push(start, start + 1, start + 2, start, start + 2, start + 3);
        });
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
    geometry.setIndex(index);
    return geometry;
}

/**
 * Draws the trees and rocks. Every model is one mesh, and a planted tree is only a place in its list of copies.
 * On the screen every tree falls at its own pace, because the next click puts all of them on the ground in the simulation at once.
 */
export async function createProps(models: PropModels, material: THREE.Material, trees: Trees) {
    const group = new THREE.Group();
    const meshes = {} as Record<PropKind, THREE.InstancedMesh[]>;
    const matrix = new THREE.Matrix4();
    const fresh = new THREE.Color('#fff');
    const burnt = new THREE.Color(0.13, 0.11, 0.11);
    const takeBreak = createBreaks();

    for (const kind of propKinds) {
        meshes[kind] = [];
        for (const model of models[kind]) {
            const mesh = new THREE.InstancedMesh(propGeometry(model), material, cooking.maxCopies);
            mesh.setColorAt(0, fresh);
            mesh.count = 0;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            group.add(mesh);
            meshes[kind].push(mesh);
            await takeBreak();
        }
    }
    const allMeshes = Object.values(meshes).flat();
    const falls = new Map<Prop, Pick<Prop, 'fall' | 'speed'>>();

    /** Moves the trees that are in the air on the screen, and adds the new ones. */
    function fall(dt: number) {
        for (const [prop, body] of falls) {
            if (!drop(body, dt)) falls.delete(prop);
        }
        for (const prop of trees.placed) {
            if (prop.fall > 0 && !falls.has(prop)) falls.set(prop, { fall: prop.fall, speed: prop.speed });
        }
    }

    return {
        group,

        /** Whether a tree is in the air on the screen. */
        get isFalling() { return falls.size > 0; },

        /** Puts all trees on the ground. */
        land() {
            falls.clear();
        },

        /** Moves the falling trees by this many seconds and sends the changed places to the GPU. Returns whether anything changed. */
        draw(dt = 0) {
            const wasFalling = falls.size > 0;
            fall(dt);
            if (!trees.takeChange() && !wasFalling) return false;
            for (const mesh of allMeshes) mesh.count = 0;
            for (const prop of trees.placed) {
                const mesh = meshes[prop.kind][prop.model];
                if (mesh.count >= cooking.maxCopies) continue;
                matrix.makeRotationY((prop.turn * Math.PI) / 2);
                matrix.setPosition(columnOf(prop.cell) - HALF + 0.5, prop.y - models[prop.kind][prop.model].sink + (falls.get(prop)?.fall ?? 0), rowOf(prop.cell) - HALF + 0.5);
                mesh.setMatrixAt(mesh.count, matrix);
                mesh.setColorAt(mesh.count, prop.isBurnt ? burnt : fresh);
                mesh.count += 1;
            }
            for (const mesh of allMeshes) {
                mesh.visible = mesh.count > 0;
                sendCopies(mesh);
            }
            return true;
        },

        /** Frees the GPU memory. */
        dispose() {
            for (const mesh of allMeshes) {
                mesh.geometry.dispose();
                mesh.dispose();
            }
        },
    };
}
