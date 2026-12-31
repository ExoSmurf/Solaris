import { describe, expect, it } from 'vitest';
import { CatmullRomCurve3, Vector3 } from 'three';
import { city as cityConfig, cityFlight } from '../../src/config/city.ts';
import { worldSteps } from '../../src/config/commission.ts';
import { bakeBlocks, sketchLines } from '../../src/scene/city/bake.ts';
import type { BakeLight } from '../../src/scene/city/bake.ts';
import { createGrid } from '../../src/scene/city/blockGrid.ts';
import { buildCity } from '../../src/scene/city/buildCity.ts';
import { buildingHeight, workPower } from '../../src/scene/city/builders.ts';
import { planCity } from '../../src/scene/city/cityPlan.ts';
import { planClientWorld, worldHeight } from '../../src/scene/city/clientWorld.ts';
import { planPad } from '../../src/scene/city/padPlan.ts';
import { flightAt, glide } from '../../src/scene/city/flightPlan.ts';
import { reachAt } from '../../src/scene/city/ground.ts';

const light: BakeLight = { sun: [0, 1, 0], sunColor: { color: 0xffffff, power: 1 }, above: 0x222222, below: 0x111111, lamps: [] };
const frames = Array.from({ length: Math.ceil(cityFlight.duration * 60) }, (_, i) => flightAt(i / 60));

describe('flight to the city', () => {
    it('jumps only after the camera has turned away and stopped', () => {
        const first = frames.findIndex(({ streak }) => streak > 0);
        expect(first).toBeGreaterThan(0);
        for (const { turn } of frames.slice(first)) expect(turn).toBe(1);
        expect(flightAt(cityFlight.streakStart).turn).toBe(1);
    });

    it('starts at the system and ends at the city', () => {
        expect(flightAt(0)).toMatchObject({ isAtCity: false, turn: 0, streak: 0, away: 1 });
        expect(flightAt(cityFlight.duration)).toMatchObject({ isAtCity: true, turn: 1, streak: 0, away: 0 });
    });

    it('has no jerks before the stop: the turn and the streaks change a little in every frame', () => {
        const isBefore = frames.filter(({ isAtCity }) => !isAtCity);
        for (let i = 1; i < isBefore.length; i += 1) {
            expect(Math.abs(frames[i].turn - frames[i - 1].turn)).toBeLessThan(0.03);
            expect(Math.abs(frames[i].streak - frames[i - 1].streak)).toBeLessThan(0.08);
        }
    });

    it('stops suddenly: the city is there a moment after the jump, and only then the camera shakes', () => {
        expect(flightAt(cityFlight.jump - 0.01)).toMatchObject({ isAtCity: false, shake: 0, streak: 1 });
        expect(flightAt(cityFlight.jump + 0.2)).toMatchObject({ isAtCity: true, away: 0, streak: 0 });
        expect(flightAt(cityFlight.jump + 0.2).shake).toBeGreaterThan(0.1);
        expect(flightAt(cityFlight.duration).shake).toBe(0);
    });
});

describe('glide', () => {
    const options = { maxSpeed: 1, pull: 3, response: 3, snap: 0.05 };

    it('turns back on the way without a jump in place or speed, and comes back exactly to 0', () => {
        let state = { value: 0, speed: 0 };
        for (let i = 0; i < 600 && (i < 120 || state.value > 0); i += 1) {
            const next = glide(state, i < 120 ? 5 : 0, 1 / 60, options);
            if (next.value > 0) expect(Math.abs(next.speed - state.speed)).toBeLessThan(0.15);
            expect(Math.abs(next.value - state.value)).toBeLessThan(0.06);
            state = next;
        }
        expect(state).toEqual({ value: 0, speed: 0 });
    });
});

describe('drones', () => {
    const { bare } = planClientWorld();
    const { ground } = buildCity();

    it('stop working between the steps, so the beams never jump from the top to the bottom', () => {
        for (const part of [0, 1, 2]) expect(workPower(part)).toBe(0);
        expect(workPower(0.999)).toBeLessThan(0.01);
        expect(workPower(1.001)).toBeLessThan(0.01);
        expect(workPower(0.5)).toBe(1);
    });

    it('go up with the blocks that land', () => {
        const heights = [0.2, 0.4, 0.6, 0.8].map(buildingHeight);
        expect(heights).toEqual([...heights].sort((a, b) => a - b));
        expect(heights[0]).toBeGreaterThan(worldHeight.bottom);
        expect(heights[3]).toBeLessThan(worldHeight.top);
    });

    it('fly outside of the world and end their beams on a real block', () => {
        for (let y = worldHeight.bottom; y <= worldHeight.top; y += 1) {
            for (let i = 0; i < 64; i += 1) {
                const angle = (i / 64) * 2 * Math.PI;
                const reach = reachAt(ground, y, angle);
                expect(reach).toBeLessThan(cityConfig.drones.radius - 1.5);
                if (reach === 0) continue;
                expect(bare.get(Math.round(Math.cos(angle) * (reach - 0.02)), y, Math.round(Math.sin(angle) * (reach - 0.02)))).toBe(1);
            }
        }
        expect(reachAt(ground, worldHeight.top, 0)).toBe(0);
    });
});

describe('ships', () => {
    it('never fly through the city, its pad, the world of the client or its drones', () => {
        const grids = [planCity().grid, planPad().grid];
        const [x0, y0, z0] = cityConfig.world.middle;
        for (const [r, { points }] of cityConfig.routes.entries()) {
            const curve = new CatmullRomCurve3(points.map((point) => new Vector3(...point)));
            for (const { x, y, z } of curve.getSpacedPoints(300)) {
                const isAtWorld = Math.hypot(x - x0, z - z0) < cityConfig.drones.radius + 2 && y - y0 < 15 && y - y0 > -13;
                expect(isAtWorld, `route ${r} at ${[x, y, z].map(Math.round)}`).toBe(false);
                for (let dx = -2; dx <= 2; dx += 1) for (let dy = -1; dy <= 1; dy += 1) for (let dz = -2; dz <= 2; dz += 1) {
                    const place = [x + dx, y + dy, z + dz].map(Math.round) as [number, number, number];
                    for (const grid of grids) expect(grid.get(...place), `route ${r} at ${place}`).toBe(0);
                }
            }
        }
    });
});

describe('blocks of the city', () => {
    it('leaves out the faces between blocks', () => {
        const grid = createGrid([-1, -1, -1], [2, 1, 1]);
        const stone = grid.add(0x888888);
        grid.box(0, 1, 0, 0, 0, 0, stone);
        expect(bakeBlocks(grid, light).index).toHaveLength(10 * 6);
    });

    it('draws only the edges where the surface turns', () => {
        const grid = createGrid([0, 0, 0], [1, 0, 0]);
        grid.box(0, 1, 0, 0, 0, 0, grid.add(0x888888));
        expect(sketchLines(grid)).toHaveLength((4 * 2 + 2 * 4) * 6);
    });

    it('keeps trees, water and lamps for the last step', () => {
        const { grid, bare, order } = planClientWorld();
        const { min, max } = grid;
        let late = 0;
        bare.box(min[0], max[0], min[1], max[1], min[2], max[2], (x, y, z) => {
            const isLate = grid.get(x, y, z) > 0 && !bare.get(x, y, z);
            if (grid.get(x, y, z)) expect(order(x, y, z) >= 1).toBe(isLate);
            late += Number(isLate);
            return bare.get(x, y, z);
        });
        expect(late).toBeGreaterThan(50);
        expect(worldSteps).toHaveLength(3);
    });

    it('builds everything within the budget of the scene', () => {
        const { city, pad, carrier, world, sketch } = buildCity();
        const triangles = [city, pad, carrier, world].reduce((sum, { index }) => sum + index.length / 3, 0);
        expect(triangles).toBeLessThan(260_000);
        expect(sketch.length).toBeGreaterThan(0);
        for (const { attributes } of [city, pad, carrier, world]) {
            for (const { array } of Object.values(attributes)) expect(array.every(Number.isFinite)).toBe(true);
        }
    }, 30_000);
});
