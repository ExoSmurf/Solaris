import * as THREE from 'three';
import { light as lightConfig, stars as starsConfig } from '../config/settings.ts';
import type { CelestialBody } from './world/body.ts';
import { isMotionReduced } from '../lib/reducedMotion.ts';

/**
 * Light of the Sun or the black hole, from the middle of the system, and a weak light from everywhere.
 */
export function addLights(scene: THREE.Scene) {
    const { color, intensity, decay, sky } = lightConfig;
    scene.add(new THREE.PointLight(color, intensity, 0, decay), new THREE.HemisphereLight(sky.above, sky.below, sky.intensity));
}

const STAR_VERTEX = `
uniform float spread;
uniform float time;
uniform vec4 hole;
attribute vec4 life;
attribute float magnitude;
attribute float shine;
attribute float isExtra;
varying float vFlare;
varying float vLight;
varying float vQuad;
varying vec2 vTangent;
varying float vStretch;
varying float vShown;

/** Light passing a mass comes to the eye from further away from it: the lens equation of a point mass. */
vec3 bend(vec3 star) {
    vStretch = 1.0;
    vTangent = vec2(1.0, 0.0);
    vShown = 1.0 - isExtra;
    if (hole.w <= 0.0) return star;
    vec3 center = (viewMatrix * vec4(hole.xyz, 1.0)).xyz;
    float ring = asin(min(0.9, hole.w / length(center)));
    vec3 toHole = normalize(center);
    vec3 way = normalize(star);
    vec3 away = way - toHole * dot(way, toHole);
    float angle = max(1e-4, atan(length(away), dot(way, toHole)));
    vShown = max(vShown, 1.0 - smoothstep(0.7, 2.2, angle / ring));
    ring *= 1.0 - smoothstep(4.0, 8.0, angle / ring);
    if (ring <= 0.0) return star;
    float seen = 0.5 * (angle + sqrt(angle * angle + 4.0 * ring * ring));
    away = normalize(away);
    vStretch = min(MAX_STRETCH, seen / angle);
    vTangent = normalize(vec2(-away.y, away.x));
    return (toHole * cos(seen) + away * sin(seen)) * length(star);
}
`;

const STAR_FRAGMENT = `
varying float vFlare;
varying float vLight;
varying float vQuad;
varying vec2 vTangent;
varying float vStretch;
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
    const { count, minRadius, depth, size, minFov, hue, saturation, texture, brightSize, twinkle, flare, lens } = starsConfig;
    const verts: number[] = [];
    const colors: number[] = [];
    const magnitudes: number[] = [];
    const lives: number[] = [];
    const isExtra: number[] = [];
    for (let i = 0; i < count + lens.extra; i += 1) {
        const radius = Math.random() * depth + minRadius;
        const theta = 2 * Math.PI * Math.random();
        const phi = Math.acos(2 * Math.random() - 1);
        verts.push(
            radius * Math.sin(phi) * Math.cos(theta),
            radius * Math.sin(phi) * Math.sin(theta),
            radius * Math.cos(phi),
        );
        isExtra.push(Number(i >= count));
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
    geo.setAttribute('shine', new THREE.Float32BufferAttribute(new Float32Array(count + lens.extra), 1));
    geo.setAttribute('isExtra', new THREE.Float32BufferAttribute(isExtra, 1));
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
    const hole = { value: new THREE.Vector4() };
    mat.onBeforeCompile = (shader) => {
        shader.uniforms.spread = spread;
        shader.uniforms.time = time;
        shader.uniforms.hole = hole;
        shader.vertexShader = (STAR_VERTEX.replace('MAX_STRETCH', glsl(lens.stretch)) + shader.vertexShader)
            .replace('#include <project_vertex>', `#include <project_vertex>
                mvPosition.xy *= spread;
                mvPosition.xyz = bend(mvPosition.xyz);
                gl_Position = projectionMatrix * mvPosition;`)
            .replace('#include <logdepthbuf_vertex>', `#include <logdepthbuf_vertex>
                float age = fract(time / life.z + life.x) * life.z;
                float swell = sin(3.14159 * clamp(age / ${glsl(flare.duration)}, 0.0, 1.0));
                vFlare = max(life.w * swell * swell, shine);
                vLight = 1.0 - ${glsl(twinkle.depth)} * (0.5 + 0.5 * sin(time * life.y + life.x * 6.28318));
                vLight = vShown * mix(vLight, 1.0, shine) * (1.0 + ${glsl(flare.growth - 1)} * vFlare);
                vQuad = 1.0 + ${glsl(FLARE_QUAD - 1)} * vFlare;
                gl_PointSize = max(1.0, gl_PointSize * magnitude) * (1.0 + ${glsl(flare.growth - 1)} * vFlare) * vQuad * vStretch * step(0.01, vShown);`);
        shader.fragmentShader = (STAR_FRAGMENT + shader.fragmentShader)
            .replace('#include <map_particle_fragment>', `
                vec2 place = (gl_PointCoord - 0.5) * vQuad * vStretch;
                if (vStretch > 1.05) {
                    vec2 along = vec2(vTangent.x, -vTangent.y);
                    place = vec2(dot(place, along) / vStretch, dot(place, vec2(-along.y, along.x)));
                }
                vec2 far = abs(place);
                float core = max(far.x, far.y) < 0.5 ? texture2D(map, place + 0.5).a : 0.0;
                float reach = max(0.0, 1.0 - max(far.x, far.y) / (0.5 * vQuad));
                float ray = min(far.x, far.y) < 0.14 ? vFlare * reach * reach : 0.0;
                diffuseColor.rgb *= vLight;
                diffuseColor.a *= max(core, ray);`);
    };
    const center = new THREE.Vector3();
    const halfTangent = (angle: number) => Math.tan(THREE.MathUtils.degToRad(angle / 2));

    return {
        points,
        material: mat,

        /** Moves the twinkling forward. With reduced motion the stars shine steadily. */
        update(dt: number) {
            if (!isMotionReduced()) time.value += dt;
        },

        /** Bends the light of the stars around this body; null leaves the sky straight. */
        setLens(body: CelestialBody | null) {
            if (!body) {
                hole.value.w = 0;
                return;
            }
            body.mesh.getWorldPosition(center);
            hole.value.set(center.x, center.y, center.z, body.radius * lens.size);
        },

        /** Keeps the stars spread over the screen when the camera zooms in closer than `minFov`. */
        setFov(fov: number) {
            spread.value = Math.min(1, halfTangent(fov) / halfTangent(minFov));
        },
    };
}
