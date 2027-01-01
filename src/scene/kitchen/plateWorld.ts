import { brushes } from '../../config/kitchen.ts';
import { STONE, isLava, toRgb, waters, blocks } from './blocks.ts';
import { createBrushes } from './brushes.ts';
import { adaptRecipe, writeSteps } from './cook.ts';
import type { Serving, Step } from './cook.ts';
import { createFalling } from './falling.ts';
import { NO_RIVER, SIZE, columnOf, createGround, rowOf } from './ground.ts';
import { heightsOf } from './heights.ts';
import { createRandom, mix } from './random.ts';
import { recipes } from './recipes.ts';
import { searchNow } from './riverSearch.ts';
import type { FindRivers, RiverAnswer } from './riverSearch.ts';
import type { RiverSteps } from './rivers.ts';
import { cos, sin } from './steadyMath.ts';
import { createTrees, propKinds } from './trees.ts';
import type { PropModels } from './trees.ts';
import { createWater } from './water.ts';
import { POINT_EVERY, luckOf, readBrush } from './worldLog.ts';
import type { Point, Stroke, WorldLog } from './worldLog.ts';

interface Deps {
    /** Heights of every shape, from 0 to 255. */
    heights: Uint8Array[];
    models: PropModels;
    /** Called with the cell where something hot meets water, snow or a tree. */
    onSteam?: (cell: number) => void;
    findRivers?: FindRivers;
}

/** Gives the next place of the brush, or null at the end of the stroke. */
type NextPoint = () => Point | null;

export type PlateWorld = ReturnType<typeof createPlateWorld>;

/** Length of a tick in seconds. It never changes, because the same log has to give the same world on every computer. */
export const TICK = 1 / 60;
const SETTLE_EVERY = 6;
/** A world that is still moving after this many ticks is taken as it is. */
const MOST_TICKS = 20_000;
/** Water of a recipe may stand this much higher than the river that runs out of it. */
const HIGHEST_STEP = 3;
const TREE_COLOR = toRgb('#8fbf4a');

/**
 * The world on the plate without its look: it cooks recipes and follows the brush. It works in equal ticks and has its own luck,
 * so the same log always gives the same world, also on the server.
 */
export function createPlateWorld({ heights, models, onSteam = () => {}, findRivers }: Deps) {
    const random = createRandom();
    const ground = createGround();
    const falling = createFalling(ground.surface, random.next);
    const water = createWater(ground, onSteam, random.next);
    const brush = createBrushes(ground, water, onSteam, random.next);
    const trees = createTrees(models, ground, onSteam, random.next);
    const search = findRivers ?? searchNow(ground);
    let steps: Step[] = [];
    let riverSteps: RiverSteps = [];
    let riverRate = 0;
    /** Cells with the still water of the rivers that run now. */
    let lakes: number[] = [];
    let rivers: RiverAnswer | null = null;
    let foundSteps: RiverSteps = [];
    let isHurrying = false;
    let settleTicks = 0;
    /** Luck of the last stroke and how many ticks ago it started, or null after a recipe. */
    let luck: number | null = null;
    let age = 0;
    let stroke: { made: Stroke; next: NextPoint; tick: number; from: Point; to: Point; nextTree: number } | null = null;

    function stop() {
        steps = [];
        riverSteps = [];
        lakes = [];
        rivers = null;
        stroke = null;
        settleTicks = 0;
        water.clear();
        falling.clear();
        brush.clear();
    }

    function colorOf(serving: Serving) {
        if (serving.type === 'water') return waters[ground.waterKind].usual;
        return serving.type === 'tree' ? TREE_COLOR : blocks[serving.block].top;
    }

    function land(serving: Serving, isPainting: boolean) {
        if (serving.type === 'tree') trees.plant(serving.cell, serving.kind);
        else if (serving.type === 'block') brush.land(serving.cell, serving.block, isPainting);
        else if (steps.length) water.splash(serving.cell, serving.volume);
        else water.run(serving.cell, serving.volume);
    }

    function digRivers({ height, bank, steps: found }: ReturnType<RiverAnswer['take']>) {
        for (let cell = 0; cell < height.length; cell += 1) {
            if (ground.height[cell] === height[cell]) continue;
            ground.height[cell] = height[cell];
            ground.mark(cell);
        }
        ground.bank.set(bank);
        foundSteps = found;
    }

    /** Lets the next part of the recipe fall. */
    function followRecipe() {
        const [first] = steps;
        if (!first) return;
        if (first.type === 'wait' || first.type === 'later') {
            if (falling.drops.length || water.hasSplashes) return;
            if (first.type === 'later') {
                steps = first.make().concat(steps.slice(1));
                return;
            }
            if (!rivers?.isReady && !isHurrying) return;
            if (rivers) digRivers(rivers.take());
            rivers = null;
            steps.shift();
            return;
        }
        const isBlock = first.type === 'block' && !isLava(first.block);
        const slow = first.type === 'block' ? 1 : 4;
        const count = Math.ceil(isBlock ? Math.max(60, Math.min(170, steps.length / 60)) : slow);
        const end = steps.slice(0, count).findIndex(({ type }) => type === 'later' || type === 'wait');
        for (const serving of steps.splice(0, end < 0 ? count : end)) {
            if (serving.type !== 'later' && serving.type !== 'wait') falling.add(serving, colorOf(serving), 70);
        }
    }

    function runRivers() {
        if (!riverSteps.length) return;
        for (const [cell, wanted, to] of riverSteps.splice(0, Math.ceil(riverRate * TICK))) {
            if (ground.water[cell] || isLava(ground.block[cell])) continue;
            if (wanted) water.fill(cell, wanted);
            else water.link(cell, to);
        }
        if (riverSteps.length) return;
        water.leak(lakes, HIGHEST_STEP);
        lakes = [];
    }

    /** A random cell at most this far from the middle, or -1 when it is out of the plate. */
    function cellNear(middle: number, radius: number) {
        const far = Math.sqrt(random.next()) * radius;
        const angle = random.next() * 2 * Math.PI;
        return ground.cellAt(Math.trunc(columnOf(middle) + cos(angle) * far), Math.trunc(rowOf(middle) + sin(angle) * far));
    }

    function pour(aim: number, radius: number, amount: number, block: number | null) {
        const count = Math.floor(amount) + Number(random.next() < amount % 1);
        for (let n = 0; n < count; n += 1) {
            const cell = cellNear(aim, radius * 0.25);
            if (cell < 0) continue;
            const serving: Serving = block === null ? { type: 'water', cell, volume: 300 } : { type: 'block', cell, block };
            falling.add(serving, colorOf(serving), 26);
        }
    }

    function plant(aim: number, kind: number) {
        const { size } = stroke!.made;
        stroke!.nextTree -= TICK;
        if (stroke!.nextTree > 0) return;
        stroke!.nextTree = brushes.plantEvery[size];
        const cell = cellNear(aim, size ? brushes.radius[size] : 0);
        if (cell >= 0) trees.plant(cell, propKinds[kind - 1]);
    }

    function paint(aim: number, radius: number, block: number) {
        brush.paintUnder(aim, radius, block);
        for (let n = 0; n < 3 && falling.drops.length < 200 && blocks[block].family !== 'rock'; n += 1) {
            const cell = cellNear(aim, radius);
            if (cell < 0 || ground.water[cell]) continue;
            const serving: Serving = { type: 'block', cell, block };
            falling.add(serving, colorOf(serving), 18, true);
        }
    }

    function applyBrush(aim: number, { brush: number, size }: Stroke) {
        const does = readBrush(number);
        const radius = brushes.radius[size];
        if (does.tool === 'clear') trees.clearAround(aim, radius);
        else if (does.tool === 'water') pour(aim, radius, brushes.pour.water![size], null);
        else if (does.tool === 'trees') plant(aim, does.kind);
        else if (does.tool === 'block' && does.pour) pour(aim, radius, does.pour[size], does.block);
        else if (does.tool === 'block') paint(aim, radius, does.block);
        else {
            brush.shape(aim, size, does.tool, TICK);
            trees.followGround(aim, radius);
        }
    }

    /** Moves the brush in a straight line from one point of the stroke to the next. */
    function moveBrush() {
        if (!stroke) return;
        const phase = stroke.tick % POINT_EVERY;
        if (phase === 0) {
            const point = stroke.next();
            if (!point) {
                stroke = null;
                return;
            }
            if (stroke.tick) stroke.made.points.push(point);
            stroke.from = stroke.to;
            stroke.to = point;
        }
        stroke.tick += 1;
        const { from, to, made } = stroke;
        const [x, z] = [0, 1].map((i) => Math.round(2 * (from[i] + ((to[i] - from[i]) * (phase + 1)) / POINT_EVERY)));
        applyBrush(z * SIZE + x, made);
    }

    const isMoving = () => Boolean(stroke || steps.length || riverSteps.length || falling.drops.length || water.hasSplashes || water.isRunning || trees.isFalling);

    function tick() {
        if (luck !== null) random.seed(mix(luck, age));
        age += 1;
        followRecipe();
        moveBrush();
        falling.update(TICK, land);
        runRivers();
        water.trickle(TICK);
        settleTicks = water.hasSplashes ? settleTicks + 1 : 0;
        if (settleTicks >= SETTLE_EVERY) {
            settleTicks = 0;
            water.settle(steps.length > 0);
        }
        trees.update(TICK);
    }

    /** Does at once everything that still has to happen. A stroke ends where it is, but its first point always counts. */
    function finish() {
        if (stroke?.tick === 0) tick();
        if (stroke) stroke.next = () => null;
        isHurrying = true;
        for (let n = 0; n < MOST_TICKS && isMoving(); n += 1) tick();
        isHurrying = false;
    }

    /** Puts a clean shape on the plate and starts to cook the recipe of the log. Returns the recipe as it fits the shape. */
    function start({ shape, recipe, seed }: Omit<WorldLog, 'strokes'>, waterKind = 0) {
        stop();
        ground.under = STONE;
        ground.waterKind = waterKind;
        ground.height.set(heightsOf(shape, { ground, heights }));
        ground.water.fill(0);
        ground.block.fill(0);
        ground.stream.fill(0);
        ground.bank.fill(NO_RIVER);
        ground.dirty.fill(1);
        trees.replace([]);
        luck = null;
        if (!recipes[recipe]) return null;
        random.seed(mix(seed, recipe, shape));
        const adapted = adaptRecipe(recipes[recipe], shape);
        steps = writeSteps(adapted, {
            ground,
            random: random.next,
            findRivers(wanted) {
                rivers = search(wanted);
                return () => foundSteps;
            },
            startRivers(found) {
                riverSteps = [...found];
                lakes = found.filter(([, depth]) => depth).map(([cell]) => cell);
                riverRate = Math.max(500, found.length / 5);
            },
        });
        return adapted.recipe;
    }

    /**
     * Starts a stroke on a world that does not move any more. `made.points` already has its first point, and the next ones come to it.
     * Every tick of it has its own luck, so a small change of the stroke does not move all the trees that come later.
     */
    function paintWith(log: WorldLog, made: Stroke, next: NextPoint) {
        finish();
        stop();
        luck = luckOf(log, made);
        age = 0;
        const [first] = made.points;
        let isFirst = true;
        stroke = {
            made, tick: 0, from: first, to: first, nextTree: 0,
            next: () => {
                if (!isFirst) return next();
                isFirst = false;
                return first;
            },
        };
    }

    return {
        ground,
        trees,
        falling,
        heights,
        tick,
        stop,
        start,
        finish,
        paintWith,

        /** Lets out the water that stands higher than what holds it. A world saved by an older version of the kitchen can have some. */
        drain() {
            water.leak(Array.from(ground.water.keys()), HIGHEST_STEP);
            finish();
        },

        /** Whether something still changes on the plate. */
        get isMoving() { return isMoving(); },

        get isCooking() { return steps.length > 0; },

        /** Whether the brush is still at work. */
        get isPainting() { return stroke !== null; },

        /** Makes the whole world from its log. It stops after every part, so the page can draw a frame. */
        * remake(log: WorldLog, waterKind?: number) {
            start(log, waterKind);
            for (let n = 0; n < MOST_TICKS && isMoving(); n += 1) {
                isHurrying = true;
                tick();
                isHurrying = false;
                yield;
            }
            for (const { points, ...rest } of log.strokes) {
                let at = 0;
                paintWith(log, { ...rest, points: [points[0]] }, () => points[at += 1] ?? null);
                for (let n = 0; n < MOST_TICKS && isMoving(); n += 1) {
                    tick();
                    yield;
                }
            }
        },
    };
}
