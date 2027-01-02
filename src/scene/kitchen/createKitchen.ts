import * as THREE from 'three';
import { brushes, cooking, journey as journeySettings, plate, shapes } from '../../config/kitchen.ts';
import type { JarName, Tool } from '../../config/kitchen.ts';
import { isMotionReduced } from '../../lib/reducedMotion.ts';
import { createStore } from '../../lib/store.ts';
import { createBreaks, nextFrame } from '../breaks.ts';
import type { CityModel } from '../city/cityModel.ts';
import { CITY_LAYER } from '../city/cityVisit.ts';
import { createBrushStroke, isShaping } from './brushStroke.ts';
import { describeDish, takeCensus } from './census.ts';
import type { TicketRow } from './census.ts';
import { createDrops } from './drops.ts';
import type { KitchenFiles } from './files.ts';
import { createGround, lowestAtEdge } from './ground.ts';
import { createGroundMesh } from './groundMesh.ts';
import { createGuide, guideSize } from './guide.ts';
import type { Glance } from './guide.ts';
import { createKitchenCamera } from './kitchenCamera.ts';
import { createDish } from './kitchenDish.ts';
import { CITY_BLOCK, createKitchenJourney, kitchenPlace } from './kitchenJourney.ts';
import { createKitchenShow } from './kitchenShow.ts';
import type { CookedWorld } from './kitchenShow.ts';
import { createLinkDesk } from './linkDesk.ts';
import { createMiniature } from './miniature.ts';
import { TICK, createPlateWorld } from './plateWorld.ts';
import { createProps } from './props.ts';
import { createBag, fitsShape, recipes } from './recipes.ts';
import { createRiverSearch } from './riverSearch.ts';
import { createBrushRing, createGlow, createLights, createPlateModel } from './stage.ts';
import type { OpenedWorld } from './worldLink.ts';

export type { CookedWorld } from './kitchenShow.ts';

export type Kitchen = Awaited<ReturnType<typeof createKitchen>>;

/** State of the kitchen visible to the interface. */
interface KitchenSnapshot {
    tool: Tool;
    /** Chosen kind in every jar. */
    kinds: Record<JarName, number>;
    /** Size of the brush, from 0 to 2. */
    size: number;
    shape: number;
    /** Name and note of the recipe or of the visitor's own world. */
    name: string;
    note: string;
    ticket: TicketRow[];
    /** The hologram has already turned into a real world, so one can cook. */
    isReady: boolean;
    isServed: boolean;
    canUndo: boolean;
    /** What the visitor has already done with the mouse, so the guide does not explain it. */
    hasPoured: boolean;
    hasTurned: boolean;
    /** The guide is flying around and cannot talk. */
    isGuideAway: boolean;
    /** How well a world from a link was made again. Null for a world that was cooked here. */
    accuracy: OpenedWorld['accuracy'] | null;
}

interface Deps {
    renderer: THREE.WebGLRenderer;
    city: CityModel;
    files: KitchenFiles;
    /** Code of a world from a link, which goes on the plate at the start. */
    linkedWorld?: string | null;
}

const { detail } = plate;
/** Most ticks in one frame. A slow computer cooks slower, but it does not stop. */
const MOST_TICKS = 6;

/**
 * The kitchen: a round plate on the pad of the city, on which the client cooks a rough world. The hologram from the harbor flies here
 * and turns into real ground. The kitchen is a part of the scene of the city, so the page needs no second renderer.
 */
export async function createKitchen({ renderer, city, files, linkedWorld }: Deps) {
    const store = createStore<KitchenSnapshot>({
        tool: 'grass',
        kinds: { grass: 0, sand: 0, snow: 0, rock: 0, water: 0, lava: 0, trees: 0 },
        size: 1,
        shape: 0,
        name: '',
        note: '',
        ticket: [],
        isReady: false,
        isServed: false,
        canUndo: false,
        hasPoured: false,
        hasTurned: false,
        isGuideAway: false,
        accuracy: null,
    });
    const takeBreak = createBreaks();
    const journey = createKitchenJourney();
    const clipping = { clippingPlanes: [journey.cut, journey.underScan], clipShadows: true };
    const linkDesk = createLinkDesk({ heights: files.heights, models: files.props });
    const riverSearch = createRiverSearch(createGround());
    const simulation = createPlateWorld({ heights: files.heights, models: files.props, findRivers: riverSearch.find, onSteam: (cell) => drops.puff(cell) });
    const { ground, trees } = simulation;
    const drops = createDrops(simulation.falling, ground.surface);
    const groundMesh = createGroundMesh(ground, clipping);
    await takeBreak();
    const propMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, ...clipping });
    const props = await createProps(files.props, propMaterial, trees);
    await takeBreak();
    const camera = createKitchenCamera(ground);
    await takeBreak();
    const guide = createGuide(files.guide);
    await takeBreak();
    const plateModel = createPlateModel();
    await takeBreak();
    const glow = createGlow();
    const ring = createBrushRing(ground);
    const lights = createLights(city.root.scale.x / CITY_BLOCK);

    const world = new THREE.Group();
    world.add(groundMesh.group, props.group);
    const miniature = createMiniature(journeySettings.dockedBlock, { clippingPlanes: [journey.cut, journey.overScan], clipShadows: true });
    const root = new THREE.Group();
    root.scale.setScalar(1 / CITY_BLOCK);
    root.position.copy(kitchenPlace);
    root.add(world, miniature.mesh, plateModel, drops.group, lights.group, glow.group, ring.mesh);
    root.traverse((node) => {
        node.frustumCulled = false;
        node.layers.set(CITY_LAYER);
    });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.localClippingEnabled = true;

    /** Time that has not been played yet, in seconds. */
    let lateness = 0;
    let ticketTime = 0;
    let guideCanvas: HTMLCanvasElement | null = null;
    const drawRecipe = createBag(recipes);
    let drawHere = drawRecipe;
    let shapeOfBag = -1;
    const dish = createDish({ simulation, drops, linkDesk, store });
    const show = createKitchenShow({
        renderer, city, journey, camera, root, world, miniature, plateModel, drops, glow, ring, lights, groundMesh, props, simulation, store,
        packed: dish.packed,
    });
    const stroke = createBrushStroke({ store, ground, simulation, camera, ring, dish, isThere: () => journey.isThere, isOpen: () => show.isOpen });

    /** Moves everything on the plate by one frame. */
    function simulate(dt: number) {
        stroke.move();
        lateness = Math.min(lateness + dt, MOST_TICKS * TICK);
        for (; lateness >= TICK; lateness -= TICK) simulation.tick();
        drops.update(dt);
        drops.draw();
        groundMesh.time.value += dt;
        dish.saveWhenStill(stroke.isPouring);
        dish.packIfReady();
        ticketTime += dt * 1000;
        if (ticketTime < cooking.ticketEvery) return;
        ticketTime = 0;
        dish.writeTicket();
    }

    function moveGuide(dt: number) {
        guide.update(dt, { angle: camera.angle, isCooking: simulation.isCooking, isServed: store.getSnapshot().isServed, pointer: stroke.pointer });
        store.update({ isGuideAway: guide.isAway });
        if (guideCanvas) guide.draw(renderer, guideCanvas);
    }

    /** Draws everything once behind the window, a part at a time, so the first flight does not stop. Trees without copies are shown too, so their models are already on the GPU. */
    async function rehearse() {
        while (groundMesh.isBehind) {
            show.draw(cooking.drawBudget);
            await nextFrame();
        }
        for (const mesh of props.group.children) mesh.visible = true;
        const eye = new THREE.PerspectiveCamera();
        eye.layers.set(CITY_LAYER);
        const target = new THREE.WebGLRenderTarget(1, 1);
        const parts = [miniature.mesh, groundMesh.group, props.group, drops.group, plateModel, glow.group, ring.mesh];
        for (const output of [target, null]) {
            renderer.setRenderTarget(output);
            const compiling = renderer.compileAsync(root, eye);
            renderer.setRenderTarget(null);
            await compiling;
        }
        await renderer.compileAsync(guide.scene, guide.camera);
        for (const part of parts) {
            await nextFrame();
            for (const other of parts) other.visible = other === part;
            renderer.shadowMap.needsUpdate = true;
            renderer.setRenderTarget(target);
            renderer.render(root, eye);
            renderer.render(guide.scene, guide.camera);
            renderer.setRenderTarget(null);
        }
        for (const part of parts) part.visible = true;
        target.dispose();
    }

    dish.begin(0, null);
    await dish.bringBack().catch((error) => {
        console.error(error);
        dish.begin(0, null);
    });
    if (linkedWorld) await dish.openLinked(linkedWorld).catch(console.error);
    await rehearse();
    city.root.add(root);

    return {
        /** Listens to changes of the kitchen state. */
        subscribe: store.subscribe,

        /** Returns the current state of the kitchen. */
        getSnapshot: store.getSnapshot,

        /** How far the camera is on the way from the harbor, from 0 to 1. */
        get way() { return journey.way; },

        /** Heights of the shapes, for their small pictures. */
        heights: files.heights,

        /** Listens to the mouse over this element and draws the guide on the canvas. Returns the function that stops it. */
        attach(surface: HTMLElement, canvas: HTMLCanvasElement) {
            const detachCamera = camera.attach(surface, () => store.update({ hasTurned: true }));
            canvas.width = guideSize.width * 2;
            canvas.height = guideSize.height * 2;
            guideCanvas = canvas;
            const detachBrush = stroke.attach(surface);
            return () => {
                detachBrush();
                detachCamera();
                if (guideCanvas === canvas) guideCanvas = null;
            };
        },

        /** Flies to the plate, or back to the harbor. */
        setOpen(open: boolean) {
            show.setOpen(open);
            if (open) return;
            stroke.leave();
            dish.saveIfChanged();
        },

        /** An ordered world stands in the harbor in place of the hologram, until it is removed. */
        keep(kept: boolean) {
            show.keep(kept);
        },

        /** Moves the kitchen by one frame. It works only when the camera is at the city. */
        update(dt: number, seconds: number) {
            show.place(dt, seconds);
            if (show.isOpen) simulate(dt);
            else stroke.hideRing();
            const isVisible = journey.way > 0 || journey.solid > 0;
            if (isVisible) show.draw(cooking.drawBudget, dt);
            const isAtPlate = show.isOpen && journey.way === 1;
            camera.update(isAtPlate, store.getSnapshot().isServed && !isMotionReduced());
            store.update({ isReady: journey.isThere && show.isOpen });
            if (isAtPlate) moveGuide(dt);
        },

        /** Moves the camera of the page along the way. It starts from the pose that the camera already has. */
        moveCamera(eye: THREE.PerspectiveCamera) {
            if (journey.way > 0) journey.moveCamera(eye, camera.camera, root);
        },

        /** Chooses a tool or a jar, and with `kind` also what is taken from the jar. */
        setTool(tool: Tool, kind?: number) {
            if (kind === undefined || isShaping(tool)) {
                store.update({ tool });
                return;
            }
            store.update({ tool, kinds: { ...store.getSnapshot().kinds, [tool]: kind } });
            if (tool !== 'water' || ground.waterKind === kind) return;
            ground.waterKind = kind;
            dish.markChanged();
            ground.dirty.fill(1);
        },

        /** Sets the size of the brush. */
        setSize(size: number) {
            store.update({ size: Math.max(0, Math.min(brushes.sizes.length - 1, size)) });
        },

        /** Starts from the clean ground of this shape. */
        setShape(shape: number) {
            dish.remember(true);
            dish.begin(shape, null);
        },

        /** Clears the plate, but keeps the shape. */
        startOver() {
            dish.remember(true);
            dish.begin(store.getSnapshot().shape, null);
        },

        /** Cooks a random recipe on its own shape. */
        surprise() {
            const drawn = drawRecipe();
            const shape = shapes.findIndex(({ name }) => name === drawn.shape);
            dish.cook(shape, drawn);
        },

        /** Cooks a random recipe on the shape that is already chosen. */
        surpriseHere() {
            const { shape } = store.getSnapshot();
            if (shapeOfBag !== shape) {
                const { name, top } = shapes[shape];
                const shore = (files.heights[shape][lowestAtEdge(ground.height, ground.isPlate)] / 255) * top;
                drawHere = createBag(recipes.filter((recipe) => fitsShape(recipe, name, shore < (recipe.sea ?? 0) * detail)));
                shapeOfBag = shape;
            }
            dish.cook(shape, drawHere());
        },

        /** Takes back the last stroke or recipe. */
        undo() {
            if (dish.undo()) stroke.stop();
        },

        /** Shows the finished world with its name. */
        serve() {
            const { shape } = store.getSnapshot();
            const described = dish.recipe ?? describeDish(takeCensus(ground), shapes[shape].name, trees.placed.length);
            store.update({ name: described.name, note: described.note, isServed: true });
        },

        /** Goes back to cooking after serving. */
        goOnCooking() {
            store.update({ isServed: false });
            dish.writeTicket();
        },

        /** Code of the world on the plate, for a link. */
        share: () => dish.packed(),

        /** The world for the commission, with its picture. In the meantime a scan turns it into the miniature for the harbor. Gives null when the visitor comes back before the end. */
        async order(): Promise<CookedWorld | null> {
            return show.order();
        },

        /** Makes the guide look at places on the screen. */
        look: (glances: Glance[]) => guide.look(glances),

        /** Pokes the guide from the left (-1) or from the right (1). */
        poke: (side: 1 | -1) => guide.poke(side),

        /** Stops the worker and frees the memory that does not belong to the model of the city. */
        dispose() {
            linkDesk.dispose();
            riverSearch.dispose();
            guide.dispose();
            lights.dispose();
            props.dispose();
            groundMesh.dispose();
            propMaterial.dispose();
        },
    };
}
