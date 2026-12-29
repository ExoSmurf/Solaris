import type { Mesh, MeshStandardMaterial, Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type ShadowMode = 'cast' | 'both' | 'none';

const gltfLoader = new GLTFLoader();

/**
 * Ładuje model GLTF.
 * @param url - ścieżka do pliku .gltf (np. z config/systems.js)
 * @param loader - loader do użycia; domyślnie wspólny GLTFLoader (w testach można podać atrapę)
 * @returns korzeń załadowanej sceny modelu
 */
export async function loadModel(url: string, loader: Pick<GLTFLoader, 'loadAsync'> = gltfLoader): Promise<Object3D> {
    const gltf = await loader.loadAsync(url);
    return gltf.scene;
}

/**
 * Ustawia cienie na wszystkich meshach modelu i wyłącza anizotropię tekstur.
 * @param root - model, po którym przechodzimy (traverse)
 * @param mode - 'cast': tylko rzuca cień; 'both': rzuca i przyjmuje;
 *   'none': ani nie rzuca, ani nie przyjmuje (np. ciało ze światłem w środku, które inaczej by je zasłoniło)
 */
export function prepareShadows(root: Object3D, mode: ShadowMode) {
    root.traverse((node) => {
        if (!(node as Mesh).isMesh) return;
        node.castShadow = mode !== 'none';
        node.receiveShadow = mode === 'both';
        const material = (node as Mesh).material as MeshStandardMaterial | undefined;
        if (material?.map) material.map.anisotropy = 0;
    });
}
