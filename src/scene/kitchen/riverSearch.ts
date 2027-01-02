import type { Ground } from './ground.ts';
import { makeWorker } from '../worker.ts';
import { findRivers } from './rivers.ts';
import type { RiverSearch, RiverSteps } from './rivers.ts';

/** The found rivers, with the ground that already has their beds. */
export interface FoundRivers {
    height: Int16Array;
    bank: Uint8Array;
    steps: RiverSteps;
}

export interface RiverAnswer {
    readonly isReady: boolean;
    /** The rivers. When they are not ready yet, it finds them here and now. */
    take: () => FoundRivers;
}

export type FindRivers = (search: RiverSearch) => RiverAnswer;

function findHere(search: RiverSearch, isPlate: Uint8Array): FoundRivers {
    const height = search.height.slice();
    return { height, ...findRivers({ ...search, height }, isPlate) };
}

/** Looks for rivers at once. */
export const searchNow = ({ isPlate }: Pick<Ground, 'isPlate'>): FindRivers => (search) => ({ isReady: true, take: () => findHere(search, isPlate) });

/**
 * Looks for rivers in a worker, so the page never waits for them. When the browser blocks workers, it looks for them here.
 */
export function createRiverSearch({ isPlate }: Pick<Ground, 'isPlate'>) {
    let worker: Worker | null = makeWorker(new URL('./riversWorker.ts', import.meta.url));
    let id = 0;
    let found: FoundRivers | null = null;

    if (worker) {
        worker.onmessage = ({ data }: MessageEvent<FoundRivers & { id: number }>) => {
            if (data.id === id) found = data;
        };
        worker.onerror = () => {
            worker?.terminate();
            worker = null;
        };
    }

    return {
        /** Starts the search and forgets the last one. */
        find: ((search) => {
            const own = id += 1;
            const before = { ...search, height: search.height.slice() };
            found = null;
            worker?.postMessage({ id, search: before });
            return {
                get isReady() { return !worker || (own === id && found !== null); },
                take: () => (own === id && found) || findHere(before, isPlate),
            };
        }) satisfies FindRivers,

        /** Stops the worker. */
        dispose() {
            worker?.terminate();
        },
    };
}
