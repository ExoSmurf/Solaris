import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bodyInfo } from '../../src/config/info.ts';
import teapot from '../../netlify/edge-functions/teapot.ts';
import { agentPages } from '../../tools/agentPages.ts';

const url = 'https://example.com/';

describe('security headers', () => {
    const headers = readFileSync('public/_headers', 'utf8');

    it.each(['index.html', 'mobile.html', '404.html', 'teapot.html'])('%s: every script written in the page is allowed by its mark', (file) => {
        const scripts = [...readFileSync(file, 'utf8').matchAll(/<script>([^]*?)<\/script>/g)];
        for (const [, code] of scripts) expect(headers).toContain(`'sha256-${createHash('sha256').update(code).digest('base64')}'`);
    });
});

describe('pages for AI agents', () => {
    const pages = agentPages(url);

    it('the index leads to files that exist', () => {
        const links = [...pages['llms.txt'].matchAll(/\(https:\/\/example\.com\/([^)]+)\)/g)].map(([, name]) => name);
        expect(links.length).toBeGreaterThan(4);
        for (const name of links) expect(pages, name).toHaveProperty([name]);
    });

    it('list every render of a planet', () => {
        for (const { images = [], name } of Object.values(bodyInfo)) {
            for (const image of images) expect(pages[`${name.toLowerCase()}.md`]).toContain(`/${image}-hd.webp`);
        }
        const files = [...Object.values(pages).join().matchAll(/example\.com\/(renders\/[^)]+)/g)];
        for (const [, file] of files) expect(existsSync(`public/${file}`), file).toBe(true);
    });
});

describe('teapot', () => {
    it('sends its page with 418', async () => {
        const answer = await teapot(new Request(url), { next: async () => new Response('tea', { headers: { 'content-type': 'text/html' } }) });
        expect(answer.status).toBe(418);
        expect(await answer.text()).toBe('tea');
        expect(answer.headers.get('content-type')).toBe('text/html');
    });
});
