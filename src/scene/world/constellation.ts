import * as THREE from 'three';
import { camera as cameraConfig, constellation as config, stars as starsConfig } from '../../config/settings.ts';
import { constellations } from '../../config/constellations.ts';
import { skyLook } from '../camera/cameraRig.ts';
import type { CameraRig } from '../camera/cameraRig.ts';
import { easeInOutCubic } from '../math.ts';
import { isMotionReduced } from '../../lib/reducedMotion.ts';
import { viewportSize } from '../../lib/viewport.ts';

export type Constellations = ReturnType<typeof createConstellations>;

interface Deps {
    camera: THREE.PerspectiveCamera;
    cameraRig: Pick<CameraRig, 'mode' | 'phaseProgress' | 'skyIndex'>;
    /** Material of the starfield, so these stars look and twinkle like all the others. */
    starMaterial: THREE.Material;
}

/**
 * How much of an edge is drawn (0 to 1) this many seconds after the drawing began. Edges start one after another.
 */
export function edgeProgress(index: number, elapsed: number) {
    return easeInOutCubic((elapsed - index * config.drawDelay) / config.drawDuration);
}

/** How many times wider than the line its strip is. The rest is room for the soft edge. */
const STRIP = 3;

/**
 * Material of the lines. The effects draw without smoothing, so each line fades out at its own edge, over one pixel.
 */
function createLineMaterial() {
    const material = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
    material.onBeforeCompile = (shader) => {
        shader.vertexShader = `varying float vAcross;\n${shader.vertexShader}`
            .replace('#include <begin_vertex>', `#include <begin_vertex>\nvAcross = position.y * ${STRIP.toFixed(1)};`);
        shader.fragmentShader = `varying float vAcross;\n${shader.fragmentShader}`
            .replace('#include <color_fragment>', `#include <color_fragment>
                diffuseColor.a *= clamp(0.5 - (abs(vAcross) - 0.5) / fwidth(vAcross), 0.0, 1.0);`);
    };
    return material;
}

function createStars(places: THREE.Vector3[], material: THREE.Material) {
    const { hue, saturation, twinkle } = starsConfig;
    const color = new THREE.Color().setHSL(hue, saturation, config.starLight);
    const geometry = new THREE.BufferGeometry().setFromPoints(places);
    const fill = (name: string, size: number, value: (i: number) => number[]) => {
        geometry.setAttribute(name, new THREE.Float32BufferAttribute(places.flatMap((_, i) => value(i)), size));
    };
    fill('color', 3, () => color.toArray());
    fill('magnitude', 1, () => [config.starSize]);
    fill('life', 4, (i) => [i / places.length, THREE.MathUtils.lerp(twinkle.minSpeed, twinkle.maxSpeed, i / places.length), 1, 0]);
    fill('shine', 1, () => [0]);
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    return points;
}

/**
 * One constellation: ordinary stars, one for each review, that hang above the system all the time.
 * The lines between them are drawn when the camera arrives.
 */
function createConstellation(index: number, { camera, cameraRig, starMaterial }: Deps) {
    const { stars: corners, edges } = constellations[index];
    const from = new THREE.Vector3().copy(cameraConfig.stars.position);
    const forward = skyLook(index, cameraConfig.stars).sub(from).normalize();
    const sky = new THREE.Group();
    sky.position.copy(from).addScaledVector(forward, config.distance);
    sky.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(from, sky.position, new THREE.Vector3(0, 1, 0)));
    const places = corners.map(([x, y, z]) => new THREE.Vector3(x, y, z)
        .multiplyScalar(config.radius)
        .add(new THREE.Vector3(config.offset.x, config.offset.y, 0)));

    const stars = createStars(places, starMaterial);
    const shine = stars.geometry.getAttribute('shine');
    const geometry = new THREE.PlaneGeometry(1, 1);
    const material = createLineMaterial();
    const lines = new THREE.InstancedMesh(geometry, material, edges.length);
    lines.frustumCulled = false;
    lines.visible = false;
    sky.add(stars, lines);

    const dim = new THREE.Color(config.colors.edge);
    const lit = new THREE.Color(config.colors.litEdge);
    const edgeLight = edges.map(() => 0);
    const matrix = new THREE.Matrix4();
    const along = new THREE.Vector3();
    const middle = new THREE.Vector3();
    const across = new THREE.Vector3();
    const facing = new THREE.Vector3();
    const color = new THREE.Color();
    const point = new THREE.Vector3();
    const eye = new THREE.Vector3(0, 0, config.distance);
    const drawTime = config.drawDelay * (edges.length - 1) + config.drawDuration;
    let chosen = 0;
    let elapsed = 0;

    function drawEdge(order: number, blend: number) {
        const [a, b] = edges[order];
        edgeLight[order] += (Number(a === chosen || b === chosen) - edgeLight[order]) * blend;
        along.subVectors(places[b], places[a]);
        const full = along.length() - 2 * config.gap;
        const length = full * edgeProgress(order, elapsed);
        along.normalize();
        middle.copy(places[a]).addScaledVector(along, config.gap + length / 2);
        const width = length > 0 ? THREE.MathUtils.lerp(config.edgeWidth, config.litEdgeWidth, edgeLight[order]) : 0;
        across.subVectors(eye, middle).cross(along).normalize();
        facing.crossVectors(along, across);
        matrix.makeBasis(along.multiplyScalar(length), across.multiplyScalar(width * STRIP), facing).setPosition(middle);
        lines.setMatrixAt(order, matrix);
        lines.setColorAt(order, color.lerpColors(dim, lit, edgeLight[order]));
    }

    function placeButtons() {
        const buttons = document.getElementById('reviewStars')?.children;
        if (!buttons) return;
        sky.updateWorldMatrix(true, false);
        places.forEach((place, i) => {
            const button = buttons[i] as HTMLElement | undefined;
            if (!button) return;
            sky.localToWorld(point.copy(place)).project(camera);
            const x = ((point.x + 1) / 2) * viewportSize().width;
            const y = ((1 - point.y) / 2) * viewportSize().height;
            button.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        });
    }

    return {
        object: sky,
        lines,

        showReview(star: number) {
            chosen = star;
        },

        update(dt: number) {
            const { mode, phaseProgress, skyIndex } = cameraRig;
            const hasArrived = mode === 'stars' || (mode === 'toStars' && phaseProgress > config.drawFrom);
            const isDrawn = hasArrived && skyIndex === index;
            sky.scale.setScalar(Math.min(1, camera.aspect / config.fullAspect));
            if (!isDrawn && elapsed === 0) return;

            const isStill = isMotionReduced();
            const step = isStill ? drawTime : dt;
            elapsed = THREE.MathUtils.clamp(elapsed + (isDrawn ? step : -step * config.eraseSpeed), 0, drawTime);
            lines.visible = elapsed > 0;

            const blend = isStill ? 1 : 1 - Math.exp(-config.glowSpeed * dt);
            edges.forEach((_, i) => drawEdge(i, blend));
            lines.instanceMatrix.needsUpdate = true;
            lines.instanceColor!.needsUpdate = true;
            places.forEach((_, i) => {
                const goal = isDrawn && i === chosen ? 1 : 0;
                shine.setX(i, elapsed === 0 ? 0 : THREE.MathUtils.lerp(shine.getX(i), goal, blend));
            });
            shine.needsUpdate = true;
            if (mode === 'stars' && isDrawn) placeButtons();
        },

        dispose() {
            stars.geometry.dispose();
            lines.dispose();
            geometry.dispose();
            material.dispose();
        },
    };
}

/**
 * All constellations from the config. At the stars it also moves the buttons of the reviews
 * (children of `#reviewStars`) onto the stars of the one that the camera looks at.
 */
export function createConstellations(deps: Deps) {
    const list = constellations.map((_, index) => createConstellation(index, deps));
    const object = new THREE.Group();
    object.add(...list.map((item) => item.object));

    return {
        object,
        list,

        /** Lights up a star and the edges that lead to it, in the constellation that the camera looks at. */
        showReview(star: number) {
            list[deps.cameraRig.skyIndex].showReview(star);
        },

        /** Hides the lines for the time of the warp; the stars fade with the starfield. */
        setOpacity(opacity: number) {
            for (const { lines } of list) lines.material.opacity = opacity;
        },

        /** One frame; call after the camera has moved. */
        update(dt: number) {
            for (const item of list) item.update(dt);
        },

        /** Frees the GPU memory. The material of the stars belongs to the starfield. */
        dispose() {
            for (const item of list) item.dispose();
        },
    };
}
