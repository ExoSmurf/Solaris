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

const STAR_VERTEX = `
uniform float spread;
uniform float time;
attribute vec4 life;
attribute float magnitude;
attribute float shine;
varying float vFlare;
varying float vLight;
varying float vQuad;
`;

const STAR_FRAGMENT = `
varying float vFlare;
varying float vLight;
varying float vQuad;
`;

const FLARE_QUAD = 4;

/** GLSL number, always with a decimal point. */
const glsl = (value: number) => value.toFixed(3);

/**
 * Turns a random number from 0 to 1 into the brightness of a star. Most stars come out faint.
 */
export function starBrightness(random: number) {
    const { min, power } = starsConfig.brightness;
    return min + (1 - min) * random ** power;
}

/**
 * Random stars on a sphere around the scene. Each one has its own brightness, twinkles at its own pace,
 * and some of them flare up from time to time. All of it is computed in the shader.
 */
export function createStarfield() {
    const { count, minRadius, depth, size, minFov, hue, saturation, texture, brightSize, twinkle, flare } = starsConfig;
    const verts: number[] = [];
    const colors: number[] = [];
    const magnitudes: number[] = [];
    const lives: number[] = [];
    for (let i = 0; i < count; i += 1) {
        const radius = Math.random() * depth + minRadius;
        const theta = 2 * Math.PI * Math.random();
        const phi = Math.acos(2 * Math.random() - 1);
        verts.push(
            radius * Math.sin(phi) * Math.cos(theta),
            radius * Math.sin(phi) * Math.sin(theta),
            radius * Math.cos(phi),
        );
        const brightness = starBrightness(Math.random());
        const col = new THREE.Color().setHSL(hue, saturation, brightness);
        magnitudes.push(1 + (brightSize - 1) * brightness ** 4);
        lives.push(
            Math.random(),
            THREE.MathUtils.randFloat(twinkle.minSpeed, twinkle.maxSpeed),
            THREE.MathUtils.randFloat(flare.minPause, flare.maxPause),
            Math.random() < flare.share ? 1 : 0,
        );
        colors.push(col.r, col.g, col.b);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setAttribute('magnitude', new THREE.Float32BufferAttribute(magnitudes, 1));
    geo.setAttribute('life', new THREE.Float32BufferAttribute(lives, 4));
    geo.setAttribute('shine', new THREE.Float32BufferAttribute(new Float32Array(count), 1));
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
    const time = { value: 0 };
    mat.onBeforeCompile = (shader) => {
        shader.uniforms.spread = spread;
        shader.uniforms.time = time;
        shader.vertexShader = (STAR_VERTEX + shader.vertexShader)
            .replace('#include <project_vertex>', `#include <project_vertex>
                mvPosition.xy *= spread;
                gl_Position = projectionMatrix * mvPosition;`)
            .replace('#include <logdepthbuf_vertex>', `#include <logdepthbuf_vertex>
                float age = fract(time / life.z + life.x) * life.z;
                float swell = sin(3.14159 * clamp(age / ${glsl(flare.duration)}, 0.0, 1.0));
                vFlare = max(life.w * swell * swell, shine);
                vLight = 1.0 - ${glsl(twinkle.depth)} * (0.5 + 0.5 * sin(time * life.y + life.x * 6.28318));
                vLight = mix(vLight, 1.0, shine) * (1.0 + ${glsl(flare.growth - 1)} * vFlare);
                vQuad = 1.0 + ${glsl(FLARE_QUAD - 1)} * vFlare;
                gl_PointSize = max(1.0, gl_PointSize * magnitude) * (1.0 + ${glsl(flare.growth - 1)} * vFlare) * vQuad;`);
        shader.fragmentShader = (STAR_FRAGMENT + shader.fragmentShader)
            .replace('#include <map_particle_fragment>', `
                vec2 place = (gl_PointCoord - 0.5) * vQuad;
                vec2 far = abs(place);
                float core = max(far.x, far.y) < 0.5 ? texture2D(map, place + 0.5).a : 0.0;
                float reach = max(0.0, 1.0 - max(far.x, far.y) / (0.5 * vQuad));
                float ray = min(far.x, far.y) < 0.14 ? vFlare * reach * reach : 0.0;
                diffuseColor.rgb *= vLight;
                diffuseColor.a *= max(core, ray);`);
    };
    const halfTangent = (angle: number) => Math.tan(THREE.MathUtils.degToRad(angle / 2));

    return {
        points,
        material: mat,

        /** Moves the twinkling forward. With reduced motion the stars shine steadily. */
        update(dt: number) {
            if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) time.value += dt;
        },

        /** Keeps the stars spread over the screen when the camera zooms in closer than `minFov`. */
        setFov(fov: number) {
            spread.value = Math.min(1, halfTangent(fov) / halfTangent(minFov));
        },
    };
}
