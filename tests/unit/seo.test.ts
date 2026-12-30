import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { discord } from '../../src/config/commission.ts';
import { addressTags, renderList, sitemap, structuredData } from '../../tools/seo.ts';

const url = 'https://example.com/';
const filesIn = (text: string) => [...text.matchAll(/https:\/\/example\.com\/([^"<]+\.(?:webp|jpg|html))/g)].map(([, file]) => file);

describe('SEO tags', () => {
    it('both pages point to one original address, and only the main one names the phone page', () => {
        const main = JSON.stringify(addressTags(url, false));
        const phone = JSON.stringify(addressTags(url, true));
        for (const tags of [main, phone]) expect(tags).toContain('"rel":"canonical","href":"https://example.com/"');
        expect(main).toContain('mobile.html');
        expect(phone).not.toContain('mobile.html');
    });

    it('lists every render, and all named files exist', () => {
        const gallery = JSON.stringify(structuredData(url));
        expect(filesIn(gallery)).toHaveLength(32);
        expect(filesIn(sitemap(url))).toHaveLength(16);
        expect(renderList().match(/<img /g)).toHaveLength(16);
        for (const file of filesIn(gallery)) expect(existsSync(`public/${file}`), file).toBe(true);
        expect(existsSync('public/share.jpg')).toBe(true);
    });

    it('the page without JavaScript links to the same Discord server', () => {
        expect(readFileSync('index.html', 'utf8')).toContain(`href="${discord.server}"`);
    });
});
