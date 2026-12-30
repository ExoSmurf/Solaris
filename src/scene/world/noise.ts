import { randomFrom } from '../math.ts';

const smooth = (t: number) => t * t * (3 - 2 * t);
const corner = (x: number, y: number, z: number, seed: number) => randomFrom(x * 127.1 + y * 311.7 + z * 74.7 + seed * 53.3);

/**
 * Smooth noise in 3D, from 0 to 1. The same place and seed always give the same value.
 */
export function noise(x: number, y: number, z: number, seed = 0) {
    const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
    const [u, v, w] = [smooth(x - i), smooth(y - j), smooth(z - k)];
    let sum = 0;
    for (let n = 0; n < 8; n++) {
        const [a, b, c] = [n & 1, (n >> 1) & 1, n >> 2];
        sum += corner(i + a, j + b, k + c, seed) * (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w);
    }
    return sum;
}

/**
 * Noise with big shapes and small details together, from 0 to 1.
 */
export function layeredNoise(x: number, y: number, z: number, seed = 0) {
    return (noise(x, y, z, seed) * 4 + noise(x * 2, y * 2, z * 2, seed + 1) * 2 + noise(x * 4, y * 4, z * 4, seed + 2)) / 7;
}
