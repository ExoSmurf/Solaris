import type { Camera, Object3D, Scene, Texture, WebGLRenderer } from 'three';
import { Mesh, WebGLRenderTarget } from 'three';
import { solarSystems } from '../config/systems.ts';
import type { SolarNo } from '../config/systems.ts';
import { createBreaks, nextFrame } from './breaks.ts';
import { loadSolarSystem } from './world/solarSystem.ts';

export type LoadedSystem = Awaited<ReturnType<typeof loadSolarSystem>> & { solarNo: SolarNo };

interface Deps {
    renderer: WebGLRenderer;
    scene: Scene;
    camera: Camera;
    warpStars: { object: Object3D };
    onBodyLoaded: (id: string) => void;
}

/**
 * Loads systems (each one once) and warms them up on the GPU before they are shown.
 */
export function createSystemLoader({ renderer, scene, camera, warpStars, onBodyLoaded }: Deps) {
    const loaded = new Map<SolarNo, LoadedSystem>();
    const warmed = new Set<SolarNo>();

    /**
     * Sends textures to the GPU in batches. Big textures sent all at once visibly made the animation stutter.
     */
    async function uploadTexturesGradually(root: Object3D) {
        const textures = new Set<Texture>();
        root.traverse((node) => {
            if (!(node instanceof Mesh)) return;
            for (const value of Object.values(node.material)) {
                if ((value as Texture | null)?.isTexture) textures.add(value as Texture);
            }
        });
        const takeBreak = createBreaks();
        for (const texture of textures) {
            renderer.initTexture(texture);
            await takeBreak();
        }
    }

    /**
     * Compiles the shaders one by one, because many at once block the GPU and freeze the page.
     * Every material gets a different shader for the screen and for a texture. The effects need the second one,
     * so a texture is set as the target. Children go before their parents, as a parent is compiled with its children.
     */
    async function compileGradually() {
        const target = new WebGLRenderTarget(1, 1);
        const nodes: Object3D[] = [];
        scene.traverse((node) => nodes.unshift(node));
        for (const node of nodes) {
            const count = renderer.info.programs!.length;
            renderer.setRenderTarget(target);
            renderer.compile(node, camera, scene);
            renderer.setRenderTarget(null);
            if (renderer.info.programs!.length > count) await nextFrame();
        }
        target.dispose();
    }

    return {
        /** Loads a system and adds it to the scene; next calls add the same system. */
        async prepare(solarNo: SolarNo): Promise<LoadedSystem> {
            let system = loaded.get(solarNo);
            if (!system) {
                system = Object.assign(await loadSolarSystem(solarSystems[solarNo], { scene, onBodyLoaded }), { solarNo });
                loaded.set(solarNo, system);
            }
            scene.add(system.root);
            return system;
        },

        /** Compiles the shaders and uploads the textures of a system. */
        async warm(system: LoadedSystem) {
            if (warmed.has(system.solarNo)) return;
            warpStars.object.visible = true;
            await compileGradually();
            warpStars.object.visible = false;
            await uploadTexturesGradually(system.root);
            warmed.add(system.solarNo);
        },

        /** Removes the loaded systems from the scene and from the GPU memory. */
        dispose() {
            for (const system of loaded.values()) system.unload();
            loaded.clear();
        },
    };
}
