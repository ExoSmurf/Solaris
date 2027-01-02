import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { recipes } from '../../src/scene/kitchen/recipes.ts';
import { writeWorld } from '../../src/scene/kitchen/worldCode.ts';

const drawWorld = vi.hoisted(() => vi.fn());
const toPng = vi.hoisted(() => vi.fn(() => Buffer.from([1])));
vi.mock('../../netlify/lib/drawWorld.ts', () => ({ drawWorld }));
vi.mock('../../netlify/lib/png.ts', () => ({ toPng }));

import worldPicture from '../../netlify/functions/world-picture.ts';

const site = 'https://solaris.test/';
const log = { shape: 9, recipe: recipes.findIndex(({ name }) => name === 'Winter won'), seed: 5, strokes: [] };
const curvedCode = (isExact: boolean) => writeWorld({
    type: 'curves',
    log: { ...log, strokes: [{ brush: 1, size: 1, points: [[90, 90]] }] },
    waterKind: 0,
    check: 0,
    isExact,
    curves: { grid: 0, list: [{ piece: 0, knots: [[90, 90]] }] },
})!;

beforeEach(() => {
    vi.stubGlobal('fetch', async (url: URL) => new Response(new Uint8Array(readFileSync(`public${url.pathname}`))));
    drawWorld.mockReset();
    drawWorld.mockImplementation(() => () => ({ width: 1200, height: 630, colors: new Uint8Array(1200 * 630 * 3) }));
    toPng.mockClear();
});

afterEach(() => vi.unstubAllGlobals());

describe('picture of a cooked world', () => {
    it('draws the warning sign for a world opened differently than by its author', async () => {
        const answer = await worldPicture(new Request(`${site}world/${curvedCode(false)}/picture.png`));
        expect(answer.status).toBe(200);
        expect(drawWorld).toHaveBeenCalledWith(expect.anything(), true);
    });

    it('does not turn a drawing error into a 404 of a bad link', async () => {
        drawWorld.mockImplementationOnce(() => {
            throw new Error('draw failed');
        });
        await expect(worldPicture(new Request(`${site}world/${curvedCode(true)}/picture.png`))).rejects.toThrow('draw failed');
    });
});
