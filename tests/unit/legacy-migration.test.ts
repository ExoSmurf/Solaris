import { describe, it, expect } from 'vitest';
import legacy from './fixtures/legacy-main.json';
import { systems } from '../../src/config/systems.ts';

const SUN_IDS = ['sun', 'venus', 'earth', 'moon', 'saturn', 'pluto'];
const BLACKHOLE_IDS = ['blackhole', 'pyrox', 'mirethul', 'aerolith', 'skarnis', 'neptune'];
const legacyBlackHole = legacy.planetyBlackHole.filter(({ planeta }) => !planeta.startsWith('pyroxBlob'));

const LEGACY_PLANETA: Record<string, string> = {
    sun: 'sun', venus: 'Venus', earth: 'earth', moon: 'moon', saturn: 'saturn', pluto: 'pluto',
    blackhole: 'BlackHole', pyrox: 'pyrox', mirethul: 'mirethul', aerolith: 'aerolith',
    skarnis: 'skarnis', neptune: 'neptune',
};

const LEGACY_SCALE: Record<string, number> = { blackhole: 4, aerolith: 2, skarnis: 4 };
/** Moved further away on purpose, so satellites of neighbouring planets never meet. */
const MOVED: Record<string, Partial<Record<'x' | 'y' | 'z', number>>> = { saturn: { x: 17.2 }, pluto: { x: -24.6 }, aerolith: { x: 12.2 }, skarnis: { z: 18.3 }, neptune: { z: 23.3 } };

const axes = ['x', 'y', 'z'] as const;
const orNull = (v?: number) => (v === undefined ? null : v);

describe('migration: body counts and order', () => {
    it('sun system bodies match the legacy planetySun order', () => {
        expect(systems.sun.bodies.map((b) => b.id)).toEqual(SUN_IDS);
        expect(legacy.planetySun.map((e) => e.planeta)).toEqual(SUN_IDS.map((id) => LEGACY_PLANETA[id]));
    });

    it('black hole bodies match the legacy planetyBlackHole order', () => {
        expect(systems.blackhole.bodies.map((b) => b.id)).toEqual(BLACKHOLE_IDS);
        expect(legacyBlackHole.map((e) => e.planeta)).toEqual(BLACKHOLE_IDS.map((id) => LEGACY_PLANETA[id]));
    });
});

/** Model files were moved to one folder per planet; old path to new. */
const MOVED_MODELS: Record<string, string> = {
    '/models/sun/sun.gltf': '/planets/sun/model.gltf',
    '/models/Venus/Venus.gltf': '/planets/venus/model.gltf',
    '/models/earth/earth.gltf': '/planets/earth/model.gltf',
    '/models/moon/moon.gltf': '/planets/moon/model.gltf',
    '/models/saturn/saturn.gltf': '/planets/saturn/model.gltf',
    '/models/pluto/pluto.gltf': '/planets/pluto/model.gltf',
    '/models/blackhole/blackhole.gltf': '/planets/blackhole/model.gltf',
    '/models/pyrox/pyrox.gltf': '/planets/pyrox/model.gltf',
    '/models/Mirethul/Mirethul.gltf': '/planets/mirethul/model.gltf',
    '/models/Aerolith/aerolith.gltf': '/planets/aerolith/model.gltf',
    '/models/skarnis/skarnis.gltf': '/planets/skarnis/model.gltf',
    '/models/neptune/neptune.gltf': '/planets/neptune/model.gltf',
};

describe('migration: system bodies match legacy blok / blokObj', () => {
    const pairs = [
        ['sun', legacy.planetySun, systems.sun.bodies, SUN_IDS],
        ['blackhole', legacyBlackHole, systems.blackhole.bodies, BLACKHOLE_IDS],
    ] as const;

    for (const [system, legacyList, bodies, ids] of pairs) {
        describe(system, () => {
            ids.forEach((id, i) => {
                const leg = legacyList[i];
                const body = bodies[i];

                it(`${id}: model path and legacy name`, () => {
                    expect(body.id).toBe(id);
                    if (body.model) expect(body.model).toBe(MOVED_MODELS[leg.src]);
                    else expect(body.size).toHaveLength(3);
                    expect(LEGACY_PLANETA[id]).toBe(leg.planeta);
                });

                it(`${id}: mesh position and spin`, () => {
                    for (const axis of axes) {
                        expect(orNull(body.position?.[axis]), `position.${axis}`).toBe(MOVED[id]?.[axis] ?? leg.blok[axis] ?? null);
                    }
                    expect(body.spin).toBe(leg.blok.rotation);
                });

                it(`${id}: pivot (orbit) presence, speed and position`, () => {
                    if (leg.blokObj.rotation === null) {
                        expect(body.orbit).toBeUndefined();
                        return;
                    }
                    expect(body.orbit?.speed).toBe(leg.blokObj.rotation);
                    for (const axis of axes) {
                        expect(orNull(body.orbit?.position?.[axis]), `orbit.position.${axis}`).toBe(leg.blokObj[axis] ?? null);
                    }
                });

                it(`${id}: moon flag and scale`, () => {
                    expect(leg.isMoon).toBe(body.showInBar === false);
                    expect(body.scale).toBe(LEGACY_SCALE[id]);
                });
            });
        });
    }

    it('parent links match the legacy scene graph (moon on earth)', () => {
        expect(systems.sun.bodies.find((b) => b.id === 'moon')?.parent).toBe('earth');
    });
});
