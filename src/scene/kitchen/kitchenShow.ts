import * as THREE from 'three';
import { cooking, journey as journeySettings, shapes } from '../../config/kitchen.ts';
import { isMotionReduced } from '../../lib/reducedMotion.ts';
import { nextFrame } from '../breaks.ts';
import type { CityModel } from '../city/cityModel.ts';
import { CITY_LAYER } from '../city/cityVisit.ts';
import { mainBlocks, takeCensus } from './census.ts';
import type { createDrops } from './drops.ts';
import type { createGroundMesh } from './groundMesh.ts';
import type { createKitchenCamera } from './kitchenCamera.ts';
import type { createKitchenJourney } from './kitchenJourney.ts';
import type { createMiniature } from './miniature.ts';
import { takePicture } from './picture.ts';
import type { PlateWorld } from './plateWorld.ts';
import type { createProps } from './props.ts';
import type { createBrushRing, createGlow, createLights } from './stage.ts';
import type { PackedWorld } from './worldLink.ts';

/** The cooked world as the commission needs it. */
export interface CookedWorld {
    name: string;
    shape: string;
    blocks: string;
    picture: Blob;
    link: PackedWorld;
}

interface KitchenShowDeps {
    renderer: THREE.WebGLRenderer;
    city: CityModel;
    journey: ReturnType<typeof createKitchenJourney>;
    camera: ReturnType<typeof createKitchenCamera>;
    root: THREE.Object3D;
    world: THREE.Object3D;
    miniature: ReturnType<typeof createMiniature>;
    plateModel: THREE.Object3D;
    drops: ReturnType<typeof createDrops>;
    glow: Pick<ReturnType<typeof createGlow>, 'group' | 'setPower'>;
    ring: Pick<ReturnType<typeof createBrushRing>, 'mesh'>;
    lights: Pick<ReturnType<typeof createLights>, 'group' | 'follow'>;
    groundMesh: Pick<ReturnType<typeof createGroundMesh>, 'draw'>;
    props: Pick<Awaited<ReturnType<typeof createProps>>, 'land' | 'draw' | 'isFalling'>;
    simulation: PlateWorld;
    store: { getSnapshot: () => { shape: number; name: string } };
    packed: () => Promise<PackedWorld>;
}

/** How deep the plate waits before it comes up, in blocks. */
const PLATE_DEPTH = 24;

/**
 * Places the world on its way between the harbor and the plate, keeps its shadows fresh, and turns it into the ordered picture and miniature.
 */
export function createKitchenShow({
    renderer, city, journey, camera, root, world, miniature, plateModel, drops, glow, ring, lights, groundMesh, props, simulation, store, packed,
}: KitchenShowDeps) {
    const { ground, trees } = simulation;
    let isOpen = false;
    let isKept = false;
    let isPacked = false;
    /** The plate comes up from under the pad when the kitchen is ready. */
    let rise = 0;
    let shadowTime = 0;
    let lastPose = '';
    let isShadowOld = true;
    /** Ends the order: with true when the miniature is ready, with false when the visitor came back to cook. */
    let endOrder: ((isPacked: boolean) => void) | null = null;

    /** Puts the hologram and the real world in their places on the way. */
    function place(dt: number, seconds: number) {
        const sway = 0.5 + Math.sin(seconds * 0.12) * 0.35;
        const front = journey.update(dt, { isOpen, isKept, isPacked: isPacked || (isKept && !isOpen) }, isMotionReduced(), sway, ground.tallest);
        const { bottom, z, size, turn } = journey.pose;
        const { way, solid, detail, scan } = journey;
        if (isPacked && detail === 0) {
            endOrder?.(true);
            endOrder = null;
        }
        rise = Math.min(1, rise + dt / 0.8);
        plateModel.position.y = PLATE_DEPTH * (rise - 1) ** 3;
        for (const part of [world, miniature.mesh, drops.group]) {
            part.position.set(0, bottom, z);
            part.scale.setScalar(size);
            part.rotation.y = turn;
        }
        miniature.mesh.visible = solid > 0 && detail < 1;
        world.visible = solid > 0 && detail > 0;
        drops.group.visible = solid > 0;
        glow.setPower(scan > 1e-6 ? scan : 0);
        lights.follow(z, THREE.MathUtils.lerp(journeySettings.dockedLight, 1, way ** 4));
        if (solid > 0 && way < 1) isShadowOld = true;
        glow.group.position.set(0, front, z);
        glow.group.scale.setScalar(size);
        if (way > 0 || solid > 0) journey.moveSketch(city.world);
        if (solid > 0) city.cutSketch(journey.sketchLevel);
        city.world.visible = solid < 1;
        city.drones.visible = way === 0 && solid === 0;
    }

    /** Draws what has changed on the ground. Under falling trees the shadows are always fresh, or a tree would stand in its own old shadow. */
    function draw(budget: number, dt = 0) {
        const isGroundNew = groundMesh.draw(budget);
        const areTreesNew = props.draw(dt);
        isShadowOld ||= isGroundNew || areTreesNew;
        const now = performance.now();
        const pose = [journey.way, journey.solid, journey.detail].join();
        const isMoving = pose !== lastPose;
        lastPose = pose;
        const isTooEarly = !props.isFalling && now - shadowTime < cooking.shadowEvery;
        if (!isMoving && (!isShadowOld || isTooEarly)) return;
        renderer.shadowMap.needsUpdate = true;
        isShadowOld = false;
        shadowTime = now;
    }

    /** Opens the kitchen over the plate or leaves it for the harbor. */
    function setOpen(open: boolean) {
        isOpen = open;
        if (!open) return;
        isPacked = false;
        endOrder?.(false);
        endOrder = null;
    }

    /** Whether the kitchen stays as an ordered world in the harbor. */
    function keep(kept: boolean) {
        isKept = kept;
        if (!kept) isPacked = false;
    }

    /** The world for the commission, with its picture. In the meantime a scan turns it into the miniature for the harbor. Gives null when the visitor comes back before the end. */
    async function order(): Promise<CookedWorld | null> {
        const { shape, name } = store.getSnapshot();
        simulation.finish();
        props.land();
        draw(Infinity);
        miniature.build(ground, trees);
        renderer.shadowMap.needsUpdate = true;
        const hidden = [miniature.mesh, glow.group, ring.mesh, drops.group];
        const wasVisible = hidden.map(({ visible }) => visible);
        for (const node of hidden) node.visible = false;
        const caption = { name, shape: shapes[shape].name };
        let taken: Promise<Blob>;
        try {
            taken = takePicture({ renderer, root, from: camera.camera.position, middle: camera.middle, ground, trees }, caption, CITY_LAYER);
        } finally {
            hidden.forEach((node, i) => { node.visible = wasVisible[i]; });
        }
        const scanned = new Promise<boolean>((resolve) => { endOrder = resolve; });
        await nextFrame();
        await nextFrame();
        isPacked = true;
        try {
            const [picture, isDone] = await Promise.all([taken, scanned]);
            return isDone ? { ...caption, blocks: mainBlocks(takeCensus(ground)), picture, link: await packed() } : null;
        } catch (error) {
            isPacked = false;
            throw error;
        }
    }

    return {
        /** Whether the kitchen is open over the plate. */
        get isOpen() { return isOpen; },

        place,
        draw,
        setOpen,
        keep,
        order,
    };
}
