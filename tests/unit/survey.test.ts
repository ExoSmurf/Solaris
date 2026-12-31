/** @vitest-environment jsdom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { bodyInfo } from '../../src/config/info.ts';
import { surveys } from '../../src/config/surveys.ts';
import type { SurveyStyle } from '../../src/config/surveys.ts';
import { systems } from '../../src/config/systems.ts';
import { CelestialBody } from '../../src/scene/world/body.ts';
import { createCrew } from '../../src/scene/world/crew.ts';
import { createSatellites } from '../../src/scene/world/satellites.ts';
import { readSpacecraft } from '../../src/scene/world/spacecraft.ts';
import { spacecraftModel } from '../../src/config/surveys.ts';
import { loadSpacecraftFile } from './spacecraftFile.ts';
import { loadSolarSystem } from '../../src/scene/world/solarSystem.ts';
import { createSurvey } from '../../src/scene/world/survey.ts';
import { mapCells } from '../../src/ui/planet/surveyCells.ts';

const spacecraft = readSpacecraft(await loadSpacecraftFile());
const makeModel = () => new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshStandardMaterial()));
const CAMERA = new THREE.PerspectiveCamera();
CAMERA.position.z = 10;

function setup(style: SurveyStyle) {
    const [id, config] = Object.entries(surveys).find(([, survey]) => survey.style === style)!;
    const body = new CelestialBody({ id, model: '', spin: 0, orbit: { speed: 0 } }, makeModel());
    return { body, survey: createSurvey(body, config, 0.3, spacecraft) };
}

beforeEach(() => {
    window.matchMedia = vi.fn(() => ({ matches: false })) as unknown as typeof window.matchMedia;
});

describe('surveys config', () => {
    it('covers exactly the planets without renders', () => {
        const unmapped = Object.values(systems).flatMap(({ bodies }) => bodies.slice(1))
            .filter(({ id, showInBar }) => showInBar !== false && !bodyInfo[id].images?.length).map(({ id }) => id);
        expect(Object.keys(surveys).sort()).toEqual(unmapped.sort());
    });
});

describe('createSatellites', () => {
    const SETTINGS = { count: 1, near: 2, far: 2, reach: 0.2, station: 'wheel' as const };

    function setupSatellite(groundHeight: number) {
        const direction = new THREE.Vector3();
        const ground = [direction];
        const satellites = createSatellites(SETTINGS, 1, ground, spacecraft);
        satellites.move(3, 1, new THREE.Matrix4());
        const place = satellites.object.children[0].position;
        direction.copy(place).setLength(groundHeight);
        for (let i = 0; i < 20; i++) satellites.move(3, 0.5, new THREE.Matrix4());
        const matrix = new THREE.Matrix4();
        (satellites.object.children[1] as THREE.InstancedMesh).getMatrixAt(0, matrix);
        const beamLength = new THREE.Vector3().setFromMatrixScale(matrix).z;
        return { satellites, place, beamLength };
    }

    it('lights the point under a satellite, but not the other side of the planet', () => {
        const { satellites, place } = setupSatellite(1);
        expect(place.length()).toBeCloseTo(2);
        expect(satellites.covers(place.clone().normalize())).toBe(true);
        expect(satellites.covers(place.clone().normalize().negate())).toBe(false);
    });

    it.each([0.3, 1, 1.4])('has a beam that reaches the ground at %d', (height) => {
        const { beamLength } = setupSatellite(height);
        expect(2 - beamLength).toBeLessThan(height);
        expect(2 - beamLength).toBeGreaterThan(height - 0.3);
    });
});

describe('surveys', () => {
    it('gives every planet its own station', () => {
        const stations = Object.values(surveys).map(({ satellites }) => satellites.station);
        expect(new Set(stations).size).toBe(stations.length);
    });
});

describe('createCrew', () => {
    it('sends satellites back to the station and lets others out, never two the same', () => {
        const crew = createCrew(4, 9);
        const seen = new Set<number>();
        const phases = new Set<string>();
        for (let i = 0; i < 4000; i++) {
            const before = crew.shifts.map(({ out }) => out);
            crew.step(0.1);
            const flying = crew.shifts.filter(({ out }) => out > 0).map(({ model }) => model);
            expect(new Set(flying).size).toBe(flying.length);
            crew.shifts.forEach(({ model, phase, out }, n) => {
                seen.add(model);
                phases.add(phase);
                expect(Math.abs(out - before[n])).toBeLessThan(0.02);
            });
        }
        expect(seen.size).toBe(9);
        expect(phases).toEqual(new Set(['launch', 'work', 'return', 'docked']));
    });

    it('works when nobody waits at the station', () => {
        const crew = createCrew(2, 2);
        for (let i = 0; i < 1000; i++) crew.step(0.5);
        expect(crew.shifts.every(({ model }) => model === 0 || model === 1)).toBe(true);
    });
});

describe('createSurvey', () => {
    it.each<SurveyStyle>(['crumble', 'fog', 'drift', 'raise', 'far'])('%s is never fully mapped nor fully lost', (style) => {
        const { survey } = setup(style);
        for (let i = 0; i < 200; i++) {
            survey.update(0.2, CAMERA);
            expect(survey.mapped).toBeGreaterThan(0);
            expect(survey.mapped).toBeLessThan(1);
        }
        survey.dispose();
    });

    it('stands still when the user prefers reduced motion', () => {
        window.matchMedia = vi.fn(() => ({ matches: true })) as unknown as typeof window.matchMedia;
        const { survey } = setup('crumble');
        const before = survey.mapped;
        for (let i = 0; i < 50; i++) survey.update(0.5, CAMERA);
        expect(survey.mapped).toBe(before);
    });

    it('says what is missing when a planet has no blocks', () => {
        const body = new CelestialBody({ id: 'x', model: '', spin: 0, orbit: { speed: 0 } }, makeModel());
        expect(() => createSurvey(body, surveys.saturn, 0.3, spacecraft)).toThrow('blockWorlds.ts');
    });

    it('is made only for planets without renders', async () => {
        const system = await loadSolarSystem(systems.sun, { scene: new THREE.Scene(), load: async (url) => (url === spacecraftModel ? loadSpacecraftFile() : makeModel()) });
        expect(system.surveys.map(({ bodyId }) => bodyId)).toEqual(['saturn']);
        expect(system.byId.get('earth')!.mesh.children[0].visible).toBe(true);
        expect(system.byId.get('saturn')!.mesh.children[0].visible).toBe(false);
    });
});

describe('mapCells', () => {
    it('opens the hole of the map from its middle', () => {
        const lost = mapCells.filter(({ lostBelow }) => lostBelow > 0.9);
        expect(lost).toHaveLength(31);
        for (const { x, y } of lost) expect(Math.hypot(x - 21, y - 4)).toBeLessThan(9);
    });
});
