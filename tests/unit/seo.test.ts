import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { discord } from '../../src/config/commission.ts';
import { bodyInfo } from '../../src/config/info.ts';
import { isMoon, systems } from '../../src/config/systems.ts';
import { dialogAddresses, readAddress } from '../../src/ui/navigation/address.ts';
import { cardTags, discordCard, homeCard, placeCards, renderCards } from '../../tools/cards.ts';
import { renderList, seo, sitemap, structuredData, withCard } from '../../tools/seo.ts';

const url = 'https://example.com/';
const filesIn = (text: string) => [...text.matchAll(/https:\/\/example\.com\/([^"<]+\.(?:webp|jpg|gif|png|html))/g)].map(([, file]) => file);

describe('SEO tags', () => {
    it('lists every render, and all named files exist', () => {
        const gallery = JSON.stringify(structuredData(url));
        expect(filesIn(gallery)).toHaveLength(32);
        expect(filesIn(sitemap(url))).toHaveLength(16);
        expect(renderList().match(/<img /g)).toHaveLength(16);
        for (const file of filesIn(gallery)) expect(existsSync(`public/${file}`), file).toBe(true);
    });

    it('the page without JavaScript links to the same Discord server', () => {
        expect(readFileSync('index.html', 'utf8')).toContain(`href="${discord.server}"`);
    });
});

describe('cards of links', () => {
    const cards = [homeCard, ...placeCards, ...renderCards];

    it('every place with an address has one card', () => {
        const bodies = Object.values(systems).flatMap((system) => system.bodies).filter((body) => !isMoon(body) && body.id !== 'sun');
        const places = [...bodies.flatMap(({ id, visitor }) => (visitor ? [id, visitor.model] : [id])), 'reviews', ...Object.values(dialogAddresses)];
        expect(placeCards.map(({ path }) => path).sort()).toEqual(places.sort());
    });

    it('every render has one card, and its address leads to it', () => {
        const images = Object.entries(bodyInfo).flatMap(([place, { images: names = [] }]) => names.map((name, render) => ({ path: `${place}/${name}`, place, render })));
        expect(renderCards.map(({ path }) => path).sort()).toEqual(images.map(({ path }) => path).sort());
        for (const { path, place, render } of images) expect(readAddress(path)).toEqual({ place, render });
    });

    it('a render has its own title, canonical address and place in the sitemap', () => {
        const card = renderCards.find(({ path }) => path === 'earth/tropical-archipelago')!;
        const tags = cardTags(card, url);
        expect(tags).toContain('<title>Tropical archipelago, Earth - Minecraft terrain by Exo | Solaris</title>');
        expect(tags).toContain('<link rel="canonical" href="https://example.com/earth/tropical-archipelago">');
        expect(JSON.stringify(discordCard(card, url))).toContain('## Tropical archipelago, Earth');
        for (const { path } of renderCards) expect(sitemap(url)).toContain(`<loc>https://example.com/${path}</loc>`);
    });

    it.each(cards.map((card) => [card.path || 'main page', card] as const))('%s: all pictures exist and fit the limits', (_, card) => {
        const pictures = filesIn(cardTags(card, url));
        expect(pictures.length).toBeGreaterThanOrEqual(3);
        for (const file of pictures) {
            expect(existsSync(`public/${file}`), file).toBe(true);
            if (file.endsWith('.jpg')) expect(statSync(`public/${file}`).size, file).toBeLessThan(300_000);
        }
        expect(new TextEncoder().encode(JSON.stringify(discordCard(card, url))).length).toBeLessThan(3000);
    });

    it('the card of commissions leads also to the kitchen', () => {
        const buttons = discordCard(placeCards.find(({ path }) => path === 'commission')!, url).component.components.at(-1);
        expect(JSON.stringify(buttons)).toContain('https://example.com/commission?kitchen');
    });

    it.each(['index.html', 'mobile.html'])('%s: the card of a place replaces the one of the main page', (file) => {
        const html = withCard(readFileSync(file, 'utf8'), placeCards[0], url);
        expect(html.match(/<title>/g)).toHaveLength(1);
        expect(html.match(/og:title/g)).toHaveLength(1);
        expect(html).toContain('<title>Earth - Minecraft terrain by Exo | Solaris</title>');
        expect(html).toContain('property="og:url" content="https://example.com/earth"');
    });
});

describe('early loading', () => {
    const bundle = {
        'index.html': { type: 'asset', fileName: 'index.html', source: '<html></html>' },
        'assets/app.js': {
            type: 'chunk',
            fileName: 'assets/app.js',
            isEntry: true,
            imports: [],
            moduleIds: ['/repo/src/app.tsx'],
            viteMetadata: { importedCss: ['assets/app.css'] },
        },
    };
    const tagsFor = (path: string) => {
        const transform = seo().transformIndexHtml as unknown as (
            html: string,
            context: { path: string; bundle: Record<string, unknown> },
        ) => { tags?: { attrs?: Record<string, string> }[] } | string;
        const result = transform('<html></html>', { path, bundle });
        return typeof result === 'string' ? [] : result.tags ?? [];
    };

    it('loads the app early on its pages, but not on the teapot or 404 page', () => {
        expect(tagsFor('/index.html').some(({ attrs }) => attrs?.rel === 'modulepreload')).toBe(true);
        expect(tagsFor('/teapot.html')).toEqual([]);
        expect(tagsFor('/404.html')).toEqual([]);
    });
});

describe('redirects', () => {
    const rules = readFileSync('public/_redirects', 'utf8').split('\n').filter(Boolean).map((line) => line.split(' '));
    const places = [homeCard, ...placeCards].map(({ path }) => `/${path}`);
    const targets = [...places, '/commission?kitchen', '/teapot', '/discord', discord.server];

    it('show the page of a cooked world under every code', () => {
        expect(rules).toContainEqual(['/world/:code', '/world.html', '200']);
    });

    it('lead from mistyped addresses to places that exist', () => {
        const sources = rules.map(([from]) => from);
        expect(new Set(sources).size).toBe(sources.length);
        for (const [from, to, status] of rules.filter(([from]) => from !== '/world/:code')) {
            expect(targets, from).toContain(to);
            expect(places, from).not.toContain(from);
            expect(['301', '302'], from).toContain(status);
        }
    });

    it('lead from an unknown render to its planet', () => {
        for (const [id, { images = [] }] of Object.entries(bodyInfo)) {
            const rule = rules.find(([from]) => from === `/${id}/:render`);
            expect(rule, id).toEqual(images.length > 0 ? [`/${id}/:render`, `/${id}`, '302'] : undefined);
        }
    });
});
