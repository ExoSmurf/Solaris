import { createBreaks } from '../breaks.ts';
import { makeWorker } from '../worker.ts';
import { recipeFor } from './cook.ts';
import type { Dish } from './history.ts';
import { copyPlate, putPlate } from './plateCopy.ts';
import type { PlateCopy } from './plateCopy.ts';
import type { PlateWorld } from './plateWorld.ts';
import { readWorld } from './worldCode.ts';
import { openWorld, packLink } from './worldLink.ts';
import type { LinkFiles, OpenedWorld, PackedWorld } from './worldLink.ts';

type PackedDish = Pick<Dish, 'shape' | 'log'>;

/** What the page sends to the worker. */
export type LinkTask =
    | { type: 'files'; files: LinkFiles }
    | { type: 'pack'; id: number; dish: PackedDish; plate: PlateCopy }
    | { type: 'open'; id: number; code: string };

/** A world made in the worker. Its recipe is a number, because the real one has functions, which cannot be sent. */
type MadeWorld = Omit<OpenedWorld, 'recipe'> & { recipe: number; plate: PlateCopy };

interface Answer {
    id: number;
    result?: PackedWorld | MadeWorld;
    error?: string;
}

interface Waiting {
    resolve: (result: unknown) => void;
    reject: (error: Error) => void;
    /** Does the task on the page, when the worker cannot. */
    doHere: () => Promise<unknown>;
}

/**
 * Packs worlds into links and opens them in a worker, so the page never waits. When the browser blocks workers, it does it here, in parts.
 */
export function createLinkDesk(files: LinkFiles) {
    const waiting = new Map<number, Waiting>();
    let worker: Worker | null = makeWorker(new URL('./linkWorker.ts', import.meta.url));
    let id = 0;
    if (worker) {
        worker.postMessage({ type: 'files', files } satisfies LinkTask);

        worker.onmessage = ({ data }: MessageEvent<Answer>) => {
            const task = waiting.get(data.id);
            waiting.delete(data.id);
            if (data.error === undefined) task?.resolve(data.result);
            else task?.reject(new Error(data.error));
        };
        worker.onerror = () => {
            worker?.terminate();
            worker = null;
            for (const { resolve, reject, doHere } of waiting.values()) doHere().then(resolve, reject);
            waiting.clear();
        };
    }

    function ask<Result>(task: (id: number) => LinkTask, doHere: () => Promise<Result>) {
        if (!worker) return doHere();
        return new Promise<Result>((resolve, reject) => {
            id += 1;
            waiting.set(id, { resolve: resolve as Waiting['resolve'], reject, doHere });
            worker!.postMessage(task(id));
        });
    }

    return {
        /** Packs the world on the plate. The plate has to stay as it is until the end when there is no worker. */
        pack(dish: PackedDish, plate: PlateWorld) {
            return ask<PackedWorld>((own) => ({ type: 'pack', id: own, dish, plate: copyPlate(plate) }), () => packLink(plate, dish, files, createBreaks()));
        },

        /** Makes the world from a code and puts it on the plate, right after `onRead`. Rejects, and leaves the plate alone, when the code is not a world from this version of the kitchen. */
        async open(code: string, plate: PlateWorld, onRead: () => void): Promise<OpenedWorld> {
            const made = await ask<MadeWorld | OpenedWorld>((own) => ({ type: 'open', id: own, code }), async () => {
                const world = readWorld(code);
                onRead();
                return openWorld(plate, world, createBreaks());
            });
            if (!('plate' in made)) return made;
            onRead();
            putPlate(plate, made.plate);
            const { shape, log, accuracy, recipe } = made;
            return { shape, log, accuracy, recipe: recipeFor(recipe, shape) };
        },

        /** Stops the worker. */
        dispose() {
            worker?.terminate();
        },
    };
}
