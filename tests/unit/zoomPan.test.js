import { describe, it, expect } from 'vitest';
import { clampPan, panAfterZoom } from '../../src/info/zoomPan.ts';

describe('clampPan', () => {
    it('keeps an image smaller than the window in the center', () => {
        expect(clampPan(0, 400, 1000)).toBe(0);
        expect(clampPan(120, 400, 1000)).toBe(0);
    });

    it('stops at the edge of a larger image', () => {
        expect(clampPan(900, 1400, 1000)).toBe(200);
        expect(clampPan(-900, 1400, 1000)).toBe(-200);
        expect(clampPan(50, 1400, 1000)).toBe(50);
    });
});

describe('panAfterZoom', () => {
    it('keeps the point under the cursor in place', () => {
        const [pan, cursor, oldZoom, newZoom] = [30, 150, 1.2, 1.3];
        const next = panAfterZoom(pan, cursor, oldZoom, newZoom);
        expect((cursor - next) / newZoom).toBeCloseTo((cursor - pan) / oldZoom);
    });

    it('does not move the image when zooming at its center', () => {
        expect(panAfterZoom(0, 0, 1, 1.1)).toBeCloseTo(0);
    });
});
