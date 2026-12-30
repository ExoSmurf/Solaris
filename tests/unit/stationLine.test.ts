import { describe, expect, it } from 'vitest';
import { isBehind, lineHeight } from '../../src/scene/hud/stationLine.ts';

const planet = { x: 400, y: 300, radius: 100 };

describe('lineHeight', () => {
    it('goes straight to the panel from a station on the right', () => {
        expect(lineHeight({ x: 600, y: 320 }, planet)).toBe(320);
    });

    it('goes over the planet from a station on the left', () => {
        expect(lineHeight({ x: 200, y: 320 }, planet)).toBeLessThan(200);
        expect(lineHeight({ x: 200, y: 80 }, planet)).toBe(80);
    });
});

describe('isBehind', () => {
    it('is true only for a station covered by the planet', () => {
        expect(isBehind({ x: 420, y: 310 }, planet, true)).toBe(true);
        expect(isBehind({ x: 420, y: 310 }, planet, false)).toBe(false);
        expect(isBehind({ x: 600, y: 310 }, planet, true)).toBe(false);
    });
});
