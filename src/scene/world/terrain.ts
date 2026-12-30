import * as THREE from 'three';
import { isLava, terrains } from '../../config/terrain.ts';
import type { Color, Surface } from '../../config/terrain.ts';
import { randomFrom } from '../math.ts';
import { createChips } from './chips.ts';
import { createClouds } from './clouds.ts';

type TexturedMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
type ReadColor = (u: number, v: number) => Color | null;

/** One side of a box of the model. `alongU` and `alongV` are steps in the model for one step in the texture. */
interface Side {
    corner: THREE.Vector3;
    alongU: THREE.Vector3;
    alongV: THREE.Vector3;
    normal: THREE.Vector3;
    from: THREE.Vector2;
    /** How far the side was moved along itself. */
    shift: THREE.Vector3;
    to: THREE.Vector2;
}

interface Cell {
    color: Color;
    height: number;
    surface: Surface;
}

const SURFACE_NUMBER: Record<Surface, number> = { ground: 0, lava: 1, water: 2 };
/** Parts of a box this thin, compared with its width, are flat and have no blocks. */
const FLAT = 0.02;
/** The second layer is a layer above the ground only when it is not much bigger than the first one. */
const LAYER = 0.7;
/** Blocks have only a few different heights, this many in one gap. */
const STEPS = 2.5;
/** Blocks of neighbouring sides meet at the edges. This shift, a part of the gap between
 * the layers, keeps their walls out of one plane. It has to stay under 1 / 3 of the smallest step, or it hits the next one. */
const SIDE_SHIFT = 0.02;
/** Height of the outer layer of a chipped planet, as a part of a block; its parts of the texture stand out above it. */
const SHELL = 0.8;
/** The same shift on a chipped planet, as a part of a block: walls of the shell and of the parts above it lie side by side. */
const CHIPPED_SHIFT = { shell: 0.05, parts: 0.01 };
/** How deep in its block a square is looked up, as a part of the width of the block. */
const INSIDE = 0.3;
/** Light in the corners between blocks, and at the bottom and top of their walls. */
const CORNER_SHADE = 0.17;
const WALL_SHADE = { bottom: 0.55, top: 0.82 };

/**
 * Reads the colors of a texture; null is a transparent place.
 */
function createReader({ image }: THREE.Texture): { read: ReadColor; width: number; height: number } {
    const { width, height } = image as { width: number; height: number };
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    context.drawImage(image as CanvasImageSource, 0, 0);
    const { data } = context.getImageData(0, 0, width, height);
    const at = (part: number, size: number) => THREE.MathUtils.clamp(Math.floor(part * size), 0, size - 1);

    function read(u: number, v: number): Color | null {
        const i = 4 * (at(v, height) * width + at(u, width));
        return data[i + 3] < 40 ? null : [data[i], data[i + 1], data[i + 2]];
    }
    return { read, width, height };
}

/**
 * Splits the geometry of boxes into their sides.
 */
function sidesOf(mesh: TexturedMesh) {
    const { position, normal, uv } = mesh.geometry.attributes;
    const index = mesh.geometry.index!;
    const isSame = (a: number, b: number) => Math.abs(a - b) < 1e-5;
    const sides: Side[] = [];

    for (let start = 0; start < index.count; start += 6) {
        const ids = [...new Set(Array.from({ length: 6 }, (_, i) => index.getX(start + i)))];
        const points = ids.map((id) => ({
            place: new THREE.Vector3().fromBufferAttribute(position, id).applyMatrix4(mesh.matrixWorld),
            uv: new THREE.Vector2().fromBufferAttribute(uv as THREE.BufferAttribute, id),
        }));
        const [first] = points;
        const nextU = points.find((point) => !isSame(point.uv.x, first.uv.x) && isSame(point.uv.y, first.uv.y));
        const nextV = points.find((point) => isSame(point.uv.x, first.uv.x) && !isSame(point.uv.y, first.uv.y));
        if (!nextU || !nextV) continue;

        const alongU = nextU.place.clone().sub(first.place).divideScalar(nextU.uv.x - first.uv.x);
        const alongV = nextV.place.clone().sub(first.place).divideScalar(nextV.uv.y - first.uv.y);
        if (alongU.lengthSq() < 1e-9 || alongV.lengthSq() < 1e-9) continue;
        const from = first.uv.clone().min(nextU.uv).min(nextV.uv);
        const to = first.uv.clone().max(nextU.uv).max(nextV.uv);
        const corner = first.place.clone()
            .addScaledVector(alongU, from.x - first.uv.x)
            .addScaledVector(alongV, from.y - first.uv.y);
        sides.push({ shift: new THREE.Vector3(), corner, alongU, alongV, from, to, normal: new THREE.Vector3().fromBufferAttribute(normal, ids[0]).transformDirection(mesh.matrixWorld) });
    }
    return sides;
}

/**
 * Moves a side along itself, by a different distance for each of the three directions it can face.
 */
function shiftSide({ corner, normal, shift }: Side, step: number) {
    const facing = normal.toArray().map(Math.abs);
    const axis = facing.indexOf(Math.max(...facing));
    shift.setScalar(step * (axis + 1)).setComponent(axis, 0);
    corner.add(shift);
}

/**
 * Collects squares into one geometry. Every corner has its own shade.
 */
function createSquares() {
    const positions: number[] = [];
    const normals: number[] = [];
    const colors: number[] = [];
    const surfaces: number[] = [];
    const color = new THREE.Color();
    const edge = new THREE.Vector3();
    const across = new THREE.Vector3();

    return {
        add(corners: THREE.Vector3[], normal: THREE.Vector3, cell: Cell, shades: number[]) {
            const [a, b, c] = corners;
            const isTurned = edge.subVectors(b, a).cross(across.subVectors(c, a)).dot(normal) < 0;
            const order = isTurned ? [0, 3, 2, 1] : [0, 1, 2, 3];
            const shade = order.map((i) => shades[i]);
            const triangles = shade[0] + shade[2] >= shade[1] + shade[3] ? [0, 1, 2, 0, 2, 3] : [1, 2, 3, 1, 3, 0];
            const seed = randomFrom(positions.length);
            color.setRGB(cell.color[0] / 255, cell.color[1] / 255, cell.color[2] / 255, THREE.SRGBColorSpace);
            for (const i of triangles) {
                const { x, y, z } = corners[order[i]];
                positions.push(x, y, z);
                normals.push(normal.x, normal.y, normal.z);
                colors.push(color.r * shade[i], color.g * shade[i], color.b * shade[i]);
                surfaces.push(SURFACE_NUMBER[cell.surface], seed);
            }
        },

        build() {
            return new THREE.BufferGeometry()
                .setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
                .setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
                .setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
                .setAttribute('surface', new THREE.Float32BufferAttribute(surfaces, 2));
        },
    };
}

interface Relief {
    side: Side;
    columns: number;
    rows: number;
    cells: (Cell | null)[];
    /** Height of the bottom of a place without a block. */
    floor: number;
}

/**
 * Reads the colors and heights of the blocks of one side.
 * @param gap - how far this side is above the ground; 0 for the ground, which stays flat
 */
function readRelief(side: Side, texture: ReturnType<typeof createReader>, gap: number, { height, surface }: (typeof terrains)[string], isMissing: ((place: THREE.Vector3) => boolean) | null): Relief {
    const { corner, alongU, alongV, normal, from, to } = side;
    const columns = Math.round((to.x - from.x) * texture.width);
    const rows = Math.round((to.y - from.y) * texture.height);
    const cells = Array.from({ length: columns * rows }, (_, n): Cell | null => {
        const u = (to.x - from.x) * (((n % columns) + 0.5) / columns);
        const v = (to.y - from.y) * ((Math.floor(n / columns) + 0.5) / rows);
        if (isMissing?.(corner.clone().addScaledVector(alongU, u).addScaledVector(alongV, v).addScaledVector(normal, -INSIDE * alongU.length() * (to.x - from.x) / columns))) return null;
        const color = texture.read(from.x + u, from.y + v);
        return color && { color, height: (gap * Math.max(1, Math.round(height(color) * STEPS))) / STEPS, surface: surface?.(color) ?? 'ground' };
    });
    return { side, columns, rows, cells, floor: 0 };
}

/**
 * Height of the block that is the closest to this point.
 */
function heightNear({ side, columns, rows, cells }: Relief, point: THREE.Vector3) {
    const { corner, alongU, alongV, from, to } = side;
    const away = point.clone().sub(corner);
    const numberOf = (along: THREE.Vector3, length: number, count: number) => (
        THREE.MathUtils.clamp(Math.floor((away.dot(along) / along.lengthSq() / length) * count), 0, count - 1)
    );
    return cells[numberOf(alongV, to.y - from.y, rows) * columns + numberOf(alongU, to.x - from.x, columns)]?.height ?? 0;
}

/**
 * Builds one side out of blocks. Where it meets another side, its blocks end exactly at the height of that side.
 * @param neighbours - the other sides of the same box; empty for a box that stays flat
 */
function addSide(squares: ReturnType<typeof createSquares>, { side, columns, rows, cells, floor }: Relief, gap: number, neighbours: Relief[]) {
    const { corner, alongU, alongV, normal, from, to, shift } = side;
    const isInside = (i: number, j: number) => i >= 0 && j >= 0 && i < columns && j < rows;
    const cellAt = (i: number, j: number) => (isInside(i, j) ? cells[j * columns + i] : null);
    const heightAt = (i: number, j: number) => cellAt(i, j)?.height ?? (isInside(i, j) ? floor : 0);
    const point = (i: number, j: number, up: number) => corner.clone()
        .addScaledVector(alongU, (i / columns) * (to.x - from.x))
        .addScaledVector(alongV, (j / rows) * (to.y - from.y))
        .addScaledVector(normal, up - gap);
    const directionU = alongU.clone().normalize();
    const directionV = alongV.clone().normalize();
    const findNeighbour = (direction: THREE.Vector3) => neighbours.find((other) => other.side.normal.dot(direction) > 0.9);
    const [before, after, below, above] = [directionU.clone().negate(), directionU, directionV.clone().negate(), directionV]
        .map((direction) => ({ direction, relief: findNeighbour(direction) }));

    for (let j = 0; j < rows; j++) {
        for (let i = 0; i < columns; i++) {
            const cell = cellAt(i, j);
            if (!cell) continue;
            const up = cell.height;
            const middle = point(i + 0.5, j + 0.5, up);
            const edges = [i === 0 && before, i === columns - 1 && after, j === 0 && below, j === rows - 1 && above]
                .flatMap((edge) => (edge && edge.relief ? [{ direction: edge.direction, end: heightNear(edge.relief, middle) - gap - shift.dot(edge.direction) }] : []));
            const cornerAt = (x: number, y: number, at: number) => {
                const place = point(x, y, at);
                for (const { direction, end } of edges) {
                    const isOnEdge = place.clone().sub(middle).dot(direction) > 0;
                    if (isOnEdge) place.addScaledVector(direction, end);
                }
                return place;
            };

            const isHigher = (x: number, y: number) => Number(gap > 0 && heightAt(i + x, j + y) > up + gap * 0.15);
            const shade = (x: number, y: number) => 1 - CORNER_SHADE * (isHigher(x, 0) + isHigher(0, y) + isHigher(x, y));
            squares.add(
                [cornerAt(i, j, up), cornerAt(i + 1, j, up), cornerAt(i + 1, j + 1, up), cornerAt(i, j + 1, up)],
                normal, cell, [shade(-1, -1), shade(1, -1), shade(1, 1), shade(-1, 1)],
            );

            const walls = [
                { edge: before, isLast: i === 0, low: heightAt(i - 1, j), start: [i, j], end: [i, j + 1] },
                { edge: after, isLast: i === columns - 1, low: heightAt(i + 1, j), start: [i + 1, j], end: [i + 1, j + 1] },
                { edge: below, isLast: j === 0, low: heightAt(i, j - 1), start: [i, j], end: [i + 1, j] },
                { edge: above, isLast: j === rows - 1, low: heightAt(i, j + 1), start: [i, j + 1], end: [i + 1, j + 1] },
            ];
            for (const { edge, isLast, low, start: [x, y], end: [z, w] } of walls) {
                if (low >= up || (isLast && edge.relief)) continue;
                squares.add(
                    [cornerAt(x, y, low), cornerAt(z, w, low), cornerAt(z, w, up), cornerAt(x, y, up)],
                    edge.direction, cell, [WALL_SHADE.bottom, WALL_SHADE.bottom, WALL_SHADE.top, WALL_SHADE.top],
                );
            }
        }
    }
}

/**
 * Material of the blocks: lava glows in slow waves, and light glitters on the water.
 */
function createMaterial(time: THREE.IUniform<number>) {
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    material.onBeforeCompile = (shader) => {
        shader.uniforms.time = time;
        shader.vertexShader = `attribute vec2 surface;\nvarying vec2 vSurface;\n${shader.vertexShader}`
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurface = surface;');
        shader.fragmentShader = `uniform float time;\nvarying vec2 vSurface;\n${shader.fragmentShader}`
            .replace('#include <opaque_fragment>', `
                float wave = floor((0.5 + 0.5 * sin(time * 0.7 + vSurface.y * 6.283)) * 4.0) / 4.0;
                if (vSurface.x > 1.5) outgoingLight += vec3(0.35, 0.6, 0.8) * step(0.86, wave) * 0.25 * min(1.0, reflectedLight.directDiffuse.g * 4.0);
                else if (vSurface.x > 0.5) outgoingLight = vColor * vec3(1.0, 0.8, 0.4) * (0.55 + 0.3 * wave);
                #include <opaque_fragment>`);
    };
    return material;
}

/**
 * Turns the model of a planet into blocks. The second layer of its texture gives them their heights.
 * Planets without a terrain in the config stay as they are.
 */
export function buildTerrain(id: string, model: THREE.Object3D) {
    const config = terrains[id];
    const meshes: TexturedMesh[] = [];
    model.traverse((node) => {
        if ((node as TexturedMesh).isMesh) meshes.push(node as TexturedMesh);
    });
    if (!config || !meshes[0]?.material.map?.image) return null;

    model.updateMatrixWorld(true);
    const parts = meshes.map((mesh) => {
        const box = new THREE.Box3().setFromObject(mesh);
        const size = box.getSize(new THREE.Vector3());
        return { mesh, box, size, thickness: Math.min(size.x, size.y, size.z) };
    }).filter(({ size, thickness }) => thickness >= FLAT * Math.max(size.x, size.y, size.z)).sort((a, b) => b.thickness - a.thickness);
    const [outer, inner] = parts;
    const isLayered = inner && inner.thickness > LAYER * outer.thickness;
    const ground = isLayered ? inner : outer;

    const readers = new Map(meshes.map(({ material }) => [material.map!, createReader(material.map!)]));
    const squares = createSquares();
    const layer = isLayered ? (outer.size.x - inner.size.x) / 2 : outer.size.x * 0.05;
    const chips = config.isChipped ? createChips(outer.box) : null;
    for (const part of parts) {
        const isShell = part === outer && (isLayered || chips);
        const gap = isShell ? (chips?.depth ?? layer) : 0;
        const texture = readers.get(part.mesh.material.map!)!;
        const reliefs = sidesOf(part.mesh).map((side) => {
            shiftSide(side, chips ? chips.depth * (isShell ? CHIPPED_SHIFT.shell : CHIPPED_SHIFT.parts) : layer * SIDE_SHIFT);
            const relief = readRelief(side, texture, gap, isShell && chips ? { ...config, height: () => SHELL } : config, chips && chips.isMissing);
            return chips && !isShell ? { ...relief, floor: (SHELL - 1.25) * chips.depth } : relief;
        });
        for (const relief of reliefs) addSide(squares, relief, gap, gap > 0 ? reliefs : []);
    }

    chips?.addCore((corners, normal, color) => squares.add(corners, normal, { color, height: 0, surface: isLava(color) ? 'lava' : 'ground' }, [1, 1, 1, 1]));

    for (const { geometry, material } of meshes) {
        geometry.dispose();
        material.map!.dispose();
        material.dispose();
    }
    const time = { value: 0 };
    const blocks = new THREE.Mesh(squares.build(), createMaterial(time));
    const toModel = model.matrixWorld.clone().invert();
    blocks.applyMatrix4(toModel);
    model.clear();
    model.add(blocks);
    if (config.clouds) {
        const clouds = createClouds(ground.size.x / 2);
        clouds.position.copy(ground.box.getCenter(new THREE.Vector3()));
        clouds.applyMatrix4(toModel);
        model.add(clouds);
    }

    return {
        /** Moves the lava and the light on the water, by this many seconds. */
        update(dt: number) {
            time.value += dt;
        },
    };
}
