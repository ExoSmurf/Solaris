import type { LinkTask } from './linkDesk.ts';
import { copyPlate, putPlate } from './plateCopy.ts';
import { createPlateWorld } from './plateWorld.ts';
import { readWorld } from './worldCode.ts';
import { openWorld, packLink } from './worldLink.ts';
import type { LinkFiles } from './worldLink.ts';

let files: LinkFiles;

async function work(task: Exclude<LinkTask, { type: 'files' }>) {
    const plate = createPlateWorld(files);
    if (task.type === 'pack') {
        putPlate(plate, task.plate);
        return packLink(plate, task.dish, files);
    }
    const code = readWorld(task.code);
    const { shape, log, accuracy } = await openWorld(plate, code);
    return { shape, log, accuracy, recipe: code.log.recipe, plate: copyPlate(plate) };
}

self.onmessage = async ({ data }: MessageEvent<LinkTask>) => {
    if (data.type === 'files') {
        ({ files } = data);
        return;
    }
    const { id } = data;
    try {
        self.postMessage({ id, result: await work(data) });
    } catch (error) {
        self.postMessage({ id, error: String(error) });
    }
};
