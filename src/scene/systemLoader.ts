import type { Camera, Object3D, Scene, Texture, WebGLRenderer } from 'three';
import { Mesh } from 'three';
import { solarSystems } from '../config/systems.ts';
import type { SolarNo } from '../config/systems.ts';
import { loadSolarSystem } from '../world/solarSystem.ts';

export type LoadedSystem = Awaited<ReturnType<typeof loadSolarSystem>> & { solarNo: SolarNo };

interface Deps {
    renderer: WebGLRenderer;
    scene: Scene;
    camera: Camera;
    warpStars: { object: Object3D };
    onBodyLoaded: (id: string) => void;
}

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/**
 * Ładuje układy (każdy raz) i rozgrzewa je na GPU, zanim zostaną pokazane.
 */
export function createSystemLoader({ renderer, scene, camera, warpStars, onBodyLoaded }: Deps) {
    const loaded = new Map<SolarNo, LoadedSystem>();
    const warmed = new Set<SolarNo>();

    /**
     * Wysyła tekstury na GPU po jednej na klatkę. Wszystkie naraz widocznie przycinały animację.
     */
    async function uploadTexturesGradually(root: Object3D) {
        const textures = new Set<Texture>();
        root.traverse((node) => {
            if (!(node instanceof Mesh)) return;
            for (const value of Object.values(node.material)) {
                if ((value as Texture | null)?.isTexture) textures.add(value as Texture);
            }
        });
        for (const texture of textures) {
            renderer.initTexture(texture);
            await nextFrame();
        }
    }

    return {
        /** Ładuje układ i dodaje go do sceny; kolejne wywołania dodają ten sam układ. */
        async prepare(solarNo: SolarNo): Promise<LoadedSystem> {
            let system = loaded.get(solarNo);
            if (!system) {
                system = Object.assign(await loadSolarSystem(solarSystems[solarNo], { scene, onBodyLoaded }), { solarNo });
                loaded.set(solarNo, system);
            }
            scene.add(system.root);
            return system;
        },

        /** Kompiluje shadery i wysyła tekstury układu. */
        async warm(system: LoadedSystem) {
            if (warmed.has(system.solarNo)) return;
            warpStars.object.visible = true;
            await renderer.compileAsync(scene, camera);
            warpStars.object.visible = false;
            await uploadTexturesGradually(system.root);
            warmed.add(system.solarNo);
        },

        /** Usuwa wczytane układy ze sceny i z pamięci GPU. */
        dispose() {
            for (const system of loaded.values()) system.unload();
            loaded.clear();
        },
    };
}
