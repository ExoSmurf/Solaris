import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Mesh, MeshLambertMaterial, Object3D } from 'three';
import type { InstancedMesh } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { city } from '../../src/config/city.ts';
import { cooking, jars, plate, shapes } from '../../src/config/kitchen.ts';
import { ASH, OBSIDIAN, blockNumber, blocks } from '../../src/scene/kitchen/blocks.ts';
import { createBrushes } from '../../src/scene/kitchen/brushes.ts';
import { describeDish, mainBlocks, takeCensus, ticketRows } from '../../src/scene/kitchen/census.ts';
import { adaptRecipe, writeSteps } from '../../src/scene/kitchen/cook.ts';
import type { Step } from '../../src/scene/kitchen/cook.ts';
import { heightsOf, readHeights } from '../../src/scene/kitchen/heights.ts';
import { CELLS, HALF, SIDES, SIZE, createGround } from '../../src/scene/kitchen/ground.ts';
import type { Ground } from '../../src/scene/kitchen/ground.ts';
import { soften } from '../../src/scene/city/flightPlan.ts';
import { createHistory } from '../../src/scene/kitchen/history.ts';
import { createKitchenJourney } from '../../src/scene/kitchen/kitchenJourney.ts';
import { createProps, propGeometry } from '../../src/scene/kitchen/props.ts';
import { createBag, fitsShape, recipes } from '../../src/scene/kitchen/recipes.ts';
import { findRivers } from '../../src/scene/kitchen/rivers.ts';
import type { RiverSteps } from '../../src/scene/kitchen/rivers.ts';
import { createTrees, propKinds } from '../../src/scene/kitchen/trees.ts';
import type { PropModels } from '../../src/scene/kitchen/trees.ts';
import { createWater } from '../../src/scene/kitchen/water.ts';

const file = (name: string) => readFileSync(new URL(`../../public/kitchen/${name}`, import.meta.url));
const heights = readHeights(gunzipSync(file('shapes.dat')));
const models: PropModels = JSON.parse(file('props.json').toString());
const CENTER = HALF * SIZE + HALF;

/** A number generator that always gives the same numbers, so the tests do not depend on luck. */
function seedRandom() {
    let seed = 7;
    vi.spyOn(Math, 'random').mockImplementation(() => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
    });
}

function groundOf(shape: number) {
    const ground = createGround();
    ground.height.set(heightsOf(shape, { ground, heights }));
    return ground;
}

function flatGround(height: number) {
    const ground = createGround();
    for (let cell = 0; cell < CELLS; cell += 1) ground.height[cell] = ground.isPlate[cell] ? height : 0;
    return ground;
}

const sum = (list: ArrayLike<number>) => Array.from(list).reduce((a, b) => a + b, 0);

function runOut(water: ReturnType<typeof createWater>, isCalm = false) {
    for (let n = 0; n < 600 && (water.isRunning || water.hasSplashes); n += 1) {
        water.trickle(1 / 60);
        water.settle(isCalm);
    }
}

beforeEach(() => {
    seedRandom();
    vi.stubGlobal('requestAnimationFrame', (callback: () => void) => setTimeout(callback, 0));
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe('files of the kitchen', () => {
    it('has a full plate of heights for every shape', () => {
        expect(heights).toHaveLength(shapes.length);
        for (const shape of heights) {
            expect(shape).toHaveLength(CELLS);
            expect(Math.max(...shape.filter((_, i) => i % 50 === 0))).toBeGreaterThan(100);
        }
        for (const { top } of shapes) expect(top).toBeLessThan(plate.highest);
    });

    it('has models for every kind in the jar with trees', () => {
        expect(jars.trees.kinds).toHaveLength(propKinds.length + 1);
        for (const kind of propKinds) {
            expect(models[kind].length).toBeGreaterThan(0);
            for (const model of models[kind]) {
                expect(model.blocks.length % 5).toBe(0);
                expect(propGeometry(model).attributes.position.count).toBeGreaterThan(0);
            }
        }
    });

    it('has a guide with all the joints that the scene moves', () => {
        const model = file('guide.glb');
        const text = model.subarray(20, 20 + model.readUInt32LE(12)).toString();
        const names = JSON.parse(text).nodes.map(({ name }: { name?: string }) => name);
        for (const name of ['head', 'rightArm', 'rightElbow', 'leftArm', 'leftElbow', 'rightLeg', 'rightKnee', 'leftLeg', 'leftKnee']) expect(names).toContain(name);
    });
});

describe('recipes', () => {
    it('use only shapes, blocks and water that exist', () => {
        for (const recipe of recipes) {
            expect(shapes.map(({ name }) => name)).toContain(recipe.shape);
            for (const name of [recipe.rock, recipe.shore, recipe.fire]) if (name) expect(() => blockNumber(name)).not.toThrow();
            if (recipe.water) expect(jars.water.kinds.map(({ name }) => name)).toContain(recipe.water);
        }
    });

    it('come out of the bag without a repeat, the plain ones rarely and never first', () => {
        let rare = 0;
        const seen = new Set<string>();
        for (let round = 0; round < 40; round += 1) {
            const draw = createBag(recipes);
            let last = draw();
            expect(last.isRare).toBeFalsy();
            for (let n = 0; n < 100; n += 1) {
                const next = draw();
                expect(next).not.toBe(last);
                seen.add(next.name);
                rare += Number(next.isRare ?? false);
                last = next;
            }
        }
        expect(rare / 4000).toBeGreaterThan(cooking.rareShare / 2);
        expect(rare / 4000).toBeLessThan(cooking.rareShare * 1.5);
        expect(seen.size).toBe(recipes.length);
    });

    it('leave something to cook on every shape', () => {
        for (const { name } of shapes) expect(recipes.filter((recipe) => fitsShape(recipe, name, false)).length).toBeGreaterThan(1);
    });

    it.each(recipes.map((recipe) => [recipe.name, recipe] as const))('%s has steps that can be cooked', (_, recipe) => {
        const shape = shapes.findIndex(({ name }) => name === recipe.shape);
        const ground = groundOf(shape);
        let rivers: RiverSteps = [];
        const cook = (steps: Step[]): Step[] => steps.flatMap((step) => (step.type === 'later' ? cook(step.make()) : [step]));
        const servings = cook(writeSteps(adaptRecipe(recipe, shape), {
            ground,
            findRivers(search) {
                const found = findRivers({ ...search, height: ground.height }, ground.isPlate);
                ground.bank.set(found.bank);
                return () => found.steps;
            },
            startRivers(steps) { rivers = steps; },
        }));
        const painted = servings.filter(({ type }) => type === 'block');
        expect(painted.length).toBeGreaterThan(5000);
        for (const step of servings) if (step.type !== 'wait' && step.type !== 'later') expect(ground.isPlate[step.cell]).toBe(1);
        expect(ground.height.every((height) => height >= 0 && height <= plate.highest)).toBe(true);
        if (recipe.rivers || recipe.isSpring) expect(rivers.length).toBeGreaterThan(50);
    });
});

describe('rivers', () => {
    it('never run up', () => {
        const shape = shapes.findIndex(({ name }) => name === 'Alps');
        const ground = groundOf(shape);
        const isSea = new Uint8Array(CELLS);
        const { steps } = findRivers({ plan: { rivers: 9 }, sea: 0, isSea, height: ground.height, site: -1 }, ground.isPlate);
        const level = new Map(steps.map(([cell, depth]) => [cell, ground.height[cell] + depth]));
        const up = steps.filter(([cell, depth, to]) => !depth && level.has(to) && level.get(to)! > level.get(cell)!);
        expect(steps.length).toBeGreaterThan(500);
        expect(up).toHaveLength(0);
    });
});

describe('water', () => {
    it('fills a hole and keeps its volume', () => {
        const ground = flatGround(20);
        for (let z = -5; z <= 5; z += 1) for (let x = -5; x <= 5; x += 1) ground.height[CENTER + z * SIZE + x] = 10;
        const water = createWater(ground, () => {});
        water.splash(CENTER, 605);
        water.settle(true);
        expect(sum(ground.water)).toBe(605);
        expect(ground.water[CENTER]).toBe(5);
    });

    it('runs down a slope as a stream that always ends lower', () => {
        const ground = groundOf(0);
        const water = createWater(ground, () => {});
        water.run(CENTER + 40, 2000);
        runOut(water);
        let streams = 0;
        for (let cell = 0; cell < CELLS; cell += 1) {
            if (!ground.stream[cell]) continue;
            streams += 1;
            expect(ground.height[ground.next[cell]]).toBeLessThanOrEqual(ground.height[cell]);
        }
        expect(streams).toBeGreaterThan(20);
        expect(water.isRunning).toBe(false);
    });

    describe('after digging next to it', () => {
        /** A lake 10 blocks deep on a hill of 40 blocks, which falls to the lower ground from the column `edge`. */
        function lakeOn(low: number, edge: number) {
            const ground = flatGround(40);
            for (let cell = 0; cell < CELLS; cell += 1) if (ground.isPlate[cell] && cell % SIZE >= HALF + edge) ground.height[cell] = low;
            for (let z = -8; z <= 8; z += 1) {
                for (let x = -8; x <= 8; x += 1) {
                    ground.height[CENTER + z * SIZE + x] = 30;
                    ground.water[CENTER + z * SIZE + x] = 10;
                }
            }
            return ground;
        }
        const wallsOf = ({ water, surface, isPlate }: Ground) => [...water.keys()].filter((cell) => water[cell] && SIDES.some((side) => isPlate[cell + side] && surface(cell + side) < surface(cell)));

        it('runs out of a lake through the dug gap, and no wall of water stays in the air', () => {
            const ground = lakeOn(5, 20);
            const water = createWater(ground, () => {});
            const brush = createBrushes(ground, water, () => {});
            for (let n = 0; n < 40; n += 1) brush.shape(CENTER + 15, 1, 'dig', 1 / 60);
            expect(wallsOf(ground)).toEqual([]);
            expect(ground.surface(CENTER)).toBeLessThan(40);
            expect(water.isRunning).toBe(true);
            runOut(water);
            expect(wallsOf(ground)).toEqual([]);
            expect(ground.stream).toContain(1);
        });

        it('fills a hole that is closed on all sides, and the lake stays as it was', () => {
            const ground = lakeOn(40, 90);
            const brush = createBrushes(ground, createWater(ground, () => {}), () => {});
            for (let n = 0; n < 40; n += 1) brush.shape(CENTER + 15, 0, 'dig', 1 / 60);
            expect(ground.height[CENTER + 12]).toBeLessThan(40);
            expect(ground.surface(CENTER + 12)).toBe(40);
            expect(ground.surface(CENTER)).toBe(40);
            expect(wallsOf(ground)).toEqual([]);
        });

        it('the sea gets into low ground and does not drop', () => {
            const ground = flatGround(4);
            const isLand = (cell: number) => cell % SIZE > HALF && cell % SIZE < HALF + 60 && Math.abs(Math.floor(cell / SIZE) - HALF) < 40;
            for (let cell = 0; cell < CELLS; cell += 1) {
                if (!ground.isPlate[cell]) continue;
                if (isLand(cell)) ground.height[cell] = cell % SIZE < HALF + 12 || cell % SIZE > HALF + 50 || Math.abs(Math.floor(cell / SIZE) - HALF) > 30 ? 20 : 3;
                else ground.water[cell] = 10;
            }
            const brush = createBrushes(ground, createWater(ground, () => {}), () => {});
            for (let n = 0; n < 200; n += 1) brush.shape(CENTER + 6, 0, 'dig', 1 / 60);
            expect(ground.surface(CENTER - 20)).toBe(14);
            expect(ground.surface(CENTER + 30)).toBe(14);
            expect(wallsOf(ground)).toEqual([]);
        });
    });

    it('raising the sea bed keeps the surface level and makes an island when it reaches it', () => {
        const ground = flatGround(20);
        for (let z = -40; z <= 40; z += 1) {
            for (let x = -40; x <= 40; x += 1) {
                ground.height[CENTER + z * SIZE + x] = 10;
                ground.water[CENTER + z * SIZE + x] = 10;
            }
        }
        const water = createWater(ground, () => {});
        const brush = createBrushes(ground, water, () => {});
        for (let n = 0; n < 20; n += 1) brush.shape(CENTER, 1, 'raise', 1 / 60);
        expect(ground.surface(CENTER)).toBe(20);
        expect(ground.height[CENTER]).toBeGreaterThan(10);
        expect(ground.water[CENTER]).toBeLessThan(10);
        let wall = 0;
        for (let cell = 0; cell < CELLS; cell += 1) {
            if (!ground.water[cell]) continue;
            for (const side of SIDES) if (ground.isPlate[cell + side]) wall = Math.max(wall, ground.surface(cell) - ground.surface(cell + side));
        }
        expect(wall).toBe(0);
        for (let n = 0; n < 80; n += 1) brush.shape(CENTER, 1, 'raise', 1 / 60);
        expect(ground.height[CENTER]).toBeGreaterThanOrEqual(20);
        expect(ground.water[CENTER]).toBe(0);
        expect(ground.surface(CENTER + 35 * SIZE)).toBe(20);
        expect(ground.water[CENTER + 35 * SIZE]).toBe(10);
    });

    it('never raises the surface of standing water, also when the brush moves more than its depth', () => {
        const ground = flatGround(20);
        for (let z = -12; z <= 12; z += 1) {
            for (let x = -12; x <= 12; x += 1) {
                ground.height[CENTER + z * SIZE + x] = 19;
                ground.water[CENTER + z * SIZE + x] = 1;
            }
        }
        const brush = createBrushes(ground, createWater(ground, () => {}), () => {});
        brush.shape(CENTER, 0, 'raise', 0.2);
        expect(ground.height[CENTER]).toBe(20);
        expect(ground.water[CENTER]).toBe(0);
        expect(ground.surface(CENTER)).toBe(20);
        expect(ground.surface(CENTER + 10)).toBe(20);
        expect(ground.water[CENTER + 10]).toBe(1);
    });

    it('raising the ground clears streams that would run uphill into it', () => {
        const ground = flatGround(10);
        const end = CENTER + 100;
        ground.height[end] = 1;
        ground.water[end] = 2;
        for (let x = 1; x <= 60; x += 1) {
            const cell = end + x;
            ground.height[cell] = 2 + x;
            ground.stream[cell] = 1;
            ground.next[cell] = cell - 1;
        }
        const brush = createBrushes(ground, createWater(ground, () => {}), () => {});
        const raised = end + 30;
        for (let n = 0; n < 6; n += 1) brush.shape(raised, 0, 'raise', 1 / 60);
        expect(ground.stream[raised]).toBe(0);
        for (let cell = 0; cell < CELLS; cell += 1) {
            if (!ground.stream[cell]) continue;
            const to = ground.next[cell];
            const drops = ground.surface(to) < ground.surface(cell)
                || (ground.surface(to) === ground.surface(cell) && (ground.stream[to] > 0 || ground.water[to] > 0));
            expect(drops, `stream at ${cell}`).toBe(true);
        }
    });

    it('cools lava down to obsidian', () => {
        const ground = flatGround(20);
        ground.block[CENTER] = blockNumber('lava');
        createWater(ground, () => {}).fill(CENTER, 2);
        expect(ground.block[CENTER]).toBe(OBSIDIAN);
    });
});

describe('brushes', () => {
    const work = (ground: Ground) => createBrushes(ground, createWater(ground, () => {}), () => {});

    it('raise the ground softly: the most in the middle, nothing out of the ring', () => {
        const ground = flatGround(20);
        const brush = work(ground);
        for (let n = 0; n < 60; n += 1) brush.shape(CENTER, 1, 'raise', 1 / 60);
        expect(ground.height[CENTER]).toBeGreaterThan(40);
        expect(ground.height[CENTER + 25]).toBe(20);
        for (let x = 1; x < 24; x += 1) {
            expect(ground.height[CENTER + x]).toBeLessThanOrEqual(ground.height[CENTER + x - 1]);
            expect(ground.height[CENTER + x - 1] - ground.height[CENTER + x]).toBeLessThan(4);
        }
    });

    it('smooth makes hills lower and gentler', () => {
        const ground = groundOf(0);
        const roughness = () => {
            let total = 0;
            for (let x = -10; x < 10; x += 1) for (const side of SIDES) total += Math.abs(ground.height[CENTER + 60 + x + side] - ground.height[CENTER + 60 + x]);
            return total;
        };
        const before = roughness();
        const brush = work(ground);
        for (let n = 0; n < 90; n += 1) brush.shape(CENTER + 60, 1, 'smooth', 1 / 60);
        expect(roughness()).toBeLessThan(before * 0.7);
    });

    it('paint covers what is under the ring', () => {
        const ground = flatGround(20);
        const sand = blockNumber('sand');
        const brush = work(ground);
        brush.paintUnder(CENTER, 24, sand);
        expect(ground.block[CENTER]).toBe(sand);
        expect(ground.block[CENTER + 18]).toBe(sand);
        expect(ground.block[CENTER + 26]).toBe(0);
    });

    it('lava burns what is painted over it', () => {
        const ground = flatGround(20);
        ground.block[CENTER] = blockNumber('lava');
        const brush = work(ground);
        for (let n = 0; n < 60; n += 1) brush.paint(CENTER, blockNumber('meadow'));
        expect(blocks[ground.block[CENTER]].name).toBe('meadow');
        ground.block[CENTER] = blockNumber('lava');
        while (blocks[ground.block[CENTER]].family === 'lava') brush.paint(CENTER, blockNumber('meadow'));
        expect(ground.block[CENTER]).toBe(ASH);
    });
});

describe('trees', () => {
    it('keep a distance, drown in deep water and burn on lava', async () => {
        const ground = flatGround(20);
        const trees = createTrees(models, ground, () => {});
        const props = await createProps(models, new MeshLambertMaterial(), trees);
        trees.plant(CENTER, 'oak');
        trees.plant(CENTER + 2, 'oak');
        trees.plant(CENTER + 60, 'spruce');
        expect(trees.placed).toHaveLength(2);
        ground.block[CENTER] = blockNumber('lava');
        ground.water[CENTER + 60] = 6;
        for (let n = 0; n < 120; n += 1) trees.update(1 / 60);
        expect(trees.placed).toHaveLength(1);
        expect(trees.placed[0]).toMatchObject({ kind: 'oak', isBurnt: true, fall: 0 });
        expect(props.draw()).toBe(true);
        expect(props.draw()).toBe(false);
        const shown = props.group.children.filter(({ visible }) => visible) as InstancedMesh[];
        expect(shown).toHaveLength(1);
        expect(shown[0].count).toBe(1);
        expect(shown[0].instanceMatrix.updateRanges).toEqual([{ start: 0, count: 16 }]);
        expect(props.group.children.every((node) => node instanceof Mesh)).toBe(true);
    });
});

describe('history', () => {
    it('brings back the ground, the trees and the recipe, and forgets the oldest states', () => {
        const ground = flatGround(20);
        const trees = createTrees(models, ground, () => {});
        const history = createHistory(ground, trees);
        expect(history.undo()).toBeNull();
        trees.plant(CENTER, 'oak');
        for (let n = 0; n < cooking.maxUndo + 3; n += 1) {
            ground.height[CENTER] = 20 + n;
            history.remember({ shape: n, recipe: recipes[0], log: null });
        }
        ground.height[CENTER] = 1;
        trees.replace([]);
        ground.dirty.fill(0);
        expect(history.undo()).toMatchObject({ shape: cooking.maxUndo + 2, recipe: recipes[0] });
        expect(ground.height[CENTER]).toBe(22 + cooking.maxUndo);
        expect(ground.dirty.every(Boolean)).toBe(true);
        expect(trees.placed).toMatchObject([{ kind: 'oak', fall: 0 }]);
        for (let n = 1; n < cooking.maxUndo; n += 1) history.undo();
        expect(history.isEmpty).toBe(true);
        expect(ground.height[CENTER]).toBe(23);
    });
});

describe('a stroke that changes nothing', () => {
    it('leaves the log, and the others stay', () => {
        const ground = flatGround(20);
        const trees = createTrees(models, ground, () => {});
        const history = createHistory(ground, trees);
        const before = { shape: 0, recipe: -1, seed: 0, strokes: [] };
        const log = { ...before, strokes: [{ brush: 3, size: 0, points: [[9, 9]] as [number, number][] }] };
        expect(history.withoutEmptyStroke(log)).toBe(log);
        history.remember({ shape: 0, recipe: null, log: before });
        expect(history.withoutEmptyStroke(log)).toBe(before);
        ground.height[CENTER] = 21;
        expect(history.withoutEmptyStroke(log)).toBe(log);
    });
});

describe('ticket', () => {
    it('counts blocks, water and trees, and describes the dish', () => {
        const ground = flatGround(20);
        for (let cell = 0; cell < CELLS; cell += 1) ground.block[cell] = cell % 4 ? blockNumber('meadow') : blockNumber('sand');
        const census = takeCensus(ground);
        expect(ticketRows(census, 0, 12)).toEqual([{ name: 'meadow', amount: '75%' }, { name: 'sand', amount: '25%' }, { name: 'trees and rocks', amount: '12' }]);
        expect(mainBlocks(census)).toBe('meadow 75%, sand 25%');
        expect(describeDish(census, 'Atoll', 12)).toEqual({ name: 'Garden-fresh atoll', note: 'Served with toasted sand, fresh grass and 12 hand-planted trees and rocks.' });
    });

    it('describes also an empty plate', () => {
        expect(describeDish(takeCensus(flatGround(20)), 'Mesa', 0)).toEqual({ name: 'Raw mesa', note: 'Served plain, for people who like to imagine the rest.' });
    });
});

describe('journey of the hologram', () => {
    const step = (journey: ReturnType<typeof createKitchenJourney>, isOpen: boolean, isKept = false, isPacked = false) => journey.update(1 / 60, { isOpen, isKept, isPacked }, false, 0.5, () => 100);

    it('first flies, then becomes solid, and goes back in the same way', () => {
        const journey = createKitchenJourney();
        for (let n = 0; n < 400 && !journey.isThere; n += 1) {
            step(journey, true);
            if (journey.solid > 0) expect(journey.way).toBe(1);
        }
        expect(journey.isThere).toBe(true);
        for (let n = 0; n < 200; n += 1) step(journey, false);
        expect([journey.way, journey.solid]).toEqual([0, 0]);
    });

    it('the hologram is as tall as the world from the start of the flight, so it does not jump over the plate', () => {
        const journey = createKitchenJourney();
        const sketch = new Object3D();
        const heights: number[] = [];
        for (let n = 0; n < 400 && !journey.isThere; n += 1) {
            step(journey, true);
            sketch.position.y = city.world.middle[1];
            journey.moveSketch(sketch);
            heights.push(sketch.scale.y);
        }
        const jumps = heights.slice(1).map((height, i) => Math.abs(height - heights[i]));
        expect(Math.max(...jumps)).toBeLessThan(0.02);
    });

    it('an ordered world is scanned into its miniature before it flies, and back only over the plate', () => {
        const journey = createKitchenJourney();
        for (let n = 0; n < 300; n += 1) step(journey, true);
        for (let n = 0; n < 300; n += 1) {
            step(journey, false, true, true);
            if (journey.way < 1) expect(journey.detail).toBe(0);
        }
        expect([journey.way, journey.solid, journey.detail]).toEqual([0, 1, 0]);
        for (let n = 0; n < 300; n += 1) {
            step(journey, true, true);
            if (journey.detail > 0) expect(journey.way).toBe(1);
        }
        expect(journey.isThere).toBe(true);
        for (let n = 0; n < 300; n += 1) step(journey, false, true, true);
        for (let n = 0; n < 300; n += 1) step(journey, false);
        expect(journey.solid).toBe(0);
    });

    it('a world that was not ordered disappears over the plate before the flight back', () => {
        const journey = createKitchenJourney();
        for (let n = 0; n < 400; n += 1) step(journey, true);
        for (let n = 0; n < 200; n += 1) {
            step(journey, false);
            if (journey.solid > 0) expect(journey.way).toBe(1);
        }
        expect(journey.way).toBe(0);
    });

    it('turns back in the middle without a jerk', () => {
        const journey = createKitchenJourney();
        const steps: number[] = [];
        for (let n = 0; n < 200; n += 1) {
            const before = soften(journey.way);
            step(journey, n < 50);
            steps.push(soften(journey.way) - before);
        }
        expect(journey.way).toBe(0);
        const jerks = steps.slice(1).map((now, i) => Math.abs(now - steps[i]));
        expect(Math.max(...jerks)).toBeLessThan(0.45 / 60);
    });

    it('with reduced motion it is there at once', () => {
        const journey = createKitchenJourney();
        journey.update(1 / 60, { isOpen: true, isKept: false, isPacked: false }, true, 0, () => 100);
        expect(journey.isThere).toBe(true);
    });
});
