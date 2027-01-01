import { readFileSync } from 'node:fs';
import { InstancedMesh, Matrix4, MeshLambertMaterial } from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createGround, SIZE } from '../../src/scene/kitchen/ground.ts';
import { createProps } from '../../src/scene/kitchen/props.ts';
import { createTrees } from '../../src/scene/kitchen/trees.ts';
import type { PropModels } from '../../src/scene/kitchen/trees.ts';

const models: PropModels = JSON.parse(readFileSync('public/kitchen/props.json', 'utf8'));
const FRAME = 1 / 60;

beforeEach(() => vi.stubGlobal('requestAnimationFrame', (run: () => void) => setTimeout(run)));
afterEach(() => vi.unstubAllGlobals());

async function plantOne() {
    const trees = createTrees(models, createGround(), () => {}, () => 0);
    const props = await createProps(models, new MeshLambertMaterial(), trees);
    trees.plant((SIZE / 2) * SIZE + SIZE / 2, 'oak');
    props.draw(FRAME);
    const height = () => {
        const mesh = props.group.children.find((node) => node.visible && (node as InstancedMesh).count) as InstancedMesh;
        const matrix = new Matrix4();
        mesh.getMatrixAt(0, matrix);
        return matrix.elements[13];
    };
    return { trees, props, height };
}

it('a tree that the next click puts on the ground at once still falls on the screen', async () => {
    const { trees, props, height } = await plantOne();
    const start = height();
    for (let n = 0; n < 300 && trees.isFalling; n += 1) trees.update(FRAME);
    expect(trees.isFalling).toBe(false);

    props.draw(FRAME);
    expect(height()).toBeGreaterThan(start - 5);
    expect(props.isFalling).toBe(true);

    for (let n = 0; n < 300 && props.isFalling; n += 1) props.draw(FRAME);
    expect(height()).toBeCloseTo(start - 110, 3);
    props.draw(FRAME);
    expect(props.draw(FRAME)).toBe(false);
});

it('the picture of an ordered world has every tree on the ground', async () => {
    const { trees, props, height } = await plantOne();
    const start = height();
    for (let n = 0; n < 300; n += 1) trees.update(FRAME);
    props.land();
    props.draw(0);
    expect(height()).toBeCloseTo(start - 110, 3);
});
