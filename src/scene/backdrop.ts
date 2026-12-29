import * as THREE from 'three';
import { light as lightConfig, stars as starsConfig } from '../config/settings.ts';

/**
 * Dodaje do sceny sześć świateł punktowych z cieniami i światło otoczenia.
 */
export function addLights(scene: THREE.Scene) {
    const { color, ambientIntensity, offsetFromCenter: d, point } = lightConfig;
    const offsets = [[0, d, 0], [0, -d, 0], [d, 0, 0], [-d, 0, 0], [0, 0, d], [0, 0, -d]];
    for (const [x, y, z] of offsets) {
        const pointLight = new THREE.PointLight(color);
        pointLight.castShadow = true;
        pointLight.shadow.bias = point.shadow.bias;
        pointLight.shadow.normalBias = point.shadow.normalBias;
        pointLight.shadow.radius = point.shadow.radius;
        pointLight.shadow.mapSize.width = point.shadow.mapSize;
        pointLight.shadow.mapSize.height = point.shadow.mapSize;
        pointLight.shadow.camera.near = point.shadow.near;
        pointLight.shadow.camera.far = point.distance;
        pointLight.position.set(x, y, z);
        pointLight.distance = point.distance;
        pointLight.power = point.power;
        scene.add(pointLight);
    }
    scene.add(new THREE.AmbientLight(color, ambientIntensity));
}

/**
 * Losowe gwiazdy na sferze wokół sceny.
 */
export function createStarfield() {
    const { count, minRadius, depth, size, minFov, hue, saturation, texture } = starsConfig;
    const verts: number[] = [];
    const colors: number[] = [];
    for (let i = 0; i < count; i += 1) {
        const radius = Math.random() * depth + minRadius;
        const theta = 2 * Math.PI * Math.random();
        const phi = Math.acos(2 * Math.random() - 1);
        verts.push(
            radius * Math.sin(phi) * Math.cos(theta),
            radius * Math.sin(phi) * Math.sin(theta),
            radius * Math.cos(phi),
        );
        const col = new THREE.Color().setHSL(hue, saturation, Math.random());
        colors.push(col.r, col.g, col.b);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
        size,
        vertexColors: true,
        map: new THREE.TextureLoader().load(texture),
    });
    const points = new THREE.Points(geo, mat);
    points.name = 'starfield';
    points.material.transparent = true;
    points.frustumCulled = false;

    const spread = { value: 1 };
    mat.onBeforeCompile = (shader) => {
        shader.uniforms.spread = spread;
        shader.vertexShader = `uniform float spread;\n${shader.vertexShader}`.replace(
            '#include <project_vertex>',
            '#include <project_vertex>\nmvPosition.xy *= spread;\ngl_Position = projectionMatrix * mvPosition;',
        );
    };
    const halfTangent = (angle: number) => Math.tan(THREE.MathUtils.degToRad(angle / 2));

    return {
        points,
        material: mat,

        /** Keeps the stars spread over the screen when the camera zooms in closer than `minFov`. */
        setFov(fov: number) {
            spread.value = Math.min(1, halfTangent(fov) / halfTangent(minFov));
        },
    };
}
