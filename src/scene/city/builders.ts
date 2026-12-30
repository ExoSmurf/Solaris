import * as THREE from 'three';
import { city } from '../../config/city.ts';
import type { BakedBlocks } from './bake.ts';
import { worldHeight } from './clientWorld.ts';
import { DARK, GRAY, LAMP, createCopies } from './props.ts';
import type { Part } from './props.ts';

const DRONE: Part[] = [
    { color: GRAY, at: [0, 0, 0], size: [0.7, 0.35, 0.7] },
    { color: DARK, at: [0, 0, 0], size: [1.5, 0.12, 0.2] },
    { color: LAMP, at: [0, -0.05, 0.4], size: [0.3, 0.2, 0.2], glow: 0xa06bff },
];
const ROWS = worldHeight.top - worldHeight.bottom + 1;
const SECTORS = 64;
const FULL_TURN = 2 * Math.PI;
const BEAM = { width: 0.2, opacity: 0.6, color: 0x8a4dff, light: 1.4 };
/** Beams go out before the surface gets closer to the middle than this. There the drones would all aim at one point. */
const MIN_REACH = { off: 2.5, full: 4.5 };

/**
 * Height at which the blocks land right now, counted in the blocks of the world. `share` is the progress of the step from 0 to 1.
 */
export function buildingHeight(share: number) {
    return worldHeight.bottom + ((share * 1.06 - 0.14) / 0.82) * ROWS;
}

/**
 * How much the drones work for `part`, which goes from 0 to 2 (one step of the building is 1).
 * It is 0 between the steps, so nothing jumps from the top of one step to the bottom of the next one.
 */
export function workPower(part: number) {
    const share = part % 1;
    return THREE.MathUtils.smoothstep(Math.min(share * 8, (1 - share) * 5), 0, 1);
}

/**
 * Measures how far the ground reaches from the middle, at every height and in every direction.
 * Trees and water do not count, because they come last.
 * @returns distance to the outer wall of the blocks; 0 where there are none
 */
export function measureGround({ attributes: { cell } }: BakedBlocks) {
    const reach = new Float32Array(ROWS * SECTORS);
    for (let i = 0; i < cell.array.length; i += cell.size) {
        const [x, y, z, order] = cell.array.subarray(i, i + 4);
        if (order >= 1) continue;
        const row = (y - worldHeight.bottom) * SECTORS;
        for (let sector = 0; sector < SECTORS; sector += 1) {
            const angle = (sector / SECTORS) * FULL_TURN;
            const far = wallDistance(x, z, Math.cos(angle), Math.sin(angle));
            reach[row + sector] = Math.max(reach[row + sector], far);
        }
    }
    return (height: number, angle: number) => {
        const row = Math.round(height) - worldHeight.bottom;
        if (row < 0 || row >= ROWS) return 0;
        return reach[row * SECTORS + (Math.round((angle / FULL_TURN) * SECTORS + SECTORS * 4) % SECTORS)];
    };
}

/** Where a ray from the middle leaves the square of one block; 0 when it misses the block or only touches its corner. */
function wallDistance(x: number, z: number, wayX: number, wayZ: number) {
    const crossings = [[x, wayX], [z, wayZ]].map(([at, way]) => {
        const near = (at - 0.5) / (way || 1e-6);
        const far = (at + 0.5) / (way || 1e-6);
        return [Math.min(near, far), Math.max(near, far)];
    });
    const start = Math.max(crossings[0][0], crossings[1][0]);
    const end = Math.min(crossings[0][1], crossings[1][1]);
    return end > 0 && end - start > 0.05 ? end : 0;
}

/**
 * Drones that build the world of the client. They fly around it, outside of its blocks, at the height where the blocks land.
 * Each one shines straight ahead at the wall on its own side, and goes dark where there is no wall.
 */
export function createBuilders(blocks: BakedBlocks) {
    const { count, radius, speed, idleHeight, bob } = city.drones;
    const reachAt = measureGround(blocks);
    const drones = createCopies(DRONE, count);
    const beams = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({
        color: new THREE.Color(BEAM.color).multiplyScalar(BEAM.light),
        transparent: true,
        opacity: BEAM.opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    }), count);
    beams.frustumCulled = false;
    beams.renderOrder = 3;
    const group = new THREE.Group();
    group.add(drones, beams);
    const widths = new Float32Array(count);
    const from = new THREE.Vector3();
    const end = new THREE.Vector3();
    const dummy = new THREE.Object3D();
    let last = 0;

    return {
        group,

        /** Moves the drones to this second and points them at the blocks that land now. */
        update(seconds: number, part: number, world: THREE.Object3D) {
            const power = workPower(part);
            const front = THREE.MathUtils.clamp(buildingHeight(part % 1), worldHeight.bottom, worldHeight.top);
            const blend = 1 - Math.exp(-Math.min(0.1, seconds - last) * 14);
            last = seconds;
            world.updateMatrix();
            for (let i = 0; i < count; i += 1) {
                const angle = seconds * speed + (i / count) * FULL_TURN;
                const height = THREE.MathUtils.lerp(idleHeight + 3 * Math.sin(seconds * 0.5 + i * 2), front, power) + bob * Math.sin(seconds * 1.7 + i);
                const reach = reachAt(height, angle);
                const wanted = power * THREE.MathUtils.smoothstep(reach, MIN_REACH.off, MIN_REACH.full);
                widths[i] = reach === 0 ? 0 : widths[i] + (wanted - widths[i]) * blend;

                from.set(Math.cos(angle) * radius, height, Math.sin(angle) * radius).applyMatrix4(world.matrix);
                end.set(Math.cos(angle) * reach, height, Math.sin(angle) * reach).applyMatrix4(world.matrix);
                dummy.position.copy(from);
                dummy.lookAt(end);
                dummy.scale.setScalar(0.9);
                dummy.updateMatrix();
                drones.setMatrixAt(i, dummy.matrix);
                dummy.position.add(end).multiplyScalar(0.5);
                dummy.scale.set(BEAM.width * widths[i], BEAM.width * widths[i], from.distanceTo(end));
                dummy.updateMatrix();
                beams.setMatrixAt(i, dummy.matrix);
            }
            drones.instanceMatrix.needsUpdate = true;
            beams.instanceMatrix.needsUpdate = true;
        },
    };
}
