import { describe, it, expect } from 'vitest';
import { planetIds } from '../../src/app/easterEggs.ts';

describe('planets needed for ALL SYSTEMS SCANNED', () => {
    it('leaves out the sun, the black hole and the moons', () => {
        expect(planetIds).toEqual(['venus', 'earth', 'saturn', 'pluto', 'pyrox', 'mirethul', 'aerolith', 'skarnis', 'neptune']);
    });
});
