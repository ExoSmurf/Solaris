import * as THREE from 'three';
import { cooking } from '../../config/kitchen.ts';
import { createBreaks } from '../breaks.ts';
import { blocks, isLava, toRgb } from './blocks.ts';
import type { Family } from './blocks.ts';
import { sendCopies } from './copies.ts';
import { HALF, columnOf, distanceBetween, hash, pick, rowOf } from './ground.ts';
import type { Ground } from './ground.ts';

/** Kinds in the order of the jar with trees. The first item of the jar picks what fits the ground. */
export const propKinds = ['oak', 'autumn', 'cherry', 'snowy', 'palm', 'swamp', 'strange', 'boulder', 'redBoulder', 'birch', 'spruce', 'acacia', 'giant', 'cactus', 'dead', 'log', 'bush', 'mushroom', 'crystal', 'ice'] as const;
export type PropKind = typeof propKinds[number];

/** One tree or rock as blocks. `blocks` has five numbers for each: the place, the color and the faces that can be seen. */
interface PropModel {
    size: [number, number, number];
    colors: string[];
    blocks: number[];
    middle: [number, number];
    /** How deep the roots go. */
    sink: number;
}

export type PropModels = Record<PropKind, PropModel[]>;

export interface Prop {
    kind: PropKind;
    model: number;
    cell: number;
    y: number;
    /** How high above its place it still is. */
    fall: number;
    speed: number;
    turn: number;
    isBurnt: boolean;
}

export type Props = Awaited<ReturnType<typeof createProps>>;

/** Faces of a block: the way out and the corners. */
const FACES = [
    { way: [1, 0, 0], corners: [1, 0, 1, 1, 0, 0, 1, 1, 0, 1, 1, 1] },
    { way: [-1, 0, 0], corners: [0, 0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0] },
    { way: [0, 1, 0], corners: [0, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0] },
    { way: [0, -1, 0], corners: [0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1] },
    { way: [0, 0, 1], corners: [0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1] },
    { way: [0, 0, -1], corners: [0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0] },
];

const FITS_BLOCK: Record<string, PropKind[]> = {
    savanna: ['acacia', 'acacia', 'bush', 'dead'],
    jungle: ['giant', 'oak', 'bush', 'oak'],
    'forest floor': ['autumn', 'spruce', 'log', 'birch'],
    mycelium: ['mushroom'],
    moss: ['oak', 'log', 'bush', 'spruce'],
    'soul sand': ['dead'],
    'red sand': ['redBoulder', 'cactus', 'dead'],
    'blue ice': ['ice'],
    ice: ['ice'],
    amethyst: ['crystal'],
};
const DROP_HEIGHT = 110;
const GRAVITY = 300;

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
 * Trees and rocks on the plate. Every model is one mesh, and a planted tree is only a place in its list of copies.
 * @param onBurn - called with the cell where a tree catches fire
 */
export async function createProps(models: PropModels, material: THREE.Material, ground: Ground, onBurn: (cell: number) => void) {
    const { height, water, stream, block, isPlate } = ground;
    const group = new THREE.Group();
    const meshes = {} as Record<PropKind, THREE.InstancedMesh[]>;
    const matrix = new THREE.Matrix4();
    const fresh = new THREE.Color('#fff');
    const burnt = new THREE.Color(0.13, 0.11, 0.11);
    const takeBreak = createBreaks();
    let placed: Prop[] = [];
    let isChanged = true;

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

    const modelOf = ({ kind, model }: Pick<Prop, 'kind' | 'model'>) => models[kind][model];
    const reach = ({ size }: PropModel) => Math.max(4, Math.max(size[0], size[2]) * 0.42);

    function whatFits(cell: number): PropKind {
        const { name, family } = blocks[block[cell]];
        if (name in FITS_BLOCK) return pick(FITS_BLOCK[name]);
        const byFamily: Partial<Record<Family, () => PropKind>> = {
            grass: () => (ground.isNearWater(cell, 12) && Math.random() < 0.4 ? 'swamp' : pick(['oak', 'oak', 'birch', 'bush', 'boulder'])),
            sand: () => (ground.isNearWater(cell, 14) || Math.random() < 0.3 ? 'palm' : pick(['cactus', 'cactus', 'redBoulder'])),
            snow: () => 'snowy',
            lava: () => pick(['dead', 'strange', 'strange']),
            ash: () => pick(['dead', 'strange', 'strange']),
            obsidian: () => pick(['dead', 'strange', 'strange']),
        };
        return byFamily[family]?.() ?? 'boulder';
    }

    return {
        group,

        /** All planted trees and rocks. */
        get placed() { return placed; },

        /** Replaces all trees, for example with the ones from before the last stroke. */
        replace(props: Prop[]) {
            placed = props;
            isChanged = true;
        },

        /** Plants a tree that falls from above. Without a kind it picks one that fits the ground. */
        plant(cell: number, wanted?: PropKind) {
            if (!isPlate[cell] || water[cell] || stream[cell] || placed.length >= cooking.maxProps || ground.steepness(cell) > 3) return;
            const kind = wanted ?? whatFits(cell);
            const model = Math.floor(Math.random() * models[kind].length);
            const size = reach(models[kind][model]);
            if (placed.some((other) => distanceBetween(other.cell, cell) < (reach(modelOf(other)) + size) * 0.8)) return;
            placed.push({ kind, model, cell, y: height[cell], fall: DROP_HEIGHT, speed: 0, turn: Math.floor(Math.random() * 4), isBurnt: isLava(block[cell]) && kind !== 'strange' });
            isChanged = true;
        },

        /** Puts the trees near the brush back on the ground after it moved. */
        followGround(cell: number, radius: number) {
            for (const prop of placed) {
                if (prop.fall || prop.y === height[prop.cell] || distanceBetween(prop.cell, cell) >= radius + 3) continue;
                prop.y = height[prop.cell];
                isChanged = true;
            }
        },

        /** Lets the trees fall, drown and burn. */
        update(dt: number) {
            for (const prop of placed) {
                if (prop.fall <= 0 && !prop.speed) continue;
                prop.speed += GRAVITY * dt;
                prop.fall -= prop.speed * dt;
                if (prop.fall <= 0) {
                    prop.fall = 0;
                    prop.speed = prop.speed > 60 ? -prop.speed * 0.16 : 0;
                }
                isChanged = true;
            }
            const alive = placed.filter(({ cell }) => water[cell] < 5);
            if (alive.length !== placed.length) isChanged = true;
            placed = alive;
            for (const prop of placed) {
                if (prop.isBurnt || prop.kind === 'strange' || !isLava(block[prop.cell])) continue;
                prop.isBurnt = true;
                isChanged = true;
                onBurn(prop.cell);
            }
        },

        /** Sends the changed places to the GPU. Returns whether anything changed. */
        draw() {
            if (!isChanged) return false;
            isChanged = false;
            for (const mesh of allMeshes) mesh.count = 0;
            for (const prop of placed) {
                const mesh = meshes[prop.kind][prop.model];
                if (mesh.count >= cooking.maxCopies) continue;
                matrix.makeRotationY((prop.turn * Math.PI) / 2);
                matrix.setPosition(columnOf(prop.cell) - HALF + 0.5, prop.y - modelOf(prop).sink + prop.fall, rowOf(prop.cell) - HALF + 0.5);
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

        /** The usual color of this tree and how high it stands over the ground, for a view from far away. */
        crownOf(prop: Prop) {
            const { colors, blocks: list, size, sink } = modelOf(prop);
            const counts = colors.map(() => 0);
            for (let i = 3; i < list.length; i += 5) counts[list[i]] += 1;
            return { color: prop.isBurnt ? '#211c1c' : colors[counts.indexOf(Math.max(...counts))], height: size[1] - sink };
        },

        /** Height of the highest block of this tree. */
        topOf: (prop: Prop) => prop.y + modelOf(prop).size[1],

        /** Frees the GPU memory. */
        dispose() {
            for (const mesh of allMeshes) {
                mesh.geometry.dispose();
                mesh.dispose();
            }
        },
    };
}
