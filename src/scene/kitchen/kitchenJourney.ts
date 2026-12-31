import * as THREE from 'three';
import { city } from '../../config/city.ts';
import { journey, kitchenView } from '../../config/kitchen.ts';
import { clamp, glide, soften } from '../city/flightPlan.ts';
import { worldHeight } from '../city/clientWorld.ts';

/** How many blocks of the plate fit in one block of the city. */
export const CITY_BLOCK = 13.2;
/** The surface of the pad is half a block over its middle, and the plate lies a bit higher. */
const PLATE_LIFT = CITY_BLOCK / 2 + 3;
const SKETCH_ROWS = worldHeight.top - worldHeight.bottom + 1;
const SKETCH_WIDTH = 21;
const EVERYTHING = 1e6;

const { lerp } = THREE.MathUtils;

/** Place of the kitchen in the city. */
export const kitchenPlace = new THREE.Vector3(city.pad.at[0], PLATE_LIFT / CITY_BLOCK, city.pad.at[2]);

interface Goal {
    isOpen: boolean;
    /** An ordered world stays real and stands in the harbor. */
    isKept: boolean;
    /** The world has to be scanned into its miniature before it flies away. */
    isPacked: boolean;
}

/**
 * The way between the harbor and the pad. `way` goes from 0 (the window of the commission) to 1 (the kitchen),
 * `solid` from 0 (a hologram) to 1 (a real world), and `detail` from 0 (the miniature) to 1 (real blocks).
 * The world changes only over the plate, under a line of a scan. Everything can turn back at any moment.
 */
export function createKitchenJourney() {
    /** Everything above the cut is not there yet. It is counted in the scene, like all clipping planes. */
    const cut = new THREE.Plane(new THREE.Vector3(0, -1, 0), EVERYTHING);
    /** The scan leaves real blocks under its line and the miniature over it. */
    const underScan = new THREE.Plane(new THREE.Vector3(0, -1, 0), EVERYTHING);
    const overScan = new THREE.Plane(new THREE.Vector3(0, 1, 0), EVERYTHING);
    const [, dockY, dockZ] = city.world.middle;
    let flight = { value: 0, speed: 0 };
    let solid = 0;
    let detail = 1;
    let tallest = 0;

    /** Height of the bottom of the world, counted in the blocks of the plate, and its size. */
    const pose = { bottom: 0, z: 0, size: 1, turn: 0 };

    return {
        cut,
        underScan,
        overScan,
        get way() { return flight.value; },
        get solid() { return solid; },
        get detail() { return detail; },

        /** Brightness of the line where the world changes now, from 0 to 1. */
        get scan() { return Math.sin(Math.PI * (detail > 0 && detail < 1 ? detail : solid)); },
        pose,

        /** Whether the visitor is at the plate and can cook. */
        get isThere() { return flight.value === 1 && solid === 1 && detail === 1; },

        /** Moves the way by one frame. `measure` tells how tall the world is; it is called only when the flight starts and when the world starts to change. */
        update(dt: number, { isOpen, isKept, isPacked }: Goal, isInstant: boolean, sway: number, measure: () => number) {
            const target = Number(isOpen);
            const isLeaving = isOpen && flight.value === 0;
            const isWaiting = !isOpen && flight.value === 1 && (isPacked ? detail > 0 : solid > 0);
            if (isInstant && !isWaiting) flight = { value: target, speed: 0 };
            else if (!isWaiting) flight = glide(flight, target, dt, { maxSpeed: 1 / (isOpen ? journey.fly : journey.back), ...journey.turnBack });
            const way = clamp(flight.value);
            const isSolid = isKept || isPacked || (isOpen && way === 1);
            if (solid === 0 ? isLeaving || isSolid : solid === 1 && !isSolid) tallest = measure() + 32;
            const solidStep = isInstant ? 1 : dt / journey.build;
            const fadeStep = isInstant ? 1 : dt / journey.fade;
            solid = clamp(solid + (isSolid ? solidStep : -fadeStep));
            const wasWhole = detail === 0 || detail === 1;
            if (solid === 0) detail = 1;
            else if (solid === 1 && way === 1 && (isPacked || isOpen)) detail = clamp(detail + (isPacked ? -solidStep : solidStep));
            if (wasWhole && detail > 0 && detail < 1) tallest = measure() + 32;

            const t = soften(way);
            const hop = Math.sin(Math.PI * t) * journey.worldJump * CITY_BLOCK;
            const sketchBottom = (dockY + worldHeight.bottom * city.world.scale) * CITY_BLOCK - PLATE_LIFT;
            const lift = journey.dockedLift * CITY_BLOCK * soften(solid);
            pose.bottom = lerp(sketchBottom + lift, 0, t) + hop;
            pose.z = lerp((dockZ - city.pad.at[2]) * CITY_BLOCK, 0, t);
            pose.size = lerp(journey.dockedSize, 1, t);
            pose.turn = (1 - t) * sway;
            const isScanned = detail > 0 && detail < 1;
            const front = pose.bottom + (isScanned ? detail : solid) * tallest * pose.size;
            const line = (kitchenPlace.y + front / CITY_BLOCK) * city.scale;
            cut.constant = solid === 1 ? EVERYTHING : line;
            underScan.constant = isScanned ? line : EVERYTHING;
            overScan.constant = isScanned ? -line : EVERYTHING;
            return front;
        },

        /** Puts the sketch of the city on its way to the plate, where it is as tall as the world that will take its place. */
        moveSketch(sketch: THREE.Object3D) {
            const t = soften(flight.value);
            const width = lerp(city.world.scale, SKETCH_WIDTH / CITY_BLOCK, t);
            const height = lerp(city.world.scale, tallest / SKETCH_ROWS / CITY_BLOCK, t);
            sketch.scale.set(width, height, width);
            const bob = (sketch.position.y - city.world.middle[1]) * (1 - t);
            const bottom = kitchenPlace.y + pose.bottom / CITY_BLOCK + bob;
            sketch.position.set(0, bottom - worldHeight.bottom * height, kitchenPlace.z + pose.z / CITY_BLOCK);
            sketch.rotation.y = pose.turn;
        },

        /** Height from which the lines of the sketch can still be seen, in its own blocks. */
        get sketchLevel() { return solid > 0 ? worldHeight.bottom + solid * SKETCH_ROWS : -99; },

        /**
         * Moves the camera of the page from its place at the city to the camera of the kitchen.
         * @param root - the kitchen, in whose blocks the other camera is counted
         */
        moveCamera(camera: THREE.PerspectiveCamera, own: THREE.PerspectiveCamera, root: THREE.Object3D) {
            const t = soften(flight.value);
            const there = own.position.clone().applyMatrix4(root.matrixWorld);
            camera.position.lerp(there, t);
            camera.position.y += Math.sin(Math.PI * t) * journey.cameraJump * city.scale;
            camera.quaternion.slerp(own.quaternion, t);
            camera.fov = lerp(camera.fov, kitchenView.fov, t);
            camera.near = lerp(camera.near, kitchenView.near, t);
            const shiftX = lerp(city.view.shift, 0, t);
            camera.setViewOffset(camera.aspect, 1, -shiftX * camera.aspect, -kitchenView.shiftY * t, camera.aspect, 1);
        },
    };
}
