import { Light, Line, Points } from 'three';
import type { Material, PointsMaterial } from 'three';
import { camera as cameraConfig, easterEggs, warp as warpConfig } from '../config/settings.ts';
import type { SolarNo } from '../config/systems.ts';
import { createCameraRig, nextPlanetIndex } from './camera/cameraRig.ts';
import type { CameraMode } from './camera/cameraRig.ts';
import { createCityModel } from './city/cityModel.ts';
import { nextFrame } from './breaks.ts';
import type { CityModel } from './city/cityModel.ts';
import { createCityVisit } from './city/cityVisit.ts';
import { createWarpStars, createWarpTransition } from './camera/warpTransition.ts';
import { isMotionReduced } from '../lib/reducedMotion.ts';
import { createStore } from '../lib/store.ts';
import type { Courier } from './courier/createCourier.ts';
import type { Kitchen } from './kitchen/createKitchen.ts';
import { createEngine } from './engine.ts';
import { createTargetHud } from './hud/targetHud.ts';
import { createPlanetDrag } from './input/planetDrag.ts';
import { createPlanetPicker } from './input/planetPicker.ts';
import { addLights } from './backdrop.ts';
import { createRenderLoop } from './loop.ts';
import { createConstellations } from './world/constellation.ts';
import { createStationLine } from './hud/stationLine.ts';
import { loadSpacecraft } from './world/solarSystem.ts';
import { createSurfaceView } from './world/surfaceView.ts';
import { createStarfield } from './backdrop.ts';
import { createSystemLoader } from './systemLoader.ts';
import type { LoadedSystem } from './systemLoader.ts';

/** State of the scene visible to the interface. A new object is made only on a change. */
export interface SolarSnapshot {
    /** The system shown: 1 is the Sun, 2 is the black hole. */
    solarNo: SolarNo;
    /** Index of the tracked body in the system; 0 is the central body. */
    targetIndex: number;
    /** Id of the tracked body from config/systems.ts; null until anything has loaded. */
    bodyId: string | null;
    mode: CameraMode;
    /** The camera is moving or a warp is going on, so the controls are blocked. */
    isBusy: boolean;
    /** From the click on "Next Solar System" to the end of the warp. */
    isWarping: boolean;
    /** The old system has already flown away, and the new one has not shown up yet. */
    isBetweenSystems: boolean;
    /** Index of the constellation of reviews that the camera looks at. */
    skyIndex: number;
    lowQuality: boolean;
    /** The spacecraft that visits the close planet is chosen, so its panel is shown in place of the renders. */
    isVisitorShown: boolean;
    /** The camera is at the city behind the commission window, or on the way there or back. */
    isAway: boolean;
    /** The city is built, so one can fly there and open the kitchen. */
    hasCity: boolean;
    /** The city could not be built. */
    hasNoCity: boolean;
    /** The ships that carry chosen renders to the Commission button are ready. */
    hasCourier: boolean;
    /** Ids of the bodies whose models are already loaded (progress on the entry screen). */
    loadedIds: string[];
    /** Both systems are loaded and warmed up, so one can start. */
    isLoaded: boolean;
    hasError: boolean;
}

export type SolarScene = ReturnType<typeof createSolarScene>;

/**
 * The whole 3D scene behind one interface: the UI reads the state (`subscribe`, `getSnapshot`) and sends commands.
 * The scene starts loading both systems by itself.
 * @param linkedWorld - code of a world from a link, which waits in the kitchen
 */
export function createSolarScene(container: HTMLElement, linkedWorld: string | null = null) {
    const engine = createEngine(container);
    const store = createStore<SolarSnapshot>({
        solarNo: 1,
        targetIndex: 0,
        bodyId: null,
        mode: 'overview',
        isBusy: false,
        isWarping: false,
        isBetweenSystems: false,
        skyIndex: 0,
        lowQuality: engine.isLowQuality,
        isVisitorShown: false,
        isAway: false,
        hasCity: false,
        hasNoCity: false,
        hasCourier: false,
        loadedIds: [],
        isLoaded: false,
        hasError: false,
    });
    let activeSystem: LoadedSystem | null = null;
    let isWarping = false;
    let destination: string | null = null;
    let disposed = false;
    let city: CityModel | null = null;
    let kitchen: Promise<Kitchen> | null = null;
    let courier: Courier | null = null;

    const { scene, camera, renderer } = engine;
    addLights(scene);
    const starfield = createStarfield();
    const warp = createWarpTransition(warpConfig, isMotionReduced);
    const warpStars = createWarpStars(warpConfig.stars);
    scene.add(starfield.points, warpStars.object);

    const loader = createSystemLoader({
        renderer,
        scene,
        camera,
        warpStars,
        onBodyLoaded: (id) => store.update({ loadedIds: [...store.getSnapshot().loadedIds, id] }),
    });
    const cameraRig = createCameraRig({ camera, controls: engine.orbit, config: cameraConfig, onChange: () => publish(), isReduced: isMotionReduced });
    const getBodies = () => activeSystem?.bodies ?? [];
    const isStill = () => activeSystem !== null && !isWarping && !cameraRig.isBusy();
    const cityVisit = createCityVisit({ camera, scene, starfield: starfield.points, canLeave: isStill, onChange: () => publish() });
    const canInteract = () => isStill() && !cityVisit.active;
    const hud = createTargetHud({ camera, cameraRig, scene, getBodies, isWarping: () => isWarping });
    const picker = createPlanetPicker({ engine, cameraRig, getBodies, canInteract });
    const surfaceView = createSurfaceView({ camera, cameraRig, scene, getBodies });
    const constellations = createConstellations({ camera, cameraRig, starMaterial: starfield.material });
    scene.add(constellations.object);
    const planetDrag = createPlanetDrag({
        canvas: renderer.domElement,
        canDrag: () => cameraRig.mode === 'focused',
        onRotate: surfaceView.rotate,
    });
    const loop = createRenderLoop({
        engine,
        cameraRig,
        hud,
        picker,
        surfaceView,
        stationLine: createStationLine({ camera, cameraRig, getSystem: () => activeSystem }),
        constellations,
        warp,
        warpStars,
        starfield,
        cityVisit,
        getCourier: () => courier,
        getSystem: () => activeSystem,
    });

    /**
     * Copies the state of the camera and the system into the snapshot.
     */
    function publish() {
        store.update({
            ...(activeSystem && {
                solarNo: activeSystem.solarNo,
                targetIndex: cameraRig.targetIndex,
                bodyId: activeSystem.bodies[cameraRig.targetIndex].id,
            }),
            mode: cameraRig.mode,
            isVisitorShown: store.getSnapshot().isVisitorShown && cameraRig.mode === 'focused',
            skyIndex: cameraRig.skyIndex,
            isBusy: cameraRig.isBusy() || isWarping || cityVisit.active,
            isAway: cityVisit.active,
            isWarping,
        });
    }

    function reportError(error: unknown) {
        console.error(error);
        store.update({ hasError: true });
    }

    /**
     * Shows a system, connects it to the camera and starts the loop.
     */
    async function showSystem(solarNo: SolarNo) {
        const system = await loader.prepare(solarNo);
        await loader.warm(system);
        if (disposed) return;
        activeSystem = system;
        cameraRig.setBodies(system.bodies);
        loop.start();
    }

    /**
     * Adds the city when both systems are ready. Without it the commission window stays over the system.
     */
    async function addCity(building: ReturnType<typeof cityVisit.build>) {
        const [blocks, spacecraft] = await Promise.all([building, loadSpacecraft()]);
        const model = createCityModel(blocks, spacecraft);
        if (disposed) return;
        cityVisit.use(model);
        scene.add(model.root);
        await loader.warmGroup(model.root);
        city = model;
        store.update({ hasCity: true });
    }

    /**
     * Prepares the ships for chosen renders. Nothing else waits for them, and without them the number on the button grows at once.
     */
    async function addCourier() {
        const [{ loadCourier }, spacecraft] = await Promise.all([import('./courier/createCourier.ts'), loadSpacecraft()]);
        const ready = await loadCourier({ renderer, spacecraft });
        if (disposed) {
            ready.dispose();
            return;
        }
        if (!engine.isSoftware) await ready.warm();
        if (disposed) {
            ready.dispose();
            return;
        }
        courier = ready;
        store.update({ hasCourier: true });
    }

    /**
     * Downloads the kitchen during the flight to the city and builds it there after the landing, so nothing stops the flight.
     */
    async function addKitchen(model: CityModel) {
        const [{ createKitchen }, files] = await Promise.all([
            import('./kitchen/createKitchen.ts'),
            import('./kitchen/files.ts').then(({ loadKitchenFiles }) => loadKitchenFiles()),
        ]);
        while (!cityVisit.isThere && !disposed) await nextFrame();
        const ready = await createKitchen({ renderer, city: model, files, linkedWorld });
        if (disposed) ready.dispose();
        else cityVisit.addKitchen(ready);
        return ready;
    }

    /** Prepares the kitchen, once. When something fails, the next call tries again. */
    function prepareKitchen() {
        if (!city) return Promise.reject(new Error('There is no city yet'));
        kitchen ??= addKitchen(city).catch((error) => {
            kitchen = null;
            throw error;
        });
        return kitchen;
    }

    /**
     * Start: prepares both systems one after another, then shows the first one and sets the camera for the flight in.
     */
    async function boot() {
        const building = cityVisit.build();
        building.catch(() => {});
        for (const solarNo of [1, 2] as const) {
            const system = await loader.prepare(solarNo);
            if (disposed) return;
            await loader.warm(system);
            if (disposed) return;
            engine.render();
            scene.remove(system.root);
        }
        await showSystem(1);
        if (disposed) return;
        cameraRig.waitForEntry();
        store.update({ isLoaded: true });
        await addCity(building).catch((error) => {
            if (disposed) return;
            console.error(error);
            store.update({ hasNoCity: true });
        });
        if (!disposed) await addCourier().catch(console.error);
    }

    /**
     * Swaps the system in the middle of the warp, when no planets are visible.
     */
    async function swapSystem() {
        const next = store.getSnapshot().solarNo === 1 ? 2 : 1;
        if (activeSystem) scene.remove(activeSystem.root);
        activeSystem = null;
        await showSystem(next);
        warp.arrive();
        store.update({ isBetweenSystems: false });
    }

    function startWarp() {
        store.update({ isBetweenSystems: true });
        warp.start({
            onCruise: () => swapSystem().catch(reportError),
            onDone: () => {
                isWarping = false;
                publish();
                const index = getBodies().findIndex((body) => body.id === destination);
                destination = null;
                if (index > 0) cameraRig.select(index);
            },
        });
    }

    /**
     * Frees the GPU memory: systems, stars, lights and the renderer.
     */
    function releaseGpu() {
        loader.dispose();
        kitchen?.then((ready) => ready.dispose(), () => {});
        cityVisit.dispose();
        courier?.dispose();
        constellations.dispose();
        scene.traverse((node) => {
            if (node instanceof Light) node.dispose();
            if (!(node instanceof Points || node instanceof Line)) return;
            node.geometry.dispose();
            (node.material as PointsMaterial).map?.dispose();
            (node.material as Material).dispose();
        });
        engine.dispose();
    }

    function leaveSystem() {
        if (!canInteract()) return;
        isWarping = true;
        publish();
        if (!cameraRig.setFocus(false, { then: startWarp })) startWarp();
    }

    const booting = boot().catch((error) => {
        if (!disposed) reportError(error);
    });

    return {
        subscribe: store.subscribe,
        getSnapshot: store.getSnapshot,

        /** Whether a window covers the whole page, so the scene does not have to be drawn. */
        setCovered: loop.setCovered,

        /** Flight into the system from the entry screen. */
        enter() {
            cameraRig.enter();
        },

        /** From the entry screen straight to the city, which has to be ready (`hasCity`). The system is not shown on the way. */
        enterCity() {
            cameraRig.enter({ isInstant: true });
            cameraRig.update(0);
            cityVisit.startAtStreaks();
        },

        /** Flight to the body with the given index; `fast` shortens the flight (planet bar). */
        select(index: number, options?: { fast?: boolean }) {
            if (canInteract()) cameraRig.select(index, options);
        },

        /** Flight to the next planet of the system. */
        next() {
            if (canInteract()) cameraRig.select(nextPlanetIndex(getBodies(), cameraRig.targetIndex));
        },

        /** Flight to the previous planet of the system. */
        previous() {
            if (canInteract()) cameraRig.select(nextPlanetIndex(getBodies(), cameraRig.targetIndex, -1));
        },

        /** Going back to the orbit around the central body. */
        showOverview() {
            if (canInteract()) cameraRig.showOverview();
        },

        /** Flight above the system, to the constellation of reviews with this index. */
        showStars(index = 0) {
            if (canInteract()) cameraRig.showStars(index);
        },

        /** Zooms in on the tracked planet or zooms the camera out. */
        setFocus(focused: boolean) {
            if (canInteract()) cameraRig.setFocus(focused);
        },

        /** Warp to the other system; from the close view it first zooms the camera out. */
        nextSolar() {
            leaveSystem();
        },

        /** Flight to a planet by its id, also when it is in the other system. */
        flyTo(bodyId: string) {
            if (!canInteract()) return;
            const index = getBodies().findIndex((body) => body.id === bodyId);
            if (index >= 0) {
                cameraRig.select(index);
                return;
            }
            destination = bodyId;
            leaveSystem();
        },

        /** Mapped part of the followed planet, from 0 to 1; null when it has renders. It changes on every frame. */
        mappedPart() {
            const { bodyId } = store.getSnapshot();
            return activeSystem?.surveys.find((survey) => survey.bodyId === bodyId)?.mapped ?? null;
        },

        /** Flies to the city that shows the steps of a commission; null flies back to the system. */
        showCity(step: number | null) {
            cityVisit.show(step);
            if (step !== null && city) prepareKitchen().catch(() => {});
        },

        /** The kitchen, ready to be opened. It is prepared from the moment when the flight to the city starts. */
        openKitchen: prepareKitchen,

        /** The ships for chosen renders, when they are ready (`hasCourier`). */
        getCourier: () => courier,

        /** Turns the close planet to the place of its render with this index. */
        showRender(index: number) {
            surfaceView.showRender(index);
        },

        /** Chooses the spacecraft that visits the close planet, or goes back to the renders of the planet. */
        showVisitor(isShown: boolean) {
            store.update({ isVisitorShown: isShown && cameraRig.mode === 'focused' });
        },

        /** Lights up the star of the review with this index, in the constellation that the camera looks at. */
        showReview(index: number) {
            constellations.showReview(index);
        },

        /** The low quality mode turns the effects (bloom) off and lowers the resolution of the scene. */
        setLowQuality(lowQuality: boolean) {
            engine.setLowQuality(lowQuality);
            store.update({ lowQuality: engine.isLowQuality });
        },

        /** A short flash of the stars (easter egg after visiting all planets). */
        flashStars() {
            const { material } = starfield;
            const base = material.size;
            material.size = base * easterEggs.starFlashScale;
            setTimeout(() => {
                material.size = base;
            }, easterEggs.starFlashDuration * 1000);
        },

        /** Stops the scene and releases the resources. Loading that is still going on finishes in the background, then leaves the memory. */
        dispose() {
            if (disposed) return booting;
            disposed = true;
            loop.stop();
            cityVisit.cancel();
            planetDrag.dispose();
            renderer.domElement.remove();
            return booting.then(releaseGpu);
        },

        /** Three.js objects for the e2e tests (`?test`). */
        debug: { scene, camera, renderer },
    };
}
