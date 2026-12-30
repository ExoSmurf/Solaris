import { afterEach, describe, expect, it, vi } from 'vitest';
import { preloadImages } from '../../src/lib/images.ts';

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('preloadImages', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('loads all normal images first, then the high resolution ones one by one, each only once', async () => {
        const images = [];
        vi.stubGlobal('Image', class {
            constructor() {
                images.push(this);
            }
        });
        const urls = () => images.map(({ src }) => src);

        preloadImages(['/a.webp', '/b.webp']);
        expect(urls()).toEqual(['/a.webp', '/b.webp']);
        images[0].onload();
        await settle();
        expect(images).toHaveLength(2);
        images[1].onerror();
        await settle();
        expect(urls().slice(2)).toEqual(['/a-hd.webp']);
        images[2].onload();
        await settle();
        expect(urls().slice(3)).toEqual(['/b-hd.webp']);
        preloadImages(['/a.webp']);
        await settle();
        expect(images).toHaveLength(4);
    });

    it('of a long list loads the high resolution only around the shown image', async () => {
        const urls = [];
        vi.stubGlobal('Image', class {
            set src(url) {
                urls.push(url);
                this.onload();
            }
        });
        await preloadImages(['/c.webp', '/d.webp', '/e.webp', '/f.webp', '/g.webp'], 4);
        expect(urls.slice(5)).toEqual(['/g-hd.webp', '/c-hd.webp', '/f-hd.webp']);
        await preloadImages([]);
        expect(urls).toHaveLength(8);
    });
});
