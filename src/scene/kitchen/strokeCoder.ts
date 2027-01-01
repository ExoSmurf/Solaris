import { brushes, plate } from '../../config/kitchen.ts';
import { GRIDS, countPieces, drawCurve } from './curves.ts';
import type { Curve } from './curves.ts';
import { TooLongError, createModel } from './rangeCoder.ts';
import type { Coder } from './rangeCoder.ts';
import { BRUSHES } from './worldLog.ts';
import type { Point, Stroke } from './worldLog.ts';

/** Places on one axis, from the oldest. */
type Way = number[];

const SIDE = plate.size / 2;
/** More points than in ten minutes of painting. A longer code is not ours. */
const MOST_POINTS = 12_000;
/** How often the pieces of a curve have each length. Long ones are the usual ones. */
const USUAL_PIECES = [1, 1, 2, 3, 4, 5, 6, 6, 5, 4, 3, 2];

/** Strokes written as curves. */
export interface Curves {
    /** Index in `GRIDS`. */
    grid: number;
    list: Curve[];
}

/** Goes on with a mix of the last speeds, from the newest. */
const keepSpeed = (...shares: number[]) => (way: Way) => {
    const end = way.length - 1;
    if (!end) return way[0];
    if (end < shares.length) return 2 * way[end] - way[end - 1];
    return shares.reduce((place, share, i) => place + share * (way[end - i] - way[end - i - 1]), way[end]);
};

/** Goes on along the straight line that fits the last places best. */
const followLine = (most: number) => (way: Way) => {
    const count = Math.min(most, way.length);
    const start = way.length - count;
    if (count < 2) return way[start];
    const middle = (count - 1) / 2;
    let sum = 0;
    let tilt = 0;
    let spread = 0;
    for (let i = 0; i < count; i += 1) {
        sum += way[start + i];
        tilt += (i - middle) * way[start + i];
        spread += (i - middle) * (i - middle);
    }
    return sum / count + (tilt / spread) * (count - middle);
};

/** Different ideas of where the brush goes next. For every hand and brush another one is right. */
const IDEAS = [
    (way: Way) => way[way.length - 1],
    keepSpeed(1), keepSpeed(0.5), keepSpeed(0.6, 0.3), keepSpeed(0.45, 0.3, 0.2, 0.05), keepSpeed(1.5, -0.5), keepSpeed(0.3, 0.4, 0.4, 0.2, -0.1, -0.2),
    followLine(4), followLine(6), followLine(9),
];
/** How sure every idea can be of itself, compared with its usual miss. */
const DOUBTS = [0.45, 1.04, 2.2];
const VOICES = IDEAS.length * DOUBTS.length;
/** Situations in which other ideas are right: the start, one axis that stands still, a move, and a brush that stands still. Each also after the other axis surprised. */
const SITUATIONS = 8;
const FIRST_MISS = 1.5;
const LEAST_MISS = 0.12;
const MOST_MISS = 30;
/** Part of the trust that is always shared equally, so an idea can come back. */
const FORGET = 0.01;
/** How much of its old misses an idea remembers. */
const MEMORY = 0.95;

/** Chance of a place this far from the guess. It gets smaller slowly, so a surprise does not cost much. */
function bell(far: number, width: number) {
    const a = 1 + (far * far) / (width * width);
    return 1 / (width * a * a);
}

/**
 * Writes or reads the places of the brush. Many ideas vote for the next place, and the ones that were right get more votes.
 * It uses only plain arithmetic, so every browser reads the same numbers.
 */
function createHand(coder: Coder) {
    const trust = Array.from({ length: SITUATIONS }, () => new Float64Array(VOICES).fill(1 / VOICES));
    const misses = [0, 1].map(() => new Float64Array(IDEAS.length).fill(1.5));
    const guesses = new Float64Array(IDEAS.length);
    const widths = new Float64Array(VOICES);
    const sums = new Float64Array(VOICES);
    const chances = new Float64Array(SIDE);
    const own = new Float64Array(SIDE);

    /** Adds up the votes of all ideas. */
    function vote(way: Way, votes: Float64Array, miss: Float64Array) {
        chances.fill(0);
        for (let idea = 0; idea < IDEAS.length; idea += 1) {
            const guess = Math.max(0, Math.min(SIDE - 1, IDEAS[idea](way)));
            guesses[idea] = guess;
            for (let doubt = 0; doubt < DOUBTS.length; doubt += 1) {
                const voice = idea * DOUBTS.length + doubt;
                const width = Math.max(LEAST_MISS, miss[idea] * DOUBTS[doubt]);
                let sum = 0;
                for (let place = 0; place < SIDE; place += 1) {
                    own[place] = bell(place - guess, width);
                    sum += own[place];
                }
                const weight = votes[voice] / sum;
                for (let place = 0; place < SIDE; place += 1) chances[place] += weight * own[place];
                widths[voice] = width;
                sums[voice] = sum;
            }
        }
    }

    function learn(place: number, votes: Float64Array, miss: Float64Array) {
        let total = 0;
        for (let voice = 0; voice < VOICES; voice += 1) {
            votes[voice] *= bell(place - guesses[Math.floor(voice / DOUBTS.length)], widths[voice]) / sums[voice] + 1e-5;
            total += votes[voice];
        }
        for (let voice = 0; voice < VOICES; voice += 1) votes[voice] = (votes[voice] / total) * (1 - FORGET) + FORGET / VOICES;
        for (let idea = 0; idea < IDEAS.length; idea += 1) {
            miss[idea] = miss[idea] * MEMORY + Math.min(MOST_MISS, Math.abs(place - guesses[idea])) * (1 - MEMORY);
        }
    }

    const isStill = (way: Way) => way[way.length - 1] === way[way.length - 2];

    return (count: number, first: Point, given?: Point[]) => {
        const ways: [Way, Way] = [[first[0]], [first[1]]];
        for (let i = 1; i < count; i += 1) {
            const [stillX, stillZ] = ways.map(isStill);
            let surprise = 0;
            for (const axis of [0, 1]) {
                const situation = i < 2 ? 0 : stillX && stillZ ? 3 : (axis ? stillZ : stillX) ? 1 : 2;
                const votes = trust[situation * 2 + surprise];
                vote(ways[axis], votes, misses[axis]);
                const place = coder.expect(chances, given?.[i][axis] ?? 0);
                learn(place, votes, misses[axis]);
                surprise = Number(Math.abs(place - guesses[1]) > FIRST_MISS);
                ways[axis].push(place);
            }
        }
        return ways[0].map((x, i): Point => [x, ways[1][i]]);
    };
}

/** Writes or reads how many points a stroke has: first about how big the number is, and then the rest of it. */
function createCount(coder: Coder) {
    const sizes = createModel([1, 1, 2, 4, 12, 20, 8, 2, 1, 1, 1, 1, 1, 1]);
    return (value: number) => {
        const size = coder.learn(sizes, 31 - Math.clz32(value));
        return 2 ** size + coder.pick(2 ** size, value - 2 ** size);
    };
}

/** Writes or reads the brush and the start of a stroke. People often take the same brush again and start near the end of the last stroke. */
function createStart(coder: Coder) {
    const used = createModel(Array.from({ length: BRUSHES }, (_, i) => (i < 5 ? 6 : 1)));
    const sizes = createModel(brushes.sizes.map(() => 8));
    const isSameBrush = createModel([8, 8]);
    const isSameSize = [createModel([8, 8]), createModel([4, 20])];
    const reach = [10, 10];
    const chances = new Float64Array(SIDE);

    return (last: Stroke | undefined, stroke?: Stroke) => {
        const keepsBrush = last !== undefined && coder.learn(isSameBrush, Number(stroke?.brush === last.brush)) === 1;
        const brush = keepsBrush ? last.brush : coder.learn(used, stroke?.brush ?? 0);
        const keepsSize = last !== undefined && coder.learn(isSameSize[Number(keepsBrush)], Number(stroke?.size === last.size)) === 1;
        const size = keepsSize ? last.size : coder.learn(sizes, stroke?.size ?? 0);
        const end = last?.points.at(-1);
        const first = [0, 1].map((axis) => {
            const value = stroke?.points[0][axis] ?? 0;
            if (!end) return coder.pick(SIDE, value);
            let sum = 0;
            for (let place = 0; place < SIDE; place += 1) {
                chances[place] = bell(place - end[axis], reach[axis]);
                sum += chances[place];
            }
            for (let place = 0; place < SIDE; place += 1) chances[place] = (0.7 * chances[place]) / sum + 0.3 / SIDE;
            const place = coder.expect(chances, value);
            reach[axis] = Math.max(1, reach[axis] * 0.7 + Math.abs(place - end[axis]) * 0.3);
            return place;
        }) as Point;
        return { brush, size, first };
    };
}

/** Writes or reads the points of one stroke that has `count` of them. */
type CodePoints = (start: { brush: number; size: number; first: Point; count: number }, index: number) => Point[];

/** Writes or reads all strokes, with their points coded by `codePoints`. Throws `TooLongError` when there are too many of them for a link. */
function codeStrokes(coder: Coder, given: Stroke[] | undefined, codePoints: CodePoints) {
    const strokes: Stroke[] = [];
    const codeStart = createStart(coder);
    const codeCount = createCount(coder);
    const isMore = createModel([1, 20]);
    let total = 0;
    let goesOn = coder.pick(2, Number(given !== undefined && given.length > 0));
    while (goesOn) {
        const stroke = given?.[strokes.length];
        const { brush, size, first } = codeStart(strokes.at(-1), stroke);
        const count = codeCount(Math.min(MOST_POINTS + 1, stroke?.points.length ?? 1));
        total += count;
        if (total > MOST_POINTS) throw new TooLongError('The world has too many strokes for a link.');
        strokes.push({ brush, size, points: codePoints({ brush, size, first, count }, strokes.length) });
        goesOn = coder.learn(isMore, Number(given !== undefined && strokes.length < given.length));
    }
    return strokes;
}

/** Writes or reads every point of the strokes. */
export function codeExactly(coder: Coder, given?: Stroke[]) {
    const codePoints = createHand(coder);
    return codeStrokes(coder, given, ({ first, count }, i) => codePoints(count, first, given?.[i].points));
}

/** Writes or reads the strokes as curves. Both give the strokes as they come out of the link. */
export function codeCurves(coder: Coder, given?: Stroke[], curves?: Curves) {
    const codeKnots = createHand(coder);
    const pieces = createModel(USUAL_PIECES);
    const size = GRIDS[coder.pick(GRIDS.length, curves?.grid ?? 0)];
    return codeStrokes(coder, given, ({ first, count }, i) => {
        if (count < 2) return [first];
        const curve = curves?.list[i];
        const piece = coder.learn(pieces, curve?.piece ?? 0);
        const near = first.map((place) => Math.round(place / size)) as Point;
        const [, ...knots] = codeKnots(countPieces(count, piece) + 1, near, curve?.knots);
        return drawCurve([first, ...knots], size, count);
    });
}
