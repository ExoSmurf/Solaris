import { plate } from '../../config/kitchen.ts';
import { readBrush } from './worldLog.ts';
import type { Point, Stroke } from './worldLog.ts';

/** How many points of a stroke one piece of the curve can replace. */
export const PIECES = [1, 2, 3, 4, 5, 6, 8, 11, 15, 20, 30, 60];
/** Distances between the places where a knot can be. */
export const GRIDS = [1, 2];

/** A stroke written as a few knots, with a smooth curve between them. The first knot is the exact start, and the others are counted in steps of the grid. */
export interface Curve {
    /** Index in `PIECES`. */
    piece: number;
    knots: Point[];
}

/** The four knots that decide about one point, and how much each of them does. */
interface Pull {
    start: number;
    weights: number[];
}

const FARTHEST = plate.size / 2 - 1;
/** How much worse a wrong place is for brushes that change the ground than for the ones that only paint, and for every size. */
const WEIGHT = { shaping: 1, painting: 0.3, sizes: [0.6, 1, 1.5] };
/** Least cost of a knot in bits. */
const KNOT_BITS = 1.6;

/** How many pieces a curve with this many points has. */
export const countPieces = (points: number, piece: number) => Math.max(1, Math.round((points - 1) / PIECES[piece]));

/** A smooth curve through all the knots (Catmull-Rom). Before the first knot and after the last one it goes straight on. */
function pullsOf(points: number, pieces: number): Pull[] {
    return Array.from({ length: points }, (_, i) => {
        const way = (i * pieces) / (points - 1);
        const from = Math.min(pieces - 1, Math.floor(way));
        const t = way - from;
        const parts = [
            (-t + 2 * t * t - t * t * t) / 2,
            (2 - 5 * t * t + 3 * t * t * t) / 2,
            (t + 4 * t * t - 3 * t * t * t) / 2,
            (-t * t + t * t * t) / 2,
        ];
        const start = Math.max(0, Math.min(from - 1, pieces - 3));
        const weights = new Array<number>(Math.min(4, pieces + 1)).fill(0);
        parts.forEach((part, k) => {
            const knot = from - 1 + k;
            if (knot < 0) {
                weights[0] += 2 * part;
                weights[1] -= part;
            } else if (knot > pieces) {
                weights[pieces - start] += 2 * part;
                weights[pieces - 1 - start] -= part;
            } else {
                weights[knot - start] += part;
            }
        });
        return { start, weights };
    });
}

const placeAt = ({ start, weights }: Pull, knots: number[]) => weights.reduce((sum, weight, k) => sum + weight * knots[start + k], 0);

/** Makes all points of the stroke again from its knots. */
export function drawCurve(knots: Point[], grid: number, points: number): Point[] {
    if (points < 2) return [knots[0]];
    const pulls = pullsOf(points, knots.length - 1);
    const ways = [0, 1].map((axis) => knots.map((knot, i) => (i ? knot[axis] * grid : knot[axis])));
    return pulls.map((pull) => ways.map((way) => Math.max(0, Math.min(FARTHEST, Math.floor(placeAt(pull, way) + 0.5)))) as Point);
}

/** The best places of all knots but the first one, with least squares. Only near knots meet in one point, so the table has just a narrow band. */
function solveKnots(way: number[], pulls: Pull[], pieces: number) {
    const band = Array.from({ length: pieces + 1 }, () => [1e-4, 0, 0, 0]);
    const right = new Float64Array(pieces + 1);
    pulls.forEach(({ start, weights }, i) => {
        const left = way[i] - (start === 0 ? weights[0] * way[0] : 0);
        for (let a = 0; a < weights.length; a += 1) {
            if (start + a === 0) continue;
            right[start + a] += weights[a] * left;
            for (let b = a; b < weights.length; b += 1) band[start + a][b - a] += weights[a] * weights[b];
        }
    });
    for (let a = 1; a <= pieces; a += 1) {
        for (let b = 1; b < 4 && a + b <= pieces; b += 1) {
            const share = band[a][b] / band[a][0];
            for (let c = b; c < 4; c += 1) band[a + b][c - b] -= share * band[a][c];
            right[a + b] -= share * right[a];
        }
    }
    const knots = [way[0]];
    for (let a = pieces; a > 0; a -= 1) {
        let sum = right[a];
        for (let b = 1; b < 4 && a + b <= pieces; b += 1) sum -= band[a][b] * knots[a + b];
        knots[a] = sum / band[a][0];
    }
    return knots;
}

/** About how many bits the knot takes: the more it turns away from a straight way, the more. */
function bitsOf(knots: number[], i: number) {
    if (i < 1 || i >= knots.length) return 0;
    const guess = i > 1 ? 2 * knots[i - 1] - knots[i - 2] : knots[0];
    return KNOT_BITS + 2 * Math.log2(1 + Math.abs(knots[i] - guess));
}

/** Knots on the grid for one axis. It moves them one by one as long as that makes the curve closer or its code shorter. */
function fitAxis(way: number[], pulls: Pull[], pieces: number, grid: number, weight: number, thrift: number) {
    const most = Math.floor(FARTHEST / grid);
    const knots = solveKnots(way, pulls, pieces).map((knot, i) => (i ? Math.max(0, Math.min(most, Math.round(knot / grid))) : knot / grid));
    const misses = pulls.map((pull, i) => placeAt(pull, knots) * grid - way[i]);
    const touched: [point: number, weight: number][][] = knots.map(() => []);
    pulls.forEach(({ start, weights }, i) => weights.forEach((share, k) => touched[start + k].push([i, share * grid])));
    const bitsAround = (i: number) => bitsOf(knots, i) + bitsOf(knots, i + 1) + bitsOf(knots, i + 2);

    for (let round = 0, isMoved = true; round < 3 && isMoved; round += 1) {
        isMoved = false;
        for (let i = 1; i <= pieces; i += 1) {
            for (const step of [-1, 1]) {
                if (knots[i] + step < 0 || knots[i] + step > most) continue;
                let worse = 0;
                for (const [point, share] of touched[i]) worse += share * step * (2 * misses[point] + share * step);
                const before = bitsAround(i);
                knots[i] += step;
                if (weight * worse + thrift * (bitsAround(i) - before) < -1e-9) {
                    for (const [point, share] of touched[i]) misses[point] += share * step;
                    isMoved = true;
                } else {
                    knots[i] -= step;
                }
            }
        }
    }
    const error = misses.reduce((sum, miss) => sum + miss * miss, 0);
    return { knots, cost: weight * error + thrift * knots.reduce((sum, _, i) => sum + bitsOf(knots, i), 0) };
}

/**
 * Finds the curve for a stroke.
 * @param thrift - how much worse the curve may get to save one bit: 0 is the most exact
 */
export function fitCurve({ brush, size, points }: Stroke, grid: number, thrift: number): Curve {
    const best = { piece: 0, knots: [points[0]], cost: Infinity };
    if (points.length < 2) return best;
    const isShaping = ['raise', 'dig'].includes(readBrush(brush).tool);
    const weight = (isShaping ? WEIGHT.shaping : WEIGHT.painting) * WEIGHT.sizes[size];
    const tried = new Set<number>();
    for (let piece = 0; piece < PIECES.length; piece += 1) {
        const pieces = countPieces(points.length, piece);
        if (tried.has(pieces)) continue;
        tried.add(pieces);
        const pulls = pullsOf(points.length, pieces);
        const [x, z] = [0, 1].map((axis) => fitAxis(points.map((point) => point[axis]), pulls, pieces, grid, weight, thrift));
        if (x.cost + z.cost >= best.cost) continue;
        best.cost = x.cost + z.cost;
        best.piece = piece;
        best.knots = x.knots.map((knot, i): Point => (i ? [knot, z.knots[i]] : points[0]));
    }
    return { piece: best.piece, knots: best.knots };
}
