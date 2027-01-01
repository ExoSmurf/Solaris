import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import world from '../../netlify/edge-functions/world.ts';
import worldPicture from '../../netlify/functions/world-picture.ts';
import { describeCode } from '../../src/scene/kitchen/worldCard.ts';
import { recipes } from '../../src/scene/kitchen/recipes.ts';
import { writeWorld } from '../../src/scene/kitchen/worldCode.ts';
import { worldPage } from '../../tools/worldPage.ts';

vi.setConfig({ testTimeout: 30_000 });

const site = 'https://solaris.test/';
const log = { shape: 9, recipe: recipes.findIndex(({ name }) => name === 'Winter won'), seed: 5, strokes: [] };
const exact = writeWorld({ type: 'strokes', log, waterKind: 0, isExact: true, check: 0 })!;
const empty = { square: 4, heights: Array(144).fill(1), blocks: Array(144).fill(-1), sea: 4, kept: [], trees: [], springs: { rivers: [], lakes: [] } };
const simple = writeWorld({ type: 'squares', log, waterKind: 0, base: 'recipe', world: empty })!;
const curvedCode = (isExact: boolean) => writeWorld({
    type: 'curves', log: { ...log, strokes: [{ brush: 1, size: 1, points: [[90, 90]] }] }, waterKind: 0, check: 0, isExact, curves: { grid: 0, list: [{ piece: 0, knots: [[90, 90]] }] },
})!;

const pageOf = async (code: string) => {
    const html = worldPage(readFileSync('index.html', 'utf8'), site);
    const answer = await world(new Request(`${site}world/${code}`), { next: async () => new Response(html, { headers: { 'content-type': 'text/html' } }) });
    return answer.text();
};

describe('page of a cooked world', () => {
    it('has the name and the picture of the world, for Discord too, and stays out of search', async () => {
        const html = await pageOf(exact);
        expect(html).toContain(`<meta property="og:title" content="${describeCode(exact)!.title}">`);
        expect(html).toContain(`<meta property="og:image" content="${site}world/${exact}/picture.png">`);
        expect(html).toContain('noindex');
        expect(html).not.toMatch(/WORLD_|Warning/);
        const card = html.match(/<script id="discord:component-embed"[^>]*>([^]*?)<\/script>/)![1];
        expect(card.length).toBeLessThan(3000);
        expect(JSON.stringify(JSON.parse(card))).toContain(`${site}world/${exact}`);
    });

    it('warns about a simplified world and asks for a screenshot', async () => {
        for (const code of [simple, curvedCode(false)]) {
            expect(await pageOf(code)).toMatch(/og:description" content="Warning: this picture is simplified[^"]*screenshot/);
        }
        expect(await pageOf(curvedCode(true))).not.toContain('Warning');
    });

    it('a long code has no Discord buttons, and a broken one still gets a page', async () => {
        expect(await pageOf(exact + 'A'.repeat(500))).not.toContain('discord:component-embed');
        expect(await pageOf('zzzz')).toContain('This link is broken');
    });
});

describe('picture of a cooked world', () => {
    beforeEach(() => vi.stubGlobal('fetch', async (url: URL) => new Response(new Uint8Array(readFileSync(`public${url.pathname}`)))));
    afterEach(() => vi.unstubAllGlobals());

    it('is a PNG that every site can show, and a broken code has none', async () => {
        for (const code of [exact, simple]) {
            const answer = await worldPicture(new Request(`${site}world/${code}/picture.png`));
            const bytes = Buffer.from(await answer.arrayBuffer());
            expect(answer.headers.get('content-type')).toBe('image/png');
            expect(bytes.subarray(1, 4).toString()).toBe('PNG');
            expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1200, 630]);
            expect(bytes.length).toBeLessThanOrEqual(300_000);
        }
        expect((await worldPicture(new Request(`${site}world/zzzz/picture.png`))).status).toBe(404);
        expect((await worldPicture(new Request(`${site}world/${'A'.repeat(1501)}/picture.png`))).status).toBe(400);
    });
});
