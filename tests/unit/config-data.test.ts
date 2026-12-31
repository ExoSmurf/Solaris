import { renderPlaces } from '../../src/config/renders.ts';
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { systems } from '../../src/config/systems.ts';
import { bodyInfo } from '../../src/config/info.ts';
import { camera, light, render } from '../../src/config/settings.ts';
import { highResUrl, imageUrl, previewUrl } from '../../src/lib/images.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PUBLIC = join(ROOT, 'public');
const publicFile = (webPath: string) => join(PUBLIC, webPath);

const allBodies = Object.values(systems).flatMap((s) => s.bodies);
const allIds = allBodies.map((b) => b.id);
const isFiniteNumber = (v: unknown) => typeof v === 'number' && Number.isFinite(v);

describe('systems: structure', () => {
    it('defines exactly two systems', () => {
        expect(Object.keys(systems)).toEqual(['sun', 'blackhole']);
    });

    it('sun system has 6 bodies and black hole system has 6', () => {
        expect(systems.sun.bodies).toHaveLength(6);
        expect(systems.blackhole.bodies).toHaveLength(6);
    });

    it('every body id is unique across both systems', () => {
        expect(new Set(allIds).size).toBe(allIds.length);
    });

    it('every parent points to a body in the same system', () => {
        for (const system of Object.values(systems)) {
            const ids = system.bodies.map((b) => b.id);
            for (const body of system.bodies) {
                if (body.parent !== undefined) {
                    expect(ids, `${body.id} parent`).toContain(body.parent);
                }
            }
        }
    });

    it('parent is never the body itself and does not form a cycle', () => {
        const byId = Object.fromEntries(allBodies.map((b) => [b.id, b]));
        for (const body of allBodies) {
            const seen = new Set();
            let current = body;
            while (current && current.parent !== undefined) {
                expect(seen.has(current.id), `cycle at ${body.id}`).toBe(false);
                seen.add(current.id);
                current = byId[current.parent];
            }
        }
    });

    it('hidden-from-bar bodies are exactly the moons', () => {
        const hidden = allBodies.filter((b) => b.showInBar === false).map((b) => b.id);
        expect(hidden).toEqual(['moon']);
    });
});

describe('systems: values', () => {
    it('model paths exist in public/', () => {
        for (const body of allBodies) {
            if (body.model) expect(existsSync(publicFile(body.model)), body.model).toBe(true);
            else expect(body.size, body.id).toHaveLength(3);
            if (body.debris) expect(existsSync(publicFile(body.debris.model))).toBe(true);
        }
    });

    it('spin, orbit speed and position components are finite numbers', () => {
        for (const body of allBodies) {
            expect(isFiniteNumber(body.spin), `${body.id} spin`).toBe(true);
            for (const axis of ['x', 'y', 'z'] as const) {
                if (body.position && body.position[axis] !== undefined) {
                    expect(isFiniteNumber(body.position[axis]), `${body.id} position.${axis}`).toBe(true);
                }
            }
            if (body.orbit) {
                expect(isFiniteNumber(body.orbit.speed), `${body.id} orbit.speed`).toBe(true);
                if (body.orbit.position) {
                    for (const [axis, v] of Object.entries(body.orbit.position)) {
                        expect(isFiniteNumber(v), `${body.id} orbit.position.${axis}`).toBe(true);
                    }
                }
            }
        }
    });

    it('scale, when given, is positive', () => {
        for (const body of allBodies) {
            if (body.scale !== undefined) expect(body.scale, body.id).toBeGreaterThan(0);
        }
    });
});

describe('bodyInfo: consistency with systems', () => {
    it('every body has an info entry with a name', () => {
        for (const id of allIds) {
            expect(bodyInfo[id], id).toBeDefined();
            expect(typeof bodyInfo[id].name, id).toBe('string');
        }
    });

    it('no info entry exists without a matching body', () => {
        expect(Object.keys(bodyInfo).sort()).toEqual([...allIds].sort());
    });

    it('every body has a picture of its six sides for the printer', () => {
        for (const { id } of allBodies) {
            expect(existsSync(publicFile(`/planets/${id}/print.webp`)), id).toBe(true);
        }
    });

    it('bodies shown in the bar have a preview image file', () => {
        for (const body of allBodies.filter((b) => b.showInBar !== false)) {
            expect(existsSync(publicFile(previewUrl(body.id))), `${body.id} preview`).toBe(true);
        }
    });

    it('every gallery image has a .webp and a -hd.webp high-res version', () => {
        for (const [id, info] of Object.entries(bodyInfo)) {
            for (const name of info.images ?? []) {
                const low = imageUrl(`${id}/${name}`);
                expect(existsSync(publicFile(low)), `${id} image ${name}`).toBe(true);
                expect(existsSync(publicFile(highResUrl(low))), `${id} high-res ${name}`).toBe(true);
            }
        }
    });

    it('bodies with no images have an empty list, not undefined', () => {
        for (const id of allIds) {
            if (bodyInfo[id].images !== undefined) expect(Array.isArray(bodyInfo[id].images), id).toBe(true);
        }
    });
});

describe('settings: sanity', () => {
    it('fov steps are ordered: focused < lock < default', () => {
        expect(camera.fov.min).toBeLessThan(camera.fov.lock);
        expect(camera.fov.lock).toBeLessThan(camera.fov.default);
    });

    it('orbit distance limits are ordered and the start position is within them', () => {
        expect(camera.orbit.minDistance).toBeLessThan(camera.orbit.maxDistance);
        const { x, y, z } = camera.position.start;
        const distance = Math.hypot(x, y, z);
        expect(distance).toBeGreaterThanOrEqual(camera.orbit.minDistance);
        expect(distance).toBeLessThanOrEqual(camera.orbit.maxDistance);
    });

    it('camera durations are positive and the bar flight is not slower than a normal flight', () => {
        expect(camera.fly.duration).toBeGreaterThan(0);
        expect(camera.fly.barDuration).toBeGreaterThan(0);
        expect(camera.fly.barDuration).toBeLessThanOrEqual(camera.fly.duration);
        for (const key of ['lockDuration', 'holdDuration', 'zoomDuration', 'outDuration'] as const) {
            expect(camera.focus[key], key).toBeGreaterThan(0);
        }
        expect(camera.focus.wobble.amplitude).toBeGreaterThanOrEqual(0);
        expect(camera.focus.wobble.frequency).toBeGreaterThan(0);
    });

    it('light and render values are positive where they must be', () => {
        expect(light.intensity).toBeGreaterThan(0);
        expect(light.sky.intensity).toBeGreaterThan(0);
        expect(render.exposure).toBeGreaterThan(0);
        expect(render.maxPixelRatio).toBeGreaterThanOrEqual(1);
        expect(camera.fov.min).toBeGreaterThan(0);
    });
});

describe('places of the renders', () => {
    const names = Object.values(bodyInfo).flatMap(({ images = [] }) => images);

    it('every render has its own place on the planet, and no place is left over', () => {
        expect(Object.keys(renderPlaces).sort()).toEqual([...names].sort());
        for (const { images = [] } of Object.values(bodyInfo)) {
            const places = images.map((name) => `${renderPlaces[name].lat},${renderPlaces[name].lon}`);
            expect(new Set(places).size).toBe(images.length);
        }
    });

    it('places are real coordinates', () => {
        for (const { ratio, lat, lon } of Object.values(renderPlaces)) {
            expect(ratio).toBeGreaterThan(0);
            expect(Math.abs(lat)).toBeLessThanOrEqual(90);
            expect(Math.abs(lon)).toBeLessThanOrEqual(180);
        }
    });
});

describe('mobile.html', () => {
    it('is only an entry: no list of images and no styles of its own', () => {
        const html = readFileSync(join(ROOT, 'mobile.html'), 'utf8');
        expect(html).toContain('src="/src/mobile.tsx"');
        expect(html).not.toMatch(/<img|\.webp|<style/);
    });
});
