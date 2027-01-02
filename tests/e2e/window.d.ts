import type { SolarScene } from '../../src/scene/createSolarScene.ts';

type Snapshot = ReturnType<SolarScene['getSnapshot']>;

declare global {
    interface Window {
        /** State of the scene, exposed by src/app.tsx on pages with `?test`. */
        __solar: SolarScene['debug'] & {
            system: Snapshot['solarNo'];
            planet: number;
            fov: number;
            transitionComplete: boolean;
            cameraMode: Snapshot['mode'];
            warping: boolean;
            loaded: boolean;
            hasCity: boolean;
            hasCourier: boolean;
        };
        /** What the tests write down on the page. */
        __statusLog: string[];
        __bracketLog: { state?: string; size: number | null }[];
        __bracketLabels: (string | null)[];
        openedMenus: number;
    }
}
