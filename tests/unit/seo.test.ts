import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { discord } from '../../src/config/commission.ts';
import { isMoon, systems } from '../../src/config/systems.ts';
import { dialogAddresses } from '../../src/ui/navigation/address.ts';
import { cardTags, discordCard, homeCard, placeCards } from '../../tools/cards.ts';
import { renderList, sitemap, structuredData, withCard } from '../../tools/seo.ts';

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
    const cards = [homeCard, ...placeCards];

    it('every place with an address has one card', () => {
        const bodies = Object.values(systems).flatMap((system) => system.bodies).filter((body) => !isMoon(body) && body.id !== 'sun');
        const places = [...bodies.map(({ id }) => id), 'reviews', ...Object.values(dialogAddresses)];
        expect(placeCards.map(({ path }) => path).sort()).toEqual(places.sort());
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

describe('redirects', () => {
    const rules = readFileSync('public/_redirects', 'utf8').split('\n').filter(Boolean).map((line) => line.split(' '));
    const places = [homeCard, ...placeCards].map(({ path }) => `/${path}`);
    const targets = [...places, '/commission?kitchen'];

    it('lead from mistyped addresses to places that exist', () => {
        const sources = rules.map(([from]) => from);
        expect(new Set(sources).size).toBe(sources.length);
        for (const [from, to, status] of rules) {
            expect(targets, from).toContain(to);
            expect(places, from).not.toContain(from);
            expect(status, from).toBe('301');
        }
    });
});
