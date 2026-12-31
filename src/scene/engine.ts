import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { camera as cameraConfig, render as renderConfig } from '../config/settings.ts';
import { measureViewport } from '../lib/viewport.ts';

export type Engine = ReturnType<typeof createEngine>;

const pixelRatio = () => Math.min(window.devicePixelRatio, renderConfig.maxPixelRatio);

/**
 * Creates the renderer, scene, camera, orbit controls and the chain of effects (bloom).
 */
export function createEngine(container: HTMLElement) {
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.debug.checkShaderErrors = import.meta.env.DEV;
    renderer.setPixelRatio(pixelRatio());
    container.appendChild(renderer.domElement);
    let size = measureViewport(container);
    renderer.setSize(size.width, size.height);
    renderer.toneMapping = THREE.LinearToneMapping;
    renderer.toneMappingExposure = renderConfig.exposure;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
        cameraConfig.fov.default,
        size.width / size.height,
        cameraConfig.clip.near,
        cameraConfig.clip.far);
    camera.position.set(cameraConfig.position.start.x, cameraConfig.position.start.y, cameraConfig.position.start.z);

    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.rotateSpeed = cameraConfig.orbit.rotateSpeed;
    orbit.autoRotateSpeed = cameraConfig.orbit.autoRotateSpeed;
    orbit.enableDamping = true;
    orbit.dampingFactor = cameraConfig.orbit.dampingFactor;
    orbit.enableZoom = false;
    orbit.minDistance = cameraConfig.orbit.minDistance;
    orbit.maxDistance = cameraConfig.orbit.maxDistance;

    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(size.width, size.height),
        renderConfig.bloom.strength,
        renderConfig.bloom.radius,
        renderConfig.bloom.threshold,
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());

    let density: MediaQueryList | undefined;
    const watchDensity = () => {
        density?.removeEventListener('change', resize);
        density = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
        density.addEventListener('change', resize);
    };
    const resize = () => {
        watchDensity();
        size = measureViewport(container);
        camera.aspect = size.width / size.height;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(pixelRatio());
        renderer.setSize(size.width, size.height);
        composer.setPixelRatio(pixelRatio());
        composer.setSize(size.width, size.height);
    };
    window.addEventListener('resize', resize);
    const observer = new ResizeObserver(() => {
        if (container.clientWidth !== size.width || container.clientHeight !== size.height) resize();
    });
    observer.observe(container);
    watchDensity();

    return {
        renderer,
        scene,
        camera,
        orbit,

        /** Renders a frame: with effects or, in the low quality mode, directly. `glow` makes the bloom weaker, from 1 to 0. */
        render(lowQuality: boolean, glow = 1) {
            if (!lowQuality) {
                bloomPass.strength = renderConfig.bloom.strength * glow;
                composer.render();
                return;
            }
            renderer.setClearColor(0x000000);
            renderer.render(scene, camera);
        },

        /** Releases the renderer, the WebGL context and the window listener. */
        dispose() {
            window.removeEventListener('resize', resize);
            observer.disconnect();
            density?.removeEventListener('change', resize);
            orbit.dispose();
            bloomPass.dispose();
            composer.dispose();
            renderer.dispose();
            renderer.forceContextLoss();
            renderer.domElement.remove();
        },
    };
}
