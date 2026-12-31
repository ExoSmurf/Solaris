import { buildCity } from './buildCity.ts';
import type { BakedBlocks } from './bake.ts';

const blocks = buildCity();
const buffersOf = ({ attributes, index }: BakedBlocks) => [index.buffer, ...Object.values(attributes).map(({ array }) => array.buffer)];

self.postMessage(blocks, {
    transfer: [...buffersOf(blocks.city), ...buffersOf(blocks.pad), ...buffersOf(blocks.carrier), ...buffersOf(blocks.world), blocks.sketch.buffer, blocks.ground.buffer] as ArrayBuffer[],
});
