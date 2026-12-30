import { Light, Line, Points } from 'three';
import type { Material, PointsMaterial } from 'three';
import { camera as cameraConfig, easterEggs, warp as warpConfig } from '../config/settings.ts';
import type { SolarNo } from '../config/systems.ts';
import { createCameraRig, nextPlanetIndex } from './camera/cameraRig.ts';
import type { CameraMode } from './camera/cameraRig.ts';
import { createWarpStars, createWarpTransition } from './camera/warpTransition.ts';
import { createStore } from '../lib/store.ts';
import { createEngine } from './engine.ts';
import { createTargetHud } from './hud/targetHud.ts';
import { createPlanetDrag } from './input/planetDrag.ts';
import { createPlanetPicker } from './input/planetPicker.ts';
import { addLights } from './backdrop.ts';
import { createRenderLoop } from './loop.ts';
import { createConstellations } from './world/constellation.ts';
import { createStationLine } from './hud/stationLine.ts';
import { createSurfaceView } from './world/surfaceView.ts';
import { createStarfield } from './backdrop.ts';
import { createSystemLoader } from './systemLoader.ts';
import type { LoadedSystem } from './systemLoader.ts';

/** Stan sceny widoczny dla interfejsu. Nowy obiekt powstaje tylko przy zmianie. */
export interface SolarSnapshot {
    /** Pokazany układ: 1 to Słońce, 2 to czarna dziura. */
    solarNo: SolarNo;
    /** Indeks śledzonego ciała w układzie; 0 to ciało centralne. */
    targetIndex: number;
    /** Id śledzonego ciała z config/systems.ts; null, dopóki nic się nie wczytało. */
    bodyId: string | null;
    mode: CameraMode;
    /** Trwa ruch kamery albo przelot, więc sterowanie jest zablokowane. */
    isBusy: boolean;
    /** Od kliknięcia „Next Solar System" do końca przelotu. */
    isWarping: boolean;
    /** Stary układ już odleciał, a nowy jeszcze się nie pojawił. */
    isBetweenSystems: boolean;
    /** Index of the constellation of reviews that the camera looks at. */
    skyIndex: number;
    lowQuality: boolean;
    /** Id ciał, których modele są już wczytane (postęp na ekranie wejścia). */
    loadedIds: string[];
    /** Oba układy są wczytane i rozgrzane, więc można zacząć. */
    isLoaded: boolean;
    hasError: boolean;
}

export type SolarScene = ReturnType<typeof createSolarScene>;

/**
 * Cała scena 3D za jednym interfejsem: interfejs czyta stan (`subscribe`, `getSnapshot`) i wysyła komendy.
 * Scena sama zaczyna wczytywać oba układy.
 */
export function createSolarScene(container: HTMLElement) {
    const store = createStore<SolarSnapshot>({
        solarNo: 1,
        targetIndex: 0,
        bodyId: null,
        mode: 'overview',
        isBusy: false,
        isWarping: false,
        isBetweenSystems: false,
        skyIndex: 0,
        lowQuality: false,
        loadedIds: [],
        isLoaded: false,
        hasError: false,
    });
    let activeSystem: LoadedSystem | null = null;
    let isWarping = false;
    let destination: string | null = null;
    let disposed = false;

    const engine = createEngine(container);
    const { scene, camera, renderer } = engine;
    addLights(scene);
    const starfield = createStarfield();
    const warp = createWarpTransition(warpConfig);
    const warpStars = createWarpStars(warpConfig.stars);
    scene.add(starfield.points, warpStars.object);

    const loader = createSystemLoader({
        renderer,
        scene,
        camera,
        warpStars,
        onBodyLoaded: (id) => store.update({ loadedIds: [...store.getSnapshot().loadedIds, id] }),
    });
    const cameraRig = createCameraRig({ camera, controls: engine.orbit, config: cameraConfig, onChange: () => publish() });
    const getBodies = () => activeSystem?.bodies ?? [];
    const canInteract = () => activeSystem !== null && !isWarping && !cameraRig.isBusy();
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
        getSystem: () => activeSystem,
        isLowQuality: () => store.getSnapshot().lowQuality,
    });

    /**
     * Przepisuje stan kamery i układu do snapshotu.
     */
    function publish() {
        store.update({
            ...(activeSystem && {
                solarNo: activeSystem.solarNo,
                targetIndex: cameraRig.targetIndex,
                bodyId: activeSystem.bodies[cameraRig.targetIndex].id,
            }),
            mode: cameraRig.mode,
            skyIndex: cameraRig.skyIndex,
            isBusy: cameraRig.isBusy() || isWarping,
            isWarping,
        });
    }

    function reportError(error: unknown) {
        console.error(error);
        store.update({ hasError: true });
    }

    /**
     * Pokazuje układ, podpina go pod kamerę i uruchamia pętlę.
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
     * Start: przygotowuje po kolei oba układy, potem pokazuje pierwszy i ustawia kamerę do wlotu.
     */
    async function boot() {
        for (const solarNo of [1, 2] as const) {
            const system = await loader.prepare(solarNo);
            if (disposed) return;
            await loader.warm(system);
            if (disposed) return;
            engine.render(false);
            scene.remove(system.root);
        }
        await showSystem(1);
        if (disposed) return;
        cameraRig.waitForEntry();
        store.update({ isLoaded: true });
    }

    /**
     * Podmienia układ w połowie przelotu, gdy nie widać żadnych planet.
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
     * Zwalnia pamięć GPU: układy, gwiazdy, światła i renderer.
     */
    function releaseGpu() {
        loader.dispose();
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

        /** Wlot do układu z ekranu wejścia. */
        enter() {
            cameraRig.enter();
        },

        /** Lot do ciała o danym indeksie; `fast` skraca lot (pasek planet). */
        select(index: number, options?: { fast?: boolean }) {
            if (canInteract()) cameraRig.select(index, options);
        },

        /** Lot do następnej planety układu. */
        next() {
            if (canInteract()) cameraRig.select(nextPlanetIndex(getBodies(), cameraRig.targetIndex));
        },

        /** Flight to the previous planet of the system. */
        previous() {
            if (canInteract()) cameraRig.select(nextPlanetIndex(getBodies(), cameraRig.targetIndex, -1));
        },

        /** Powrót do orbity wokół ciała centralnego. */
        showOverview() {
            if (canInteract()) cameraRig.showOverview();
        },

        /** Flight above the system, to the constellation of reviews with this index. */
        showStars(index = 0) {
            if (canInteract()) cameraRig.showStars(index);
        },

        /** Przybliża śledzoną planetę albo oddala kamerę. */
        setFocus(focused: boolean) {
            if (canInteract()) cameraRig.setFocus(focused);
        },

        /** Przelot do drugiego układu; z przybliżenia najpierw oddala kamerę. */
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

        /** Turns the close planet to the place of its render with this index. */
        showRender(index: number) {
            surfaceView.showRender(index);
        },

        /** Lights up the star of the review with this index, in the constellation that the camera looks at. */
        showReview(index: number) {
            constellations.showReview(index);
        },

        /** Tryb niskiej jakości wyłącza efekty (bloom). */
        setLowQuality(lowQuality: boolean) {
            store.update({ lowQuality });
        },

        /** Krótki błysk gwiazd (easter egg po odwiedzeniu wszystkich planet). */
        flashStars() {
            const { material } = starfield;
            const base = material.size;
            material.size = base * easterEggs.starFlashScale;
            setTimeout(() => {
                material.size = base;
            }, easterEggs.starFlashDuration * 1000);
        },

        /** Zatrzymuje scenę i zwalnia zasoby. Trwające wczytywanie kończy się w tle, potem znika z pamięci. */
        dispose() {
            if (disposed) return booting;
            disposed = true;
            loop.stop();
            planetDrag.dispose();
            renderer.domElement.remove();
            return booting.then(releaseGpu);
        },

        /** Obiekty Three.js do testów e2e (`?test`). */
        debug: { scene, camera, renderer },
    };
}
