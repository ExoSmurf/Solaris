import { describe, expect, it } from 'vitest';
import { viewer } from '../../src/config/settings.ts';
import { clampView, visiblePart, WHOLE_IMAGE, zoomView } from '../../src/lib/zoomPan.ts';

const box = { width: 1000, height: 500, left: -500, right: 500, top: -250, bottom: 250 };
/** A phone: the image is as wide as the screen, and its middle lies above the middle of the screen. */
const phone = { width: 400, height: 200, left: -200, right: 200, top: -350, bottom: 450 };

describe('clampView', () => {
    it('keeps the whole image in the middle and stops a zoomed one at its edge', () => {
        expect(clampView({ zoom: 1, x: 300, y: -40 }, box)).toEqual(WHOLE_IMAGE);
        expect(clampView({ zoom: 2, x: 900, y: -900 }, box)).toEqual({ zoom: 2, x: 500, y: -250 });
    });

    it('lets the image grow out of its place until it covers the whole stage', () => {
        expect(clampView({ zoom: 1, x: 90, y: 90 }, phone)).toEqual(WHOLE_IMAGE);
        expect(clampView({ zoom: 2, x: 0, y: 90 }, phone)).toEqual({ zoom: 2, x: 0, y: 0 });
        expect(clampView({ zoom: 4, x: 0, y: 0 }, phone)).toEqual({ zoom: 4, x: 0, y: 50 });
        expect(clampView({ zoom: 5, x: 0, y: 900 }, phone)).toEqual({ zoom: 5, x: 0, y: 150 });
    });
});

describe('zoomView', () => {
    it('keeps the point under the cursor in place', () => {
        const cursor = { x: 120, y: -60 };
        const before = zoomView(WHOLE_IMAGE, 2, { x: 0, y: 0 }, box);
        const after = zoomView(before, 1.5, cursor, box);
        expect((cursor.x - after.x) / after.zoom).toBeCloseTo((cursor.x - before.x) / before.zoom);
        expect((cursor.y - after.y) / after.zoom).toBeCloseTo((cursor.y - before.y) / before.zoom);
    });

    it('stays between the whole image and the largest zoom', () => {
        expect(zoomView(WHOLE_IMAGE, 100, { x: 0, y: 0 }, box).zoom).toBe(viewer.maxZoom);
        expect(zoomView(WHOLE_IMAGE, 100, { x: 0, y: 0 }, { ...phone, height: 100 }).zoom).toBe(8);
        expect(zoomView({ zoom: 1.1, x: 20, y: 10 }, 0.92, { x: 0, y: 0 }, box)).toMatchObject({ zoom: 1 });
    });
});

describe('visiblePart', () => {
    it('shows the whole image, then a smaller part on the side that was moved into view', () => {
        expect(visiblePart(WHOLE_IMAGE, box)).toEqual({ left: 0, top: 0, width: 100, height: 100 });
        const corner = visiblePart({ zoom: 2, x: 500, y: 250 }, box);
        expect(corner).toEqual({ left: 0, top: 0, width: 50, height: 50 });
    });

    it('counts each side on its own when the stage is taller than the image', () => {
        expect(visiblePart({ zoom: 2, x: 0, y: 0 }, phone)).toEqual({ left: 25, top: 0, width: 50, height: 100 });
    });
});
