import type { Object3D } from 'three';
import { kitchenFiles, shapes } from '../../config/kitchen.ts';
import { loadModel } from '../world/solarSystem.ts';
import { CELLS, SIZE } from './ground.ts';
import type { PropModels } from './props.ts';

export interface KitchenFiles {
    /** Heights of every shape, from 0 to 255. */
    heights: Uint8Array[];
    props: PropModels;
    guide: Object3D;
}

async function fetchFile(url: string) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return response;
}

/**
 * Restores the heights: the file keeps only how much every cell differs from what its neighbors suggest, because that packs well.
 */
export function readHeights(bytes: Uint8Array) {
    const heights = new Uint8Array(bytes);
    for (let i = 0; i < heights.length; i += 1) {
        const cell = i % CELLS;
        const isFirstColumn = cell % SIZE === 0;
        const isFirstRow = cell < SIZE;
        const left = isFirstColumn ? 0 : heights[i - 1];
        const above = isFirstRow ? 0 : heights[i - SIZE];
        const corner = isFirstColumn || isFirstRow ? 0 : heights[i - SIZE - 1];
        heights[i] += left + above - corner;
    }
    return shapes.map((_, i) => heights.subarray(i * CELLS, (i + 1) * CELLS));
}

async function loadHeights() {
    const { body } = await fetchFile(kitchenFiles.shapes);
    const bytes = await new Response(body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    return readHeights(new Uint8Array(bytes));
}

/**
 * Downloads everything that the kitchen needs.
 */
export async function loadKitchenFiles(): Promise<KitchenFiles> {
    const [heights, props, guide] = await Promise.all([
        loadHeights(),
        fetchFile(kitchenFiles.props).then((response) => response.json() as Promise<PropModels>),
        loadModel(kitchenFiles.guide),
    ]);
    return { heights, props, guide };
}
