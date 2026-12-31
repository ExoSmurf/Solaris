import * as THREE from 'three';
import { plate } from '../../config/kitchen.ts';
import { blocks, waters } from './blocks.ts';
import type { Block, Rgb } from './blocks.ts';
import { CELLS, HALF, SIZE, TILES, columnOf, hash, rowOf } from './ground.ts';
import type { Ground } from './ground.ts';

type Shades = [number, number, number, number];

/** One of the drawn sides of a block: the way out, the step to the next cell there, and the corners. */
interface Side {
    x: number;
    y: number;
    z: number;
    step: number;
    corners: number[];
}

/** Most faces that one tile can have. */
const MOST_FACES = 90_000;
const TOP: Side = { x: 0, y: 1, z: 0, step: 0, corners: [0, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0] };
const WALLS: Side[] = [
    { x: 1, y: 0, z: 0, step: 1, corners: [1, 0, 1, 1, 0, 0, 1, 1, 0, 1, 1, 1] },
    { x: -1, y: 0, z: 0, step: -1, corners: [0, 0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0] },
    { x: 0, y: 0, z: 1, step: SIZE, corners: [0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1] },
    { x: 0, y: 0, z: -1, step: -SIZE, corners: [1, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 0] },
];

/** The same order of corners for all faces of all tiles. */
function sharedIndex() {
    const index = new Uint32Array(MOST_FACES * 6);
    for (let face = 0; face < MOST_FACES; face += 1) index.set([0, 1, 2, 0, 2, 3].map((corner) => face * 4 + corner), face * 6);
    return new THREE.BufferAttribute(index, 1);
}

/**
 * Collects the faces of one tile in compact numbers and copies them to its mesh.
 * The arrays are used again for every tile, so drawing the ground makes no garbage.
 */
function createSheet(index: THREE.BufferAttribute) {
    const positions = new Int16Array(MOST_FACES * 16);
    const normals = new Int8Array(MOST_FACES * 16);
    const colors = new Uint16Array(MOST_FACES * 16);
    let count = 0;

    function makeGeometry(faces: number) {
        const geometry = new THREE.BufferGeometry();
        const length = Math.ceil(faces * 1.35 + 60) * 16;
        geometry.setAttribute('position', new THREE.BufferAttribute(new Int16Array(length), 4));
        geometry.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(length), 4, true));
        geometry.setAttribute('color', new THREE.BufferAttribute(new Uint16Array(length), 4, true));
        geometry.setIndex(index);
        return geometry;
    }

    return {
        /** Adds one side of the block at this height of the cell. The last number of its color says that water runs over it. */
        face(cell: number, height: number, { x, y, z, corners }: Side, color: Rgb, shades: Shades, isFlowing: boolean) {
            if (count >= MOST_FACES) return;
            const left = columnOf(cell) - HALF;
            const back = rowOf(cell) - HALF;
            const turn = shades[0] + shades[2] < shades[1] + shades[3] ? 1 : 0;
            for (let k = 0; k < 4; k += 1) {
                const corner = (k + turn) & 3;
                const at = count * 16 + k * 4;
                const light = shades[corner] * 65535;
                positions[at] = left + corners[corner * 3];
                positions[at + 1] = height + corners[corner * 3 + 1];
                positions[at + 2] = back + corners[corner * 3 + 2];
                normals[at] = x * 127;
                normals[at + 1] = y * 127;
                normals[at + 2] = z * 127;
                colors[at] = Math.min(65535, color[0] * light);
                colors[at + 1] = Math.min(65535, color[1] * light);
                colors[at + 2] = Math.min(65535, color[2] * light);
                colors[at + 3] = isFlowing ? 65535 : 0;
            }
            count += 1;
        },

        /** Moves the collected faces to the mesh and starts from zero. */
        moveTo(mesh: THREE.Mesh) {
            const length = count * 16;
            if (!mesh.geometry.attributes.position || mesh.geometry.attributes.position.array.length < length) {
                mesh.geometry.setIndex(null);
                mesh.geometry.dispose();
                mesh.geometry = makeGeometry(count);
            }
            for (const [name, source] of [['position', positions], ['normal', normals], ['color', colors]] as const) {
                const attribute = mesh.geometry.attributes[name] as THREE.BufferAttribute;
                attribute.array.set(source.subarray(0, length));
                attribute.clearUpdateRanges();
                attribute.addUpdateRange(0, length);
                attribute.needsUpdate = true;
            }
            mesh.geometry.setDrawRange(0, count * 6);
            mesh.visible = count > 0;
            count = 0;
        },
    };
}

/** Adds bright stripes that run along the streams and falls. */
function addFlow(material: THREE.Material, time: { value: number }) {
    material.onBeforeCompile = (shader) => {
        shader.uniforms.time = time;
        shader.vertexShader = `varying float vFlow; varying vec3 vAt;\n${shader.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
            #ifdef USE_COLOR_ALPHA
            vFlow = color.a; vColor.a = 1.0;
            #endif
            vAt = position;`)}`;
        shader.fragmentShader = `uniform float time; varying float vFlow; varying vec3 vAt;\n${shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
            if (vFlow > 0.5) {
                float place = fract(sin(dot(floor(vAt.xz + 0.001), vec2(12.9898, 78.233))) * 43758.5453);
                float wave = fract(floor(vAt.y) * 0.13 + time * 1.4 + place * 0.45);
                diffuseColor.rgb *= 1.0 + 0.2 * step(0.72, wave) - 0.1 * step(wave, 0.2);
            }`)}`;
    };
}

/** Color of a block at this height; layered rocks change it from layer to layer. */
function colorAt({ bands, top, side }: Block, height: number, tone: number, isTop: boolean) {
    if (bands) return bands[(height + ((tone * 30) | 0)) % bands.length];
    return isTop ? top : side;
}

/**
 * The ground as meshes: one for every square tile, with only the faces that can be seen. Only the changed tiles are drawn again.
 * @param clipping - settings of the materials that cut off what is not there yet
 */
export function createGroundMesh(ground: Ground, clipping: THREE.MaterialParameters) {
    const { height, water, block, stream, isPlate, dirty } = ground;
    const time = { value: 0 };
    const cool = new THREE.MeshLambertMaterial({ vertexColors: true, ...clipping });
    const hot = new THREE.MeshBasicMaterial({ vertexColors: true, ...clipping });
    addFlow(cool, time);
    addFlow(hot, time);

    const index = sharedIndex();
    const coolSheet = createSheet(index);
    const hotSheet = createSheet(index);
    const group = new THREE.Group();
    const tiles = Array.from({ length: TILES * TILES }, () => {
        const meshes = { cool: new THREE.Mesh(new THREE.BufferGeometry(), cool), hot: new THREE.Mesh(new THREE.BufferGeometry(), hot) };
        meshes.cool.castShadow = true;
        meshes.cool.receiveShadow = true;
        group.add(meshes.cool, meshes.hot);
        return meshes;
    });
    /** Soft patches of light and dark, so big areas of one block are not flat. */
    const tone = new Float32Array(CELLS);
    for (let cell = 0; cell < CELLS; cell += 1) {
        const x = columnOf(cell);
        const z = rowOf(cell);
        tone[cell] = 0.94 + 0.07 * Math.sin(x * 0.06 + Math.sin(z * 0.04) * 2) * Math.cos(z * 0.05) + 0.05 * (hash(x, 1, z) - 0.5);
    }
    /** The color and the shades of the face that is drawn now. They are filled again for every face. */
    const mixed: Rgb = [0, 0, 0];
    const shades: Shades = [0, 0, 0, 0];
    let firstTile = 0;

    const topOf = (cell: number) => (isPlate[cell] ? height[cell] + water[cell] : 0);

    function waterColor(cell: number) {
        const { shore, usual, deep } = waters[ground.waterKind];
        const depth = Math.min(1, (water[cell] - 1) / 9);
        const bottom = block[cell] ? 0.8 * Math.exp(-(water[cell] - 1) * 0.13) : 0;
        for (let k = 0; k < 3; k += 1) {
            const clear = depth < 0.4 ? shore[k] + (usual[k] - shore[k]) * depth * 2.5 : usual[k] + (deep[k] - usual[k]) * (depth - 0.4) * 1.1;
            mixed[k] = clear * (1 - bottom) + (blocks[block[cell]].top[k] * 0.72 + shore[k] * 0.2) * bottom;
        }
        return mixed;
    }

    function streamColor() {
        const { shore, usual } = waters[ground.waterKind];
        for (let k = 0; k < 3; k += 1) mixed[k] = (shore[k] + usual[k]) / 2;
        return mixed;
    }

    function setShades(a: number, b: number, c: number, d: number) {
        shades[0] = a;
        shades[1] = b;
        shades[2] = c;
        shades[3] = d;
    }

    const isHigher = (cell: number, top: number) => Number(topOf(cell) > top);

    /** Light of a corner between two neighbors; `cell` is the one across the corner. */
    function cornerLight(light: number, a: number, b: number, cell: number, top: number) {
        return light * (1 - 0.14 * (a + b + (a && b ? 1 : isHigher(cell, top))));
    }

    /** Corners get darker next to higher blocks. */
    function shadeCorners(cell: number, top: number, light: number) {
        const north = isHigher(cell - SIZE, top);
        const south = isHigher(cell + SIZE, top);
        const west = isHigher(cell - 1, top);
        const east = isHigher(cell + 1, top);
        setShades(
            cornerLight(light, west, north, cell - SIZE - 1, top),
            cornerLight(light, west, south, cell + SIZE - 1, top),
            cornerLight(light, east, south, cell + SIZE + 1, top),
            cornerLight(light, east, north, cell - SIZE + 1, top),
        );
    }

    function drawTop(cell: number, top: number, isHot: boolean, isStream: boolean) {
        const kind = blocks[block[cell]];
        let color: Rgb;
        let light = tone[cell];
        if (water[cell]) {
            color = waterColor(cell);
            light = 0.97 + 0.03 * hash(columnOf(cell) >> 2, 0, rowOf(cell) >> 2);
        } else if (isStream) {
            color = streamColor();
            light = 1;
        } else {
            color = colorAt(kind, top, tone[cell], true);
            if (kind.family === 'grass') light *= 1.05 - 0.0026 * top;
            else if (kind.family === 'rock' || kind.family === 'raw') light *= 0.86 + 0.14 * ((top % 9) / 9) + 0.0012 * top;
        }
        const glow = 0.9 + 0.25 * hash(columnOf(cell), 2, rowOf(cell));
        if (isHot) setShades(glow, glow, glow, glow);
        else shadeCorners(cell, top, light);
        (isHot ? hotSheet : coolSheet).face(cell, top - 1, TOP, color, shades, isStream);
    }

    function drawWallBlock(cell: number, y: number, wall: Side, isLowest: boolean, isHot: boolean, isFall: boolean) {
        const surface = blocks[block[cell]];
        const depth = height[cell] - 1 - y;
        const grain = hash(columnOf(cell), y, rowOf(cell));
        let color: Rgb;
        let light: number;
        if (depth < 0 || isFall) {
            color = waters[ground.waterKind].usual;
            light = isFall ? 1 : 0.9;
        } else if (isHot) {
            color = surface.side;
            light = 0.85 + 0.3 * grain;
        } else {
            const isDeep = depth > 3 && surface.family !== 'rock' && block[cell] > 0;
            const kind = isDeep ? blocks[ground.under] : surface;
            color = colorAt(kind, y, tone[cell], depth < 1 && kind.family === 'grass');
            light = 0.85 + 0.19 * grain;
            if (kind.family === 'rock' || kind.family === 'raw') light *= 0.82 + 0.2 * ((y % 9) / 9) + 0.04 * Math.sin(y * 0.7);
        }
        const low = isLowest ? light * 0.72 : light;
        setShades(low, low, light, light);
        (isHot ? hotSheet : coolSheet).face(cell, y, wall, color, shades, isFall);
    }

    /** The surface of water has walls at the border of a tile, so there is no gap when the next tile is not drawn yet. */
    function isAtBorder(cell: number, { x, z }: Side) {
        const place = x ? columnOf(cell) % plate.chunk : rowOf(cell) % plate.chunk;
        return place === (x + z > 0 ? plate.chunk - 1 : 0);
    }

    function drawCell(cell: number) {
        const top = topOf(cell);
        if (!top) return;
        const isWet = water[cell] > 0;
        const isStream = !isWet && stream[cell] > 0;
        const isHot = !isWet && !isStream && blocks[block[cell]].family === 'lava';
        drawTop(cell, top, isHot, isStream);
        for (const wall of WALLS) {
            const other = cell + wall.step;
            const level = topOf(other);
            const isFall = isStream && (stream[other] > 0 || water[other] > 0);
            const start = isWet && level <= top && isAtBorder(cell, wall) ? Math.max(0, Math.min(level, top - 3)) : level;
            for (let y = start; y < top; y += 1) drawWallBlock(cell, y, wall, y === level, isHot, isFall);
        }
    }

    function drawTile(tile: number) {
        const column = (tile % TILES) * plate.chunk;
        const row = ((tile / TILES) | 0) * plate.chunk;
        for (let z = row; z < row + plate.chunk; z += 1) {
            for (let x = column; x < column + plate.chunk; x += 1) drawCell(z * SIZE + x);
        }
        coolSheet.moveTo(tiles[tile].cool);
        hotSheet.moveTo(tiles[tile].hot);
    }

    return {
        group,
        /** Seconds that move the streams. */
        time,

        /** Whether some tiles still wait to be drawn. */
        get isBehind() { return dirty.includes(1); },

        /** Draws the changed tiles until the time runs out, in milliseconds. Returns whether anything changed. */
        draw(budget: number) {
            const start = performance.now();
            let isChanged = false;
            for (let n = 0; n < dirty.length; n += 1) {
                const tile = (firstTile + n) % dirty.length;
                if (!dirty[tile]) continue;
                drawTile(tile);
                dirty[tile] = 0;
                isChanged = true;
                if (performance.now() - start > budget) {
                    firstTile = tile + 1;
                    break;
                }
            }
            return isChanged;
        },

        /** Frees the GPU memory. */
        dispose() {
            for (const tile of tiles) for (const { geometry } of Object.values(tile)) geometry.dispose();
            cool.dispose();
            hot.dispose();
        },
    };
}
