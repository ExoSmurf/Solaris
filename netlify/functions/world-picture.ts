import { gunzipSync } from 'node:zlib';
import { kitchenFiles, link } from '../../src/config/kitchen.ts';
import { readHeights } from '../../src/scene/kitchen/heights.ts';
import { createPlateWorld } from '../../src/scene/kitchen/plateWorld.ts';
import type { PropModels } from '../../src/scene/kitchen/trees.ts';
import { openLink } from '../../src/scene/kitchen/worldLink.ts';
import { drawWorld } from '../lib/drawWorld.ts';
import { toPng } from '../lib/png.ts';

interface Files {
    heights: Uint8Array[];
    models: PropModels;
}

/** WhatsApp may not show a bigger picture. */
const MOST_BYTES = 300_000;
const COLOR_STEPS = [6, 10, 16, 24];
const KEEP = 'public, max-age=604800';
let files: Promise<Files> | null = null;

async function download(url: URL) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
}

async function loadFiles(site: string): Promise<Files> {
    const [shapes, models] = await Promise.all([kitchenFiles.shapes, kitchenFiles.props].map((file) => download(new URL(file, site))));
    return { heights: readHeights(gunzipSync(shapes)), models: JSON.parse(models.toString()) };
}

/**
 * Picture of the world from a link, for the card that Discord and other sites show. The world is made again from its code.
 */
export default async function worldPicture(request: Request) {
    const { origin, pathname } = new URL(request.url);
    const code = pathname.split('/')[2];
    if (code.length > link.longestOpened) return new Response('The code is too long', { status: 400 });
    files ??= loadFiles(origin).catch((error) => {
        files = null;
        throw error;
    });
    const { heights, models } = await files;
    const plate = createPlateWorld({ heights, models });
    let accuracy: Awaited<ReturnType<typeof openLink>>['accuracy'];
    try {
        ({ accuracy } = await openLink(plate, code));
    } catch {
        return new Response('This is not a world', { status: 404 });
    }
    const draw = drawWorld({ ground: plate.ground, trees: plate.trees.placed, models }, accuracy !== 'exact');
    let picture = toPng(draw(COLOR_STEPS[0]));
    for (const step of COLOR_STEPS.slice(1)) {
        if (picture.length <= MOST_BYTES) break;
        picture = toPng(draw(step));
    }
    return new Response(new Uint8Array(picture), { headers: { 'Content-Type': 'image/png', 'Cache-Control': KEEP, 'Netlify-CDN-Cache-Control': `${KEEP}, durable` } });
}

export const config = { path: '/world/:code/picture.png' };
