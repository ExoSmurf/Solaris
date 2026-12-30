import * as THREE from 'three';
import type { SurveyStyle } from '../../config/surveys.ts';

/** Everything the vertex shader needs, together with the state of the place that the block belongs to. */
const HEADER = `
uniform sampler2D places;
uniform float time;
uniform vec4 lights[LIGHTS];
attribute float place;
attribute float seed;
attribute vec3 outward;
attribute float phase;
attribute float glow;
varying float vGlow;
varying float vKeep;
varying float vBright;
varying float vLit;
varying vec4 vGlitch;
varying float vPale;
varying float vAura;

float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }

mat3 turnXY(float x, float y) {
    float a = sin(x), b = cos(x), c = sin(y), d = cos(y);
    return mat3(d, a * c, -b * c, 0.0, b, a, c, -a * d, b * d);
}
`;

/**
 * State of a block. A style changes: `size`, `offset` (in radii of the planet), `turn`, `unknown` (0 to 1),
 * and the colors: `vKeep` (saturation), `vBright`, `vPale` (how white it is), `vAura` (blue light from the middle).
 */
const BLOCK = `
vec3 home = instanceMatrix[3].xyz;
vec3 cell = vec3(instanceMatrix[0].x, instanceMatrix[1].y, instanceMatrix[2].z);
vec4 state = texture2D(places, vec2(place, 0.5));
float seen = state.r;
float unknown = 1.0 - seen;
float band = floor(home.y / 0.17);
vec3 size = vec3(1.0);
vec3 offset = vec3(0.0);
mat3 turn = mat3(1.0);
vKeep = 0.9;
vBright = 1.0;
vPale = 0.0;
vAura = 0.0;
vLit = 0.0;
float level = 0.0;
float fights = 1.0;
vGlow = glow * smoothstep(0.2, 0.9, seen);
`;

/** At most two jumps in a second. A block that jumped is a bit bigger, so its sides never share a plane with the others. */
const GLITCH = `
float slot = floor(time * 2.0);
float jumps = step(0.86, hash(slot * 3.1 + band * 17.7)) * step(0.4, unknown);
offset.x += jumps * (hash(slot + band * 5.3) - 0.5) * 0.55 * unknown;
size *= 1.0 + jumps * (0.03 + seed * 0.05);
vGlitch = vec4(hash(slot * 7.0 + band) > 0.5 ? vec3(0.08, 0.77, 1.0) : vec3(1.0, 0.08, 0.37), jumps * 0.18);
`;

const STYLES: Record<SurveyStyle, string> = {
    crumble: `
        unknown = 1.0 - smoothstep(0.15, 0.85, seen);
        float loose = unknown * step(0.45, seed) * (0.4 + hash(seed + 6.0) * 0.6);
        float flow = fract(time * 0.07 * (0.5 + hash(seed + 4.0)) + hash(seed + 4.0)) * step(0.001, loose);
        vec3 away = vec3(hash(seed + 1.0) - 0.5, hash(seed + 2.0) * 1.3 - 0.35, hash(seed + 3.0) - 0.5) + home * 0.5;
        offset = away * loose * flow * 1.1;
        size *= 1.0 - flow * min(1.0, loose * 2.0);
        turn = turnXY(loose * 3.0 * flow, loose * 5.0 * flow);
        vKeep = mix(0.95, 0.08, unknown);
        vBright = mix(1.05, 0.75, unknown);
        ${GLITCH}`,
    fog: `
        float open = smoothstep(0.05, 0.9, seen);
        unknown = 1.0 - open;
        offset = home * open * 0.12 + vec3(sin(time * 0.3 + seed * 90.0), sin(time * 0.4 + seed * 170.0), 0.0) * 0.03;
        size *= unknown;
        ${GLITCH}`,
    drift: `
        unknown = 1.0 - smoothstep(0.1, 0.9, seen);
        offset = outward * (0.5 + 0.5 * sin(time * 0.45 + phase * 6.283));
        fights = 0.0;
        vKeep = mix(1.0, 0.15, unknown);
        vBright = mix(1.1, 0.7, unknown);
        float pulse = 0.5 + 0.5 * sin(time * 1.3);
        pulse *= pulse;
        vGlow = glow;
        vBright = mix(vBright, 0.75 + 0.5 * pulse, glow);
        vKeep = mix(vKeep, 1.0, glow);
        vAura = (1.0 - glow) * (0.15 + 0.85 * pulse) * (1.0 - smoothstep(0.35, 0.85, length(home)));
        vGlitch = vec4(0.0);`,
    raise: `
        float land = smoothstep(0.1, 0.9, seen);
        unknown = 1.0 - land;
        offset = sign(outward) * cell * floor(length(outward) * land + 0.5) * step(0.001, dot(position, outward));
        vKeep = mix(0.95, 0.05, unknown);
        vBright = mix(0.8, 0.4, unknown);
        vGlitch = vec4(0.0);`,
    far: `
        unknown = 1.0 - seen;
        level = outward.x;
        float middle = smoothstep(0.15, 0.4, seen);
        float close = smoothstep(0.65, 0.9, seen);
        size *= level < 0.5 ? 1.0 - middle : level < 1.5 ? middle * (1.0 - close) : close;
        vKeep = level < 0.5 ? 0.45 : level < 1.5 ? 0.7 : 0.95;
        vBright = level < 0.5 ? 0.7 : level < 1.5 ? 0.85 : 1.05;
        ${GLITCH}`,
};

/**
 * Lights the block under a beam. Blocks that left their place are drawn a bit closer to the camera, each by its own
 * distance, so two of them never fight for the same pixel. The same goes for the levels of detail.
 */
const LIGHT_AND_DEPTH = `
for (int i = 0; i < LIGHTS; i++) {
    float along = dot(home, lights[i].xyz);
    float aside = length(home - along * lights[i].xyz) / max(lights[i].w, 0.001);
    vLit = max(vLit, step(0.05, along) * (1.0 - smoothstep(0.8, 1.0, aside)));
}
float closer = fights * step(0.0001, dot(offset, offset)) * (0.05 + seed * 0.1) + level * level * 0.12;
`;

const PROJECT = `
#include <project_vertex>
float closerBy = closer * length((modelViewMatrix * vec4(cell.x, 0.0, 0.0, 0.0)).xyz);
vec4 closerPosition = projectionMatrix * vec4(mvPosition.xy, mvPosition.z + closerBy, 1.0);
gl_Position.z = closerPosition.z / closerPosition.w * gl_Position.w;
`;

const COLORS = `
#include <color_fragment>
float gray = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
diffuseColor.rgb = mix(vec3(gray), diffuseColor.rgb, vKeep) * vBright;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), vPale);
diffuseColor.rgb = mix(diffuseColor.rgb, vGlitch.rgb, vGlitch.a);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.48, 0.25, 1.0), vLit * 0.4);
`;

const FRAGMENT_HEADER = `
varying float vKeep;
varying float vBright;
varying float vLit;
varying vec4 vGlitch;
varying float vPale;
varying float vGlow;
varying float vAura;
`;

export interface SurveyUniforms {
    [name: string]: THREE.IUniform;
    places: THREE.IUniform<THREE.DataTexture>;
    time: THREE.IUniform<number>;
    lights: THREE.IUniform<THREE.Vector4[]>;
}

/**
 * Teaches a material to draw the blocks of an unexplored planet. All movement is counted on the GPU.
 */
export function addSurveyStyle(material: THREE.MeshLambertMaterial, style: SurveyStyle, uniforms: SurveyUniforms) {
    const lightCount = uniforms.lights.value.length;
    material.customProgramCacheKey = () => `survey-${style}-${lightCount}`;
    material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms);
        const block = BLOCK + STYLES[style] + LIGHT_AND_DEPTH;
        shader.vertexShader = `#define LIGHTS ${lightCount}\n${HEADER}${shader.vertexShader}`
            .replace('#include <beginnormal_vertex>', () => `${block}\nvec3 objectNormal = turn * normal;`)
            .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = turn * transformed * size + offset / cell;')
            .replace('#include <project_vertex>', PROJECT);
        shader.fragmentShader = FRAGMENT_HEADER + shader.fragmentShader.replace('#include <color_fragment>', COLORS)
            .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, diffuseColor.rgb, vGlow) + vec3(0.12, 0.4, 1.0) * vAura * 0.6;\n#include <opaque_fragment>');
    };
    return material;
}
