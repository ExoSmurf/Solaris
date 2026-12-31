import * as THREE from 'three';
import { city } from '../../config/city.ts';
import type { Spacecraft } from '../world/spacecraft.ts';
import type { BakedBlocks } from './bake.ts';
import type { CityBlocks } from './buildCity.ts';
import { createBuilders } from './builders.ts';
import { BUILD_SPREAD, createHullMaterial, createLineMaterial, createSheetMaterial, createShieldMaterial, createWorldMaterial } from './cityMaterials.ts';
import { createCityTraffic } from './cityTraffic.ts';
import { worldHeight } from './clientWorld.ts';

export type CityModel = ReturnType<typeof createCityModel>;

const WHOLE_SKETCH = -99;

function toGeometry({ attributes, index }: BakedBlocks) {
    const geometry = new THREE.BufferGeometry();
    for (const [name, { array, size }] of Object.entries(attributes)) geometry.setAttribute(name, new THREE.BufferAttribute(array, size));
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    return geometry;
}

/** Height below which the lines of the sketch are already covered by gray blocks. */
function sketchLevel(part: number) {
    if (part <= 0) return WHOLE_SKETCH;
    return worldHeight.bottom + ((part * BUILD_SPREAD - 0.06) / 0.82) * (worldHeight.top - worldHeight.bottom + 1);
}

/**
 * The city from the blocks made in the worker: the city itself, the carrier behind it, the traffic
 * and the world of the client, which goes from a sketch, through a gray shape, to a finished terrain.
 */
export function createCityModel(blocks: CityBlocks, spacecraft: Spacecraft) {
    const root = new THREE.Group();
    const time = { value: 0 };
    const part = { value: 0 };
    const level = { value: WHOLE_SKETCH };

    const carrier = new THREE.Mesh(toGeometry(blocks.carrier), createHullMaterial(time, city.carrier.shine));
    const carrierWay = new THREE.Vector3(Math.sin(city.carrier.turn), 0, Math.cos(city.carrier.turn));
    carrier.rotation.y = city.carrier.turn;
    carrier.scale.setScalar(city.carrier.scale);

    const world = new THREE.Group();
    const [middleX, middleY, middleZ] = city.world.middle;
    const worldGeometry = toGeometry(blocks.world);
    const land = new THREE.Mesh(worldGeometry, createWorldMaterial(time, part));
    const sheet = new THREE.Mesh(worldGeometry, createSheetMaterial(level));
    const lines = new THREE.LineSegments(new THREE.BufferGeometry(), createLineMaterial(time, level));
    lines.geometry.setAttribute('position', new THREE.BufferAttribute(blocks.sketch, 3));
    lines.renderOrder = 2;
    world.add(land, sheet, lines);
    world.position.set(middleX, middleY, middleZ);
    world.scale.setScalar(city.world.scale);

    const { at, size, color } = city.shield;
    const shield = new THREE.Mesh(new THREE.PlaneGeometry(...size), createShieldMaterial(time, size, color));
    shield.position.set(...at);
    shield.renderOrder = 1;

    const traffic = createCityTraffic(spacecraft);
    const builders = createBuilders(blocks.ground, spacecraft.read('drone'));
    const hull = createHullMaterial(time, city.shine);
    root.add(new THREE.Mesh(toGeometry(blocks.city), hull), new THREE.Mesh(toGeometry(blocks.pad), hull), carrier, world, shield, traffic.group, builders.group);
    root.traverse((node) => { node.frustumCulled = false; });

    return {
        root,

        /** The world of the client. The kitchen moves it as a hologram. */
        world,

        /** The drones that build the world. */
        drones: builders.group,

        /** Moves everything to this second. `built` goes from 0 (sketch) through 1 (gray shape) to 2 (finished terrain). */
        update(seconds: number, built: number) {
            time.value = seconds;
            part.value = built;
            level.value = sketchLevel(built);
            land.visible = built > 0;
            sheet.visible = built < 1;
            lines.visible = built < 1;
            world.rotation.y = 0.5 + Math.sin(seconds * 0.12) * 0.35;
            world.position.set(middleX, middleY, middleZ);
            world.scale.setScalar(city.world.scale);
            world.visible = true;
            builders.group.visible = true;
            world.position.y += Math.sin(seconds * 0.7) * 0.35;
            const { start, speed, length } = city.carrier;
            carrier.position.set(...start).addScaledVector(carrierWay, (seconds * speed) % length);
            carrier.position.y += Math.sin(seconds * 0.3) * 0.6;
            traffic.update(seconds);
            builders.update(seconds, built, world);
        },

        /** Hides the lines of the sketch below this height, counted in the blocks of the world. Works until the next `update`. */
        cutSketch(height: number) {
            level.value = height;
        },

        /** Frees the GPU memory. */
        dispose() {
            root.traverse((node) => {
                if (!(node instanceof THREE.Mesh || node instanceof THREE.LineSegments)) return;
                node.geometry.dispose();
                node.material.dispose();
                if (node instanceof THREE.InstancedMesh) node.dispose();
            });
        },
    };
}
