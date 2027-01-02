import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { briefTemplate, discord } from '../../src/config/commission.ts';
import { bodyInfo } from '../../src/config/info.ts';
import { renderPlaces } from '../../src/config/renders.ts';
import { reviewGroups } from '../../src/config/reviews.ts';
import { highResUrl } from '../../src/lib/images.ts';
import { rendersOf } from '../../src/lib/renders.ts';
import { placeCards } from '../../tools/cards.ts';
import { withNoScript } from '../../tools/seo.ts';

const source = readFileSync('index.html', 'utf8');
const mobileSource = readFileSync('mobile.html', 'utf8');

function visibleText(html: string) {
    return html
        .replace(/<script[^>]*>[^]*?<\/script>/g, ' ')
        .replace(/<style[^>]*>[^]*?<\/style>/g, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/\s+/g, ' ')
        .trim();
}

const page = (path: string) => withNoScript(source, path);
const text = (path: string) => visibleText(page(path));
const noScriptText = (html: string) => visibleText(html.match(/<main class="no-script">[^]*?<\/main>/)![0]);

describe('page without JavaScript', () => {
    it('shows the content of its address', () => {
        const reviews = text('reviews');
        for (const group of reviewGroups) {
            expect(reviews).toContain(group.title);
            for (const { quote, author, year } of group.reviews) {
                expect(reviews).toContain(quote);
                expect(reviews).toContain(`${author}, ${year}`);
            }
        }

        const earth = text('earth');
        expect(earth).toContain(bodyInfo.earth.name);
        expect(earth).toContain(bodyInfo.earth.text!);
        for (const { description } of rendersOf('earth')) expect(earth).toContain(description);

        const render = text('earth/mountain-river-valley');
        expect(render).toContain(renderPlaces['mountain-river-valley'].description);
        expect(page('earth/mountain-river-valley')).toContain('href="/earth"');

        const commission = text('commission');
        expect(commission).toContain(briefTemplate.replace(/\s+/g, ' ').trim());
        expect(page('commission')).toContain(`href="${discord.server}"`);

        expect(new Set([reviews, earth, render, commission]).size).toBe(4);
    });

    it('says when a world has no renders yet', () => {
        const saturn = text('saturn');
        expect(saturn).toContain(bodyInfo.saturn.text!);
        expect(saturn).toMatch(/not explored/i);
    });

    it('has one h1 and links to the other places on every page', () => {
        for (const path of ['', 'reviews', 'earth', 'saturn', 'earth/mountain-river-valley', 'gallery', 'commission']) {
            const html = page(path);
            expect(html.match(/<h1[\s>]/g) ?? [], path).toHaveLength(1);
            for (const { path: other, title } of placeCards) {
                if (other === path) continue;
                expect(html, `${path} -> ${other}`).toContain(`href="/${other}"`);
                expect(text(path), `${path} -> ${other}`).toContain(title);
            }
        }
    });

    it('loads pictures below the first lazily', () => {
        const pictures = [...page('gallery').matchAll(/<img [^>]+>/g)].map(([tag]) => tag);
        expect(pictures).toHaveLength(Object.values(bodyInfo).flatMap(({ images = [] }) => images).length);
        expect(pictures[0]).not.toContain('loading="lazy"');
        for (const picture of pictures.slice(1)) expect(picture).toContain('loading="lazy"');
    });

    it('ends with the Minecraft notice on every page, once', () => {
        const notice = 'Not an official Minecraft product.';
        for (const path of ['', 'reviews', 'earth', 'saturn', 'earth/mountain-river-valley', 'gallery', 'commission', 'iss', 'blackhole']) {
            const content = noScriptText(page(path));
            expect(content.match(/Not an official Minecraft product\./g) ?? [], path).toHaveLength(1);
            expect(content.endsWith(notice), path).toBe(true);
        }
        const phone = noScriptText(withNoScript(mobileSource, '', true));
        expect(phone.match(/Not an official Minecraft product\./g) ?? []).toHaveLength(1);
        expect(phone.endsWith(notice)).toBe(true);
    });

    it('a render page links its picture and a Full size link to the high resolution file', () => {
        const render = rendersOf('earth').find(({ address }) => address === 'earth/mountain-river-valley')!;
        const high = highResUrl(render.src);
        const html = page('earth/mountain-river-valley');
        expect(html).toContain(`<a href="${high}"><img src="${render.src}" alt="${render.description}, ${render.planet}"></a>`);
        expect(html).toContain(`<a href="${high}">Full size</a>`);
        expect(text('earth/mountain-river-valley')).toContain('Full size');
    });
});
