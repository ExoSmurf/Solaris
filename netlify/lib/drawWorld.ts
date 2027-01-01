import { blocks, isLava, toRgb, waters } from '../../src/scene/kitchen/blocks.ts';
import type { Rgb } from '../../src/scene/kitchen/blocks.ts';
import { CELLS, HALF, SIZE, columnOf, hash, rowOf } from '../../src/scene/kitchen/ground.ts';
import type { Ground } from '../../src/scene/kitchen/ground.ts';
import type { Prop, PropModels } from '../../src/scene/kitchen/trees.ts';
import type { Picture } from './png.ts';

const WIDTH = 1200;
const HEIGHT = 630;
/** The picture is drawn bigger and then made smaller, so its edges are smooth. */
const DETAIL = 2;
const W = WIDTH * DETAIL;
const H = HEIGHT * DETAIL;
/** How much of a block is left when one looks at the world from above and from the side. */
const FROM_ABOVE = 0.5;
const FROM_SIDE = 0.86;
/** Blocks of the side of the plate that are seen under the world, and of the sky over it. */
const MARGIN = 14;
const BIGGEST_BLOCK = W / 500;
const RIM_HEIGHT = 4;
const SUN_SLOPE = 1.1;
const SKY = [12, 10, 22];
const RIM = toRgb('#7c3aed');
const RIM_SIDE = toRgb('#43217f');
const WARNING = toRgb('#ffc53d');
const INK = toRgb('#1a1408');
const SIGN = ['.......##.......', '......####......', '......####......', '.....##xx##.....', '.....##xx##.....', '....###xx###....', '....###xx###....', '...####xx####...', '...####xx####...', '..############..', '..#####xx#####..', '.######xx######.', '################'];
const SIGN_PIXEL = 8 * DETAIL;

/** Brightness that the screen expects for a linear one from 0 to 1. */
const SCREEN = Uint8Array.from({ length: 1025 }, (_, i) => Math.round(255 * (i / 1024) ** (1 / 2.2)));

interface World {
    ground: Ground;
    trees: readonly Prop[];
    models: PropModels;
}

function createCanvas() {
    const colors = new Uint8Array(W * H * 3);
    for (let i = 0; i < colors.length; i += 1) colors[i] = SKY[i % 3];
    /** Row of the plate that is seen in every pixel. A bigger one is closer. */
    const near = new Float32Array(W * H).fill(-1);

    return {
        colors,
        near,
        put(x: number, y: number, row: number, color: Rgb, light: number) {
            const at = y * W + x;
            near[at] = row;
            for (let k = 0; k < 3; k += 1) colors[at * 3 + k] = SCREEN[Math.min(1024, Math.round(color[k] * light * 1024))];
        },
    };
}

type Canvas = ReturnType<typeof createCanvas>;

/** Size of a block and the place of the plate with which the whole world fits in the picture, with its highest mountain. */
function findView({ isPlate, surface }: Ground) {
    let top = -HALF * FROM_ABOVE;
    for (let cell = 0; cell < CELLS; cell += 1) {
        if (isPlate[cell]) top = Math.min(top, (rowOf(cell) - HALF) * FROM_ABOVE - surface(cell) * FROM_SIDE);
    }
    const bottom = HALF * FROM_ABOVE + MARGIN;
    const size = Math.min(BIGGEST_BLOCK, H / (bottom - top + MARGIN));
    return { size, deep: size * FROM_ABOVE, tall: size * FROM_SIDE, middle: H - bottom * size };
}

type View = ReturnType<typeof findView>;

/** Cells in the shadow of the land or of a tree. The sun shines from the left. */
function findShadows({ ground: { isPlate, surface }, trees, models }: World) {
    const isDark = new Uint8Array(CELLS);
    for (let row = 0; row < SIZE; row += 1) {
        let shadow = 0;
        for (let cell = row * SIZE; cell < (row + 1) * SIZE; cell += 1) {
            const top = isPlate[cell] ? surface(cell) : 0;
            shadow = Math.max(0, shadow - SUN_SLOPE);
            if (top < shadow - 1) isDark[cell] = 1;
            else shadow = Math.max(shadow, top);
        }
    }
    for (const { kind, model, cell } of trees) {
        const radius = models[kind][model].size[0] * 0.4;
        for (let v = -Math.floor(radius); v <= radius; v += 1) {
            for (let u = -Math.floor(radius); u <= radius; u += 1) {
                const x = columnOf(cell) + u + Math.round(radius * 0.8);
                if (u * u + v * v <= radius * radius && x < SIZE) isDark[(rowOf(cell) + v) * SIZE + x] = 1;
            }
        }
    }
    return isDark;
}

function colorsAt({ water, stream, block, waterKind, isPlate }: Ground, cell: number): { top: Rgb; side: Rgb; isWet: boolean } {
    if (!isPlate[cell]) return { top: RIM, side: RIM_SIDE, isWet: false };
    const { shore, usual, deep } = waters[waterKind];
    const mix = (a: Rgb, b: Rgb, part: number) => a.map((value, k) => value + (b[k] - value) * part) as Rgb;
    if (stream[cell] || water[cell]) {
        const depth = stream[cell] ? 0.2 : Math.min(1, (water[cell] - 1) / 9);
        const top = depth < 0.4 ? mix(shore, usual, depth * 2.5) : mix(usual, deep, (depth - 0.4) * 1.1);
        return { top, side: top, isWet: true };
    }
    return { ...blocks[block[cell]], isWet: false };
}

/** Goes through every column of the picture from the front to the back. What is already drawn hides what is behind it. */
function drawGround(canvas: Canvas, world: World, { size, deep, tall, middle }: View) {
    const { ground } = world;
    const { isPlate, surface, block } = ground;
    const isDark = findShadows(world);
    for (let x = 0; x < W; x += 1) {
        const across = (x - W / 2) / size;
        const column = Math.floor(across + HALF);
        if (column < 1 || column >= SIZE) continue;
        let drawn = H;
        for (let row = SIZE - 1; row >= 0; row -= 1) {
            if (Math.hypot(across, row - HALF) > HALF - 0.5) continue;
            const cell = row * SIZE + column;
            const height = isPlate[cell] ? surface(cell) : RIM_HEIGHT;
            const back = Math.round(middle + (row - HALF) * deep - height * tall);
            if (back >= drawn) continue;
            const edge = Math.round(back + deep);
            const { top, side, isWet } = colorsAt(ground, cell);
            const isHot = isPlate[cell] && !isWet && isLava(block[cell]);
            let light = isDark[cell] ? 0.5 : 1;
            if (isHot) light = 1.5;
            else if (isPlate[cell] && !isWet) light *= (0.86 + hash(column, 1, row) * 0.24) * (surface(cell) > surface(cell - 1) ? 1.1 : 1);
            for (let y = Math.max(0, back); y < drawn; y += 1) canvas.put(x, y, row, y < edge ? top : side, y < edge ? light : light * 0.62);
            drawn = Math.max(0, back);
        }
    }
}

function drawTrees(canvas: Canvas, { ground, trees, models }: World, view: View) {
    const wide = Math.ceil(view.size);
    const high = Math.ceil(view.deep + view.tall);
    for (const { kind, model, cell, turn, isBurnt } of trees) {
        const { blocks: list, colors, middle, sink, size } = models[kind][model];
        const paints = colors.map(toRgb);
        for (let i = 0; i < list.length; i += 5) {
            let [u, v] = [list[i] - middle[0], list[i + 2] - middle[1]];
            for (let n = 0; n < turn; n += 1) [u, v] = [v, -u];
            const row = rowOf(cell) + v;
            const left = Math.round(W / 2 + (columnOf(cell) - HALF + u) * view.size);
            const back = Math.round(view.middle + (row - HALF) * view.deep - (ground.height[cell] + list[i + 1] - sink + 1) * view.tall);
            const light = (0.62 + (0.5 * list[i + 1]) / size[1]) * (isBurnt ? 0.15 : 1) * (u < 0 ? 1.1 : 0.9);
            for (let y = Math.max(0, back); y < Math.min(H, back + high); y += 1) {
                for (let x = Math.max(0, left); x < Math.min(W, left + wide); x += 1) {
                    if (canvas.near[y * W + x] <= row + 1) canvas.put(x, y, row + 1, paints[list[i + 3]], y < back + view.deep ? light * 1.15 : light * 0.8);
                }
            }
        }
    }
}

/** A warning sign in the corner, for a world that was simplified. */
function drawWarning(canvas: Canvas) {
    const place = 30 * DETAIL;
    SIGN.forEach((line, v) => [...line].forEach((letter, u) => {
        if (letter === '.') return;
        for (let i = 0; i < SIGN_PIXEL * SIGN_PIXEL; i += 1) {
            canvas.put(place + u * SIGN_PIXEL + (i % SIGN_PIXEL), place + v * SIGN_PIXEL + Math.floor(i / SIGN_PIXEL), SIZE, letter === 'x' ? INK : WARNING, 1);
        }
    }));
}

function shrink(big: Uint8Array, step: number): Picture {
    const colors = new Uint8Array(WIDTH * HEIGHT * 3);
    for (let i = 0; i < colors.length; i += 1) {
        const pixel = Math.floor(i / 3);
        const at = (Math.floor(pixel / WIDTH) * DETAIL * W + (pixel % WIDTH) * DETAIL) * 3 + (i % 3);
        const mean = (big[at] + big[at + 3] + big[at + W * 3] + big[at + W * 3 + 3]) / 4;
        colors[i] = Math.min(255, Math.round(mean / step) * step);
    }
    return { width: WIDTH, height: HEIGHT, colors };
}

/**
 * Draws the world on the plate for the card of its link. It needs no graphics card, so it works on a server.
 * @returns a function that gives the picture with colors in steps of this size: bigger steps make a smaller file
 */
export function drawWorld(world: World, isSimple: boolean) {
    const canvas = createCanvas();
    const view = findView(world.ground);
    drawGround(canvas, world, view);
    drawTrees(canvas, world, view);
    if (isSimple) drawWarning(canvas);
    return (step: number) => shrink(canvas.colors, step);
}
