import type { Object3D } from 'three';
import { kitchenFiles } from '../../config/kitchen.ts';
import { loadModel } from '../world/solarSystem.ts';
import { readHeights } from './heights.ts';
import type { PropModels } from './trees.ts';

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
