import { createGround } from './ground.ts';
import { findRivers } from './rivers.ts';
import type { RiverSearch } from './rivers.ts';

const { isPlate } = createGround();

self.onmessage = ({ data: { id, search } }: MessageEvent<{ id: number; search: RiverSearch }>) => {
    const { bank, steps } = findRivers(search, isPlate);
    self.postMessage({ id, height: search.height, bank, steps }, { transfer: [search.height.buffer, bank.buffer] as ArrayBuffer[] });
};
