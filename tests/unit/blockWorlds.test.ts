import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { blockWorlds } from '../../src/scene/world/blockWorlds.ts';
import { buildStar } from '../../src/scene/world/stars.ts';

const reach = (home: THREE.Vector3) => Math.max(...home.toArray().map(Math.abs));

describe('blockWorlds', () => {
    it.each(Object.keys(blockWorlds))('%s fits around the middle and is the same every time', (id) => {
        const blocks = blockWorlds[id]();
        const box = new THREE.Box3().setFromPoints(blocks.map(({ home }) => home));
        expect(box.getCenter(new THREE.Vector3()).length()).toBeLessThan(0.25);
        expect(Math.max(...blocks.map(({ home }) => reach(home)))).toBeLessThan(1.05);
        expect(blockWorlds[id]().map(({ home }) => home.toArray())).toEqual(blocks.map(({ home }) => home.toArray()));
    });

    it('Skarnis keeps its glowing side away from the black hole', () => {
        const glowing = blockWorlds.skarnis().filter(({ glow }) => glow);
        const far = glowing.filter(({ home }) => home.z > 0);
        expect(far.length / glowing.length).toBeGreaterThan(0.9);
    });

    it('blocks of one Aerolith island move together', () => {
        const islands = new Map<number, Set<string>>();
        for (const { phase, outward } of blockWorlds.aerolith()) {
            if (phase !== undefined) islands.set(phase, (islands.get(phase) ?? new Set()).add(outward!.toArray().join()));
        }
        for (const moves of islands.values()) expect(moves.size).toBe(1);
    });

    it('Neptune has three levels of detail, each with more blocks', () => {
        const counts = [0, 1, 2].map((level) => blockWorlds.neptune().filter(({ outward }) => outward!.x === level).length);
        expect(counts[0]).toBeGreaterThan(0);
        expect(counts[1]).toBeGreaterThan(counts[0]);
        expect(counts[2]).toBeGreaterThan(counts[1]);
    });
});

describe('buildStar', () => {
    const makeModel = () => new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()));

    it.each(['sun', 'blackhole'])('%s gets blocks in place of its model', (id) => {
        const model = makeModel();
        const old = model.children[0];
        expect(buildStar(id, model)).not.toBeNull();
        expect(model.children).not.toContain(old);
        expect(model.children[0].children.length).toBeGreaterThan(1);
    });

    it('leaves planets as they are', () => {
        const model = makeModel();
        expect(buildStar('earth', model)).toBeNull();
        expect(model.children).toHaveLength(1);
    });
});
