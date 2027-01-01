import * as THREE from 'three';
import { brushes, cooking, journey as journeySettings, plate, shapes } from '../../config/kitchen.ts';
import type { JarName, ShapingTool, Tool } from '../../config/kitchen.ts';
import { memorize, recall } from '../../lib/memory.ts';
import { isMotionReduced } from '../../lib/reducedMotion.ts';
import { createStore } from '../../lib/store.ts';
import { createBreaks, nextFrame } from '../breaks.ts';
import type { CityModel } from '../city/cityModel.ts';
import { CITY_LAYER } from '../city/cityVisit.ts';
import { describeDish, mainBlocks, takeCensus, ticketRows } from './census.ts';
import type { TicketRow } from './census.ts';
import { createDrops } from './drops.ts';
import type { KitchenFiles } from './files.ts';
import { columnOf, createGround, lowestAtEdge, rowOf } from './ground.ts';
import { createGroundMesh } from './groundMesh.ts';
import { createGuide, guideSize } from './guide.ts';
import type { Glance } from './guide.ts';
import { createHistory } from './history.ts';
import type { Dish } from './history.ts';
import { createKitchenCamera } from './kitchenCamera.ts';
import { CITY_BLOCK, createKitchenJourney, kitchenPlace } from './kitchenJourney.ts';
import { createLinkDesk } from './linkDesk.ts';
import { createMiniature } from './miniature.ts';
import { takePicture } from './picture.ts';
import { TICK, createPlateWorld } from './plateWorld.ts';
import { createProps } from './props.ts';
import { createBag, fitsShape, recipes } from './recipes.ts';
import type { Recipe } from './recipes.ts';
import { createRiverSearch } from './riverSearch.ts';
import { packWorld, unpackWorld } from './savedWorld.ts';
import { createBrushRing, createGlow, createLights, createPlateModel } from './stage.ts';
import type { OpenedWorld, PackedWorld } from './worldLink.ts';
import { SEEDS, brushNumber } from './worldLog.ts';
import type { Point, Stroke, WorldLog } from './worldLog.ts';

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

/** The cooked world as the commission needs it. */
export interface CookedWorld {
    name: string;
    shape: string;
    blocks: string;
    picture: Blob;
    link: PackedWorld;
}

interface Deps {
    renderer: THREE.WebGLRenderer;
    city: CityModel;
    files: KitchenFiles;
    /** Code of a world from a link, which goes on the plate at the start. */
    linkedWorld?: string | null;
}

const isShaping = (tool: Tool): tool is ShapingTool => tool === 'raise' || tool === 'dig' || tool === 'smooth';
const { detail } = plate;
const MEMORY_KEY = 'solaris-world';
/** How deep the plate waits before it comes up, in blocks. */
const PLATE_DEPTH = 24;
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

    let recipe: Dish['recipe'] = null;
    let log: WorldLog | null = null;
    /** Time that has not been played yet, in seconds. */
    let lateness = 0;
    /** The plate comes up from under the pad when the kitchen is ready. */
    let rise = 0;
    let isOpen = false;
    let isKept = false;
    let isPacked = false;
    /** Ends the order: with true when the miniature is ready, with false when the visitor came back to cook. */
    let endOrder: ((isPacked: boolean) => void) | null = null;
    let isPouring = false;
    let pouringLevel = 0;
    let pointer: { x: number; y: number } | null = null;
    let aim = -1;
    let ticketTime = 0;
    let shadowTime = 0;
    let lastPose = '';
    let isShadowOld = true;
    let guideCanvas: HTMLCanvasElement | null = null;
    const history = createHistory(ground, trees);
    const plateState = { ground, trees, heights: files.heights };
    let isUnsaved = false;
    /** The link to the world on the plate, or null when it has to be packed again. */
    let packing: Promise<PackedWorld> | null = null;
    const drawRecipe = createBag(recipes);
    let drawHere = drawRecipe;
    let shapeOfBag = -1;

    /** Puts a clean shape on the plate, and with a recipe starts to cook it. */
    function begin(shape: number, drawn: Recipe | null) {
        const seed = drawn ? Math.floor(Math.random() * SEEDS) : 0;
        log = { shape, recipe: drawn ? recipes.indexOf(drawn) : -1, seed, strokes: [] };
        packing = null;
        drops.clear();
        recipe = simulation.start(log, store.getSnapshot().kinds.water);
        store.update({ shape, isServed: false, accuracy: null });
        writeTicket();
    }

    function writeTicket() {
        const rows = ticketRows(takeCensus(ground), ground.waterKind, trees.placed.length);
        const { ticket } = store.getSnapshot();
        const isSame = rows.length === ticket.length && rows.every(({ name, amount }, i) => name === ticket[i].name && amount === ticket[i].amount);
        const title = !store.getSnapshot().isServed && { name: recipe?.name ?? '', note: recipe?.note ?? '' };
        store.update({ ...title, ...(!isSame && { ticket: rows }) });
    }

    /** Ends everything that moves on the plate. */
    function settle() {
        simulation.finish();
        log = history.withoutEmptyStroke(log);
    }

    /** Saves the plate for Undo. Everything that moves ends first, unless a new world replaces it. */
    function remember(isReplaced = false) {
        const isCooking = isReplaced && simulation.isCooking;
        if (!isCooking) settle();
        packing = null;
        history.remember({ shape: store.getSnapshot().shape, recipe, log }, isCooking);
        store.update({ canUndo: true });
        isUnsaved = true;
    }

    /** Remembers the plate for the next visit. */
    function save() {
        isUnsaved = false;
        packWorld({ shape: store.getSnapshot().shape, recipe, log }, plateState).then((text) => memorize(MEMORY_KEY, text), console.error);
    }

    /** Puts the world from the last visit on the plate. */
    async function bringBack() {
        const text = recall(MEMORY_KEY);
        const dish = text && await unpackWorld(text, plateState);
        if (!dish) return;
        ({ recipe, log } = dish);
        if (!log) simulation.drain();
        store.update({ shape: dish.shape, kinds: { ...store.getSnapshot().kinds, water: ground.waterKind } });
        writeTicket();
    }

    function undo() {
        if (store.getSnapshot().isServed) return;
        const dish = history.undo();
        if (!dish) return;
        isPouring = false;
        packing = null;
        simulation.stop();
        drops.clear();
        ({ recipe, log } = dish);
        if (dish.isCooking && log) simulation.start(log, ground.waterKind);
        isUnsaved = true;
        store.update({ canUndo: !history.isEmpty, shape: dish.shape, accuracy: null });
        writeTicket();
    }

    function cook(shape: number, drawn: Recipe) {
        remember(true);
        begin(shape, drawn);
    }

    /** The place under the mouse for the next point of the stroke, or null when the stroke is over. */
    function nextPoint(): Point | null {
        return isPouring && aim >= 0 ? [columnOf(aim) >> 1, rowOf(aim) >> 1] : null;
    }

    function startStroke() {
        const first = nextPoint();
        if (!first) return;
        const { tool, kinds, size } = store.getSnapshot();
        const stroke: Stroke = { brush: brushNumber(tool, tool in kinds ? kinds[tool as JarName] : 0), size, points: [first] };
        const before = log ?? { shape: 0, recipe: -1, seed: 0, strokes: [] };
        simulation.paintWith(before, stroke, nextPoint);
        if (log) log = { ...log, strokes: [...log.strokes, stroke] };
    }

    function moveBrush() {
        const { tool, size, isServed } = store.getSnapshot();
        const canCook = journey.isThere && isOpen && !isServed;
        if (!canCook || !pointer) {
            aim = -1;
        } else if (isPouring && isShaping(tool) && aim >= 0) {
            const under = camera.pick(pointer.x, pointer.y, pouringLevel);
            if (under >= 0) aim = under;
        } else {
            aim = camera.pick(pointer.x, pointer.y);
        }
        ring.mesh.visible = aim >= 0;
        if (aim < 0) return;
        ring.lay(aim, size);
        if (!isPouring) return;
        if (!simulation.isPainting) startStroke();
        store.update({ hasPoured: true });
    }

    /** Moves everything on the plate by one frame. */
    function simulate(dt: number) {
        moveBrush();
        lateness = Math.min(lateness + dt, MOST_TICKS * TICK);
        for (; lateness >= TICK; lateness -= TICK) simulation.tick();
        drops.update(dt);
        drops.draw();
        groundMesh.time.value += dt;
        if (isUnsaved && !isPouring && !simulation.isMoving) save();
        if (!packing && !simulation.isMoving && store.getSnapshot().isServed) packed().catch(console.error);
        ticketTime += dt * 1000;
        if (ticketTime < cooking.ticketEvery) return;
        ticketTime = 0;
        writeTicket();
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

    function moveGuide(dt: number) {
        guide.update(dt, { angle: camera.angle, isCooking: simulation.isCooking, isServed: store.getSnapshot().isServed, pointer });
        store.update({ isGuideAway: guide.isAway });
        if (guideCanvas) guide.draw(renderer, guideCanvas);
    }

    /** Puts the hologram and the real world in their places on the way. */
    function place(dt: number, seconds: number) {
        const sway = 0.5 + Math.sin(seconds * 0.12) * 0.35;
        const front = journey.update(dt, { isOpen, isKept, isPacked: isPacked || (isKept && !isOpen) }, isMotionReduced(), sway, ground.tallest);
        const { bottom, z, size, turn } = journey.pose;
        const { way, solid, detail: realPart, scan } = journey;
        if (isPacked && realPart === 0) {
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
        miniature.mesh.visible = solid > 0 && realPart < 1;
        world.visible = solid > 0 && realPart > 0;
        drops.group.visible = solid > 0;
        const power = scan > 1e-6 ? scan : 0;
        glow.setPower(power);
        lights.follow(z, THREE.MathUtils.lerp(journeySettings.dockedLight, 1, way ** 4));
        if (solid > 0 && way < 1) isShadowOld = true;
        glow.group.position.set(0, front, z);
        glow.group.scale.setScalar(size);
        if (way > 0 || solid > 0) journey.moveSketch(city.world);
        if (solid > 0) city.cutSketch(journey.sketchLevel);
        city.world.visible = solid < 1;
        city.drones.visible = way === 0 && solid === 0;
    }

    /** Puts the world from a link on the plate. The world that was there comes back with Undo. */
    async function openLinked(code: string) {
        const before = { shape: store.getSnapshot().shape, recipe, log };
        const { accuracy, ...dish } = await linkDesk.open(code, simulation, () => history.remember(before));
        ({ recipe, log } = dish);
        store.update({ shape: dish.shape, accuracy, canUndo: true, kinds: { ...store.getSnapshot().kinds, water: ground.waterKind } });
        writeTicket();
    }

    /** Finishes everything on the plate and packs it for a link, once for every world. A served world is packed ahead, because a big one takes a few seconds. */
    function packed() {
        settle();
        packing ??= linkDesk.pack({ shape: store.getSnapshot().shape, log }, simulation);
        return packing;
    }

    /** Draws everything once behind the window, a part at a time, so the first flight does not stop. Trees without copies are shown too, so their models are already on the GPU. */
    async function rehearse() {
        while (groundMesh.isBehind) {
            draw(cooking.drawBudget);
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

    begin(0, null);
    await bringBack().catch((error) => {
        console.error(error);
        begin(0, null);
    });
    if (linkedWorld) await openLinked(linkedWorld).catch(console.error);
    await rehearse();
    city.root.add(root);

    return {
        subscribe: store.subscribe,
        getSnapshot: store.getSnapshot,

        /** How far the camera is on the way from the harbor, from 0 to 1. */
        get way() { return journey.way; },

        /** Heights of the shapes, for their small pictures. */
        heights: files.heights,

        /** Listens to the mouse over this element and draws the guide on the canvas. Returns the function that stops it. */
        attach(surface: HTMLElement, canvas: HTMLCanvasElement) {
            const listeners = new AbortController();
            const { signal } = listeners;
            const point = ({ clientX, clientY }: PointerEvent) => { pointer = { x: clientX, y: clientY }; };
            const detach = camera.attach(surface, () => store.update({ hasTurned: true }));
            canvas.width = guideSize.width * 2;
            canvas.height = guideSize.height * 2;
            guideCanvas = canvas;
            surface.addEventListener('pointermove', point, { signal });
            surface.addEventListener('pointerleave', () => { if (!isPouring) pointer = null; }, { signal });
            surface.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
            surface.addEventListener('pointerdown', (event) => {
                point(event);
                if (event.button !== 0 || !journey.isThere || store.getSnapshot().isServed) return;
                aim = camera.pick(event.clientX, event.clientY);
                if (aim < 0) return;
                remember();
                pouringLevel = ground.surface(aim);
                isPouring = true;
            }, { signal });
            for (const name of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(name, () => { isPouring = false; }, { signal });
            return () => {
                listeners.abort();
                detach();
                isPouring = false;
                if (guideCanvas === canvas) guideCanvas = null;
            };
        },

        /** Flies to the plate, or back to the harbor. */
        setOpen(open: boolean) {
            isOpen = open;
            if (open) {
                isPacked = false;
                endOrder?.(false);
                endOrder = null;
                return;
            }
            isPouring = false;
            pointer = null;
            if (isUnsaved) save();
        },

        /** An ordered world stands in the harbor in place of the hologram, until it is removed. */
        keep(kept: boolean) {
            isKept = kept;
            if (!kept) isPacked = false;
        },

        /** Moves the kitchen by one frame. It works only when the camera is at the city. */
        update(dt: number, seconds: number) {
            place(dt, seconds);
            if (isOpen) simulate(dt);
            else ring.mesh.visible = false;
            const isVisible = journey.way > 0 || journey.solid > 0;
            if (isVisible) draw(cooking.drawBudget, dt);
            const isAtPlate = isOpen && journey.way === 1;
            camera.update(isAtPlate, store.getSnapshot().isServed && !isMotionReduced());
            store.update({ isReady: journey.isThere && isOpen });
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
            packing = null;
            isUnsaved = true;
            ground.dirty.fill(1);
        },

        /** Sets the size of the brush. */
        setSize(size: number) {
            store.update({ size: Math.max(0, Math.min(brushes.sizes.length - 1, size)) });
        },

        /** Starts from the clean ground of this shape. */
        setShape(shape: number) {
            remember(true);
            begin(shape, null);
        },

        /** Clears the plate, but keeps the shape. */
        startOver() {
            remember(true);
            begin(store.getSnapshot().shape, null);
        },

        /** Cooks a random recipe on its own shape. */
        surprise() {
            const drawn = drawRecipe();
            const shape = shapes.findIndex(({ name }) => name === drawn.shape);
            cook(shape, drawn);
        },

        /** Cooks a random recipe on the shape that is already chosen. */
        surpriseHere() {
            const { shape } = store.getSnapshot();
            if (shapeOfBag !== shape) {
                const { name, top } = shapes[shape];
                const shore = (files.heights[shape][lowestAtEdge(ground.height, ground.isPlate)] / 255) * top;
                drawHere = createBag(recipes.filter((one) => fitsShape(one, name, shore < (one.sea ?? 0) * detail)));
                shapeOfBag = shape;
            }
            cook(shape, drawHere());
        },

        undo,

        /** Shows the finished world with its name. */
        serve() {
            const { shape } = store.getSnapshot();
            const described = recipe ?? describeDish(takeCensus(ground), shapes[shape].name, trees.placed.length);
            store.update({ name: described.name, note: described.note, isServed: true });
        },

        /** Goes back to cooking after serving. */
        goOnCooking() {
            store.update({ isServed: false });
            writeTicket();
        },

        /** Code of the world on the plate, for a link. */
        share: packed,

        /** The world for the commission, with its picture. In the meantime a scan turns it into the miniature for the harbor. Gives null when the visitor comes back before the end. */
        async order(): Promise<CookedWorld | null> {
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
            const taken = takePicture({ renderer, root, from: camera.camera.position, middle: camera.middle, ground, trees }, caption, CITY_LAYER);
            hidden.forEach((node, i) => { node.visible = wasVisible[i]; });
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
