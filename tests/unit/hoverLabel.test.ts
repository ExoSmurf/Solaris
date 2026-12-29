import { describe, expect, it } from 'vitest';
import { createHoverLabel } from '../../src/scene/input/targetReticle.ts';

describe('createHoverLabel', () => {
    it('changes the Pluto label after five seconds of hovering', () => {
        const label = createHoverLabel();
        expect(label.labelFor('pluto', 'Pluto', 0)).toBe('Pluto');
        expect(label.labelFor('pluto', 'Pluto', 4999)).toBe('Pluto');
        expect(label.labelFor('pluto', 'Pluto', 5000)).toBe('STILL A PLANET TO US');
    });

    it('starts counting again after the cursor leaves', () => {
        const label = createHoverLabel();
        label.labelFor('pluto', 'Pluto', 0);
        label.clear();
        expect(label.labelFor('pluto', 'Pluto', 6000)).toBe('Pluto');
    });

    it('never changes other planets', () => {
        const label = createHoverLabel();
        label.labelFor('earth', 'Earth', 0);
        expect(label.labelFor('earth', 'Earth', 9000)).toBe('Earth');
    });
});
