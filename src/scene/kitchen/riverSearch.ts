import type { Ground } from './ground.ts';
import { findRivers } from './rivers.ts';
import type { RiverSearch, RiverSteps } from './rivers.ts';

interface Answer {
    id: number;
    height: Int16Array;
    bank: Uint8Array;
    steps: RiverSteps;
}

/**
 * Looks for rivers in a worker, so the page never waits for them. When the browser blocks workers, it looks for them here.
 * @param ground - gets the beds of the rivers when they are found, but not where the visitor has already changed the ground
 */
export function createRiverSearch(ground: Ground) {
    const { height, bank, isPlate, mark } = ground;
    let worker: Worker | null = new Worker(new URL('./riversWorker.ts', import.meta.url), { type: 'module' });
    let id = 0;
    let answer: RiverSteps = [];
    let sent: { search: RiverSearch; height: Int16Array } | null = null;

    function receive(found: Omit<Answer, 'id'>, before: Int16Array) {
        for (let cell = 0; cell < height.length; cell += 1) {
            if (found.height[cell] === before[cell] || height[cell] !== before[cell]) continue;
            height[cell] = found.height[cell];
            mark(cell);
        }
        bank.set(found.bank);
        answer = found.steps;
        sent = null;
    }

    function searchHere(search: RiverSearch, before: Int16Array) {
        const copy = before.slice();
        receive({ height: copy, ...findRivers({ ...search, height: copy }, isPlate) }, before);
    }

    worker.onmessage = ({ data }: MessageEvent<Answer>) => {
        if (data.id === id && sent) receive(data, sent.height);
    };
    worker.onerror = () => {
        worker?.terminate();
        worker = null;
        if (sent) searchHere(sent.search, sent.height);
    };

    return {
        /** Whether the answer has not come yet. */
        get isWaiting() { return sent !== null; },

        /** Starts the search. The result returns the rivers once they are found. */
        start(search: RiverSearch) {
            const before = height.slice();
            id += 1;
            answer = [];
            sent = { search, height: before };
            if (worker) worker.postMessage({ id, search: { ...search, height: before } });
            else searchHere(search, before);
            return () => answer;
        },

        /** Forgets the search that is still going on. */
        cancel() {
            id += 1;
            answer = [];
            sent = null;
        },

        /** Stops the worker. */
        dispose() {
            worker?.terminate();
        },
    };
}
