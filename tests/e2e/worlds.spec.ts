import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, test } from '@playwright/test';
import { shapes } from '../../src/config/kitchen.ts';
import { GRIDS, fitCurve } from '../../src/scene/kitchen/curves.ts';
import { CELLS } from '../../src/scene/kitchen/ground.ts';
import { readHeights } from '../../src/scene/kitchen/heights.ts';
import { createPlateWorld } from '../../src/scene/kitchen/plateWorld.ts';
import type { PlateWorld } from '../../src/scene/kitchen/plateWorld.ts';
import { mix } from '../../src/scene/kitchen/random.ts';
import { recipes } from '../../src/scene/kitchen/recipes.ts';
import { CHECKS, readWorld, writeWorld } from '../../src/scene/kitchen/worldCode.ts';
import { openLink, packLink } from '../../src/scene/kitchen/worldLink.ts';
import { brushNumber } from '../../src/scene/kitchen/worldLog.ts';
import type { Point, Stroke, WorldLog } from '../../src/scene/kitchen/worldLog.ts';

type HeightsModule = typeof import('../../src/scene/kitchen/heights.ts');
type PlateWorldModule = typeof import('../../src/scene/kitchen/plateWorld.ts');
type WorldLinkModule = typeof import('../../src/scene/kitchen/worldLink.ts');

interface WorldCase {
    name: string;
    code: string;
    expectedType: 'strokes' | 'curves' | 'squares';
}

interface WorldDigest {
    meta: string;
    waterKind: string;
    under: string;
    height: string;
    water: string;
    block: string;
    stream: string;
    bank: string;
    next: string;
    trees: string;
}

const BLANK_PAGE = '/__worlds__';
const OLD_CODE = 'IHdKD-fxjSUxV47RtrDeAhBePciG8m8XzJkLyVbPQBYWYjVt8HiKT8fXOGNmJTvxRhzkkMo-oKB-TBC8VHeH8tDOghvObDmWdZhArZFQ';
const DIGEST_FIELDS = ['meta', 'waterKind', 'under', 'height', 'water', 'block', 'stream', 'bank', 'next', 'trees'] as const;

const readKitchenFile = (name: string) => readFileSync(new URL(`../../public/kitchen/${name}`, import.meta.url));
const nodeFiles = {
    heights: readHeights(gunzipSync(readKitchenFile('shapes.dat'))),
    models: JSON.parse(readKitchenFile('props.json').toString()),
};

function line([x0, z0]: Point, [x1, z1]: Point, count: number, bend = 0): Point[] {
    return Array.from({ length: count }, (_, i) => {
        const t = i / (count - 1);
        return [Math.round(x0 + (x1 - x0) * t), Math.round(z0 + (z1 - z0) * t + Math.sin(t * Math.PI) * bend)];
    });
}

function worldCheck({ ground, trees }: PlateWorld) {
    const { height, water, block, stream } = ground;
    let sum = 0;
    for (let cell = 0; cell < CELLS; cell += 1) {
        sum = Math.imul(sum ^ (height[cell] + water[cell] * 512 + block[cell] * 262144 + stream[cell]), 16777619);
    }
    for (const { cell, model, turn } of trees.placed) {
        sum = Math.imul(sum ^ (cell * 32 + model * 4 + turn), 16777619);
    }
    return mix(sum) % CHECKS;
}

async function digestWorld(plate: PlateWorld, opened: { shape: number; accuracy: string; recipe: { name: string } | null }): Promise<WorldDigest> {
    const encoder = new TextEncoder();
    const digestBytes = async (bytes: Uint8Array<ArrayBuffer>) => {
        const hash = await globalThis.crypto.subtle.digest('SHA-256', bytes);
        return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
    };
    const digestArray = (view: Int16Array | Uint8Array | Int32Array) => {
        const copy = new Uint8Array(view.byteLength);
        copy.set(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
        return digestBytes(copy);
    };
    const digestText = (text: string) => digestBytes(encoder.encode(text));
    const trees = plate.trees.placed.map(({ kind, model, cell, y, fall, speed, turn, isBurnt }) => [kind, model, cell, y, fall, speed, turn, isBurnt]);
    return {
        meta: await digestText(JSON.stringify([opened.shape, opened.accuracy, opened.recipe?.name ?? null])),
        waterKind: await digestText(String(plate.ground.waterKind)),
        under: await digestText(String(plate.ground.under)),
        height: await digestArray(plate.ground.height),
        water: await digestArray(plate.ground.water),
        block: await digestArray(plate.ground.block),
        stream: await digestArray(plate.ground.stream),
        bank: await digestArray(plate.ground.bank),
        next: await digestArray(plate.ground.next),
        trees: await digestText(JSON.stringify(trees)),
    };
}

async function buildWorldCases(): Promise<WorldCase[]> {
    const cases: WorldCase[] = [];
    for (let index = 0; index < recipes.length; index += 1) {
        const recipe = recipes[index];
        const shape = shapes.findIndex((known) => known.name === recipe.shape);
        const log: WorldLog = { shape, recipe: index, seed: index, strokes: [] };
        const plate = createPlateWorld(nodeFiles);
        for (const _ of plate.remake(log)) {
            void _;
        }
        const packed = await packLink(plate, { shape, log }, nodeFiles);
        cases.push({ name: `recipe:${recipe.name}`, code: packed.code, expectedType: 'strokes' });
    }

    cases.push({ name: 'exact-old-code', code: OLD_CODE, expectedType: 'strokes' });

    const strokes: Stroke[] = [
        { brush: brushNumber('clear', 0), size: 2, points: line([138, 138], [168, 118], 16) },
        { brush: brushNumber('raise', 0), size: 1, points: line([148, 143], [163, 128], 24) },
        { brush: brushNumber('dig', 0), size: 1, points: line([130, 150], [145, 165], 20) },
        { brush: brushNumber('snow', 0), size: 1, points: line([85, 105], [130, 108], 26, 14) },
        { brush: brushNumber('lava', 0), size: 1, points: line([102, 103], [115, 105], 20) },
        { brush: brushNumber('water', 0), size: 1, points: line([100, 118], [123, 133], 20) },
        { brush: brushNumber('smooth', 0), size: 2, points: line([60, 80], [90, 90], 20) },
        { brush: brushNumber('sand', 1), size: 1, points: line([53, 133], [88, 168], 20) },
        { brush: brushNumber('trees', 2), size: 1, points: line([63, 133], [93, 155], 24) },
    ];
    const cherryIndex = recipes.findIndex((recipe) => recipe.name === 'Cherry season');
    const cherryShape = shapes.findIndex((known) => known.name === recipes[cherryIndex].shape);
    const exactLog: WorldLog = { shape: cherryShape, recipe: cherryIndex, seed: 77, strokes };
    const exactPlate = createPlateWorld(nodeFiles);
    for (const _ of exactPlate.remake(exactLog, 2)) {
        void _;
    }
    const exactPacked = await packLink(exactPlate, { shape: cherryShape, log: exactLog }, nodeFiles);
    cases.push({ name: 'exact-strokes-acid', code: exactPacked.code, expectedType: 'strokes' });

    const curves = { grid: 0, list: strokes.map((stroke) => fitCurve(stroke, GRIDS[0], 0.25)) };
    const unsignedCurves = writeWorld({ type: 'curves', log: exactLog, waterKind: 4, isExact: false, check: 0, curves })!;
    const curvesPlate = createPlateWorld(nodeFiles);
    await openLink(curvesPlate, unsignedCurves);
    const curvesCode = writeWorld({ type: 'curves', log: exactLog, waterKind: 4, isExact: false, check: worldCheck(curvesPlate), curves })!;
    cases.push({ name: 'curves-strokes', code: curvesCode, expectedType: 'curves' });

    const roofIndex = recipes.findIndex((recipe) => recipe.name === 'Roof of the world');
    const roofShape = shapes.findIndex((known) => known.name === recipes[roofIndex].shape);
    const roofPlate = createPlateWorld(nodeFiles);
    for (const _ of roofPlate.remake({ shape: roofShape, recipe: roofIndex, seed: 5, strokes: [] })) {
        void _;
    }
    const squaresPacked = await packLink(roofPlate, { shape: roofShape, log: null }, nodeFiles);
    cases.push({ name: 'squares-river', code: squaresPacked.code, expectedType: 'squares' });

    return cases;
}

test('world link codes rebuild identically in the browser and Node', async ({ page }) => {
    const cases = await buildWorldCases();
    const expected = new Map<string, WorldDigest>();

    for (const worldCase of cases) {
        const decoded = readWorld(worldCase.code);
        expect(decoded.type, worldCase.name).toBe(worldCase.expectedType);
        const plate = createPlateWorld(nodeFiles);
        const opened = await openLink(plate, worldCase.code);
        if (worldCase.expectedType === 'squares') {
            expect(decoded.type === 'squares' && decoded.world.springs.rivers.length > 0, worldCase.name).toBe(true);
            expect(plate.ground.stream.includes(1), worldCase.name).toBe(true);
        }
        if (worldCase.name === 'exact-old-code' || worldCase.name === 'exact-strokes-acid') {
            expect(opened.accuracy, worldCase.name).toBe('exact');
        }
        if (worldCase.name === 'curves-strokes') {
            expect(opened.accuracy, worldCase.name).toBe('simple');
        }
        expected.set(worldCase.name, await digestWorld(plate, opened));
    }

    await page.route(`**${BLANK_PAGE}`, (route) => route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><html><head><title>worlds</title></head><body></body></html>',
    }));
    await page.goto(BLANK_PAGE);

    const actual = await page.evaluate(async (worldCases) => {
        const kitchen = '/src/scene/kitchen/';
        const [{ readHeights: loadHeights }, { createPlateWorld: makePlate }, { openLink: open }] = await Promise.all([
            import(`${kitchen}heights.ts`) as Promise<HeightsModule>,
            import(`${kitchen}plateWorld.ts`) as Promise<PlateWorldModule>,
            import(`${kitchen}worldLink.ts`) as Promise<WorldLinkModule>,
        ]);
        const shapeResponse = await fetch('/kitchen/shapes.dat');
        if (!shapeResponse.ok || !shapeResponse.body) throw new Error(`Failed to fetch shapes.dat: ${shapeResponse.status}`);
        const shapeBytes = await new Response(shapeResponse.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
        const propsResponse = await fetch('/kitchen/props.json');
        if (!propsResponse.ok) throw new Error(`Failed to fetch props.json: ${propsResponse.status}`);
        const files = {
            heights: loadHeights(new Uint8Array(shapeBytes)),
            models: await propsResponse.json(),
        };
        const encoder = new TextEncoder();
        const digestBytes = async (bytes: Uint8Array<ArrayBuffer>) => {
            const hash = await globalThis.crypto.subtle.digest('SHA-256', bytes);
            return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
        };
        const digestArray = (view: Int16Array | Uint8Array | Int32Array) => {
            const copy = new Uint8Array(view.byteLength);
            copy.set(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
            return digestBytes(copy);
        };
        const digestText = (text: string) => digestBytes(encoder.encode(text));

        const results: { name: string; digest: WorldDigest }[] = [];
        for (const worldCase of worldCases) {
            const plate = makePlate(files);
            const opened = await open(plate, worldCase.code);
            const trees = plate.trees.placed.map(({ kind, model, cell, y, fall, speed, turn, isBurnt }) => [kind, model, cell, y, fall, speed, turn, isBurnt]);
            results.push({
                name: worldCase.name,
                digest: {
                    meta: await digestText(JSON.stringify([opened.shape, opened.accuracy, opened.recipe?.name ?? null])),
                    waterKind: await digestText(String(plate.ground.waterKind)),
                    under: await digestText(String(plate.ground.under)),
                    height: await digestArray(plate.ground.height),
                    water: await digestArray(plate.ground.water),
                    block: await digestArray(plate.ground.block),
                    stream: await digestArray(plate.ground.stream),
                    bank: await digestArray(plate.ground.bank),
                    next: await digestArray(plate.ground.next),
                    trees: await digestText(JSON.stringify(trees)),
                },
            });
        }
        return results;
    }, cases);

    const mismatches: string[] = [];
    for (const { name, digest } of actual) {
        const nodeDigest = expected.get(name);
        if (!nodeDigest) {
            mismatches.push(`${name}: missing Node digest`);
            continue;
        }
        for (const field of DIGEST_FIELDS) {
            if (digest[field] !== nodeDigest[field]) {
                mismatches.push(`${name} [${field}]: browser=${digest[field]} node=${nodeDigest[field]}`);
            }
        }
    }
    expect(mismatches).toEqual([]);
});
