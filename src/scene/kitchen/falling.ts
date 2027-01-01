import type { Rgb } from './blocks.ts';
import type { Serving } from './cook.ts';
import type { Random } from './random.ts';

interface Drop {
    serving: Serving;
    y: number;
    speed: number;
    color: Rgb;
    isPainting: boolean;
}

export const MOST_DROPS = 8800;
const GRAVITY = 380;

export type Falling = ReturnType<typeof createFalling>;

/**
 * Everything that falls on the plate.
 * @param heightOf - height of the surface at a cell
 */
export function createFalling(heightOf: (cell: number) => number, random: Random) {
    const drops: Drop[] = [];

    return {
        drops: drops as readonly Drop[],

        /** Drops something from this height over the ground. `isPainting` marks blocks dropped only for the look. */
        add(serving: Serving, color: Rgb, height: number, isPainting = false) {
            if (drops.length >= MOST_DROPS) return;
            drops.push({ serving, y: heightOf(serving.cell) + height + random() * 26, speed: 80, color, isPainting });
        },

        /** Moves everything and calls `onLand` for what reached the ground. */
        update(dt: number, onLand: (serving: Serving, isPainting: boolean) => void) {
            for (let i = drops.length - 1; i >= 0; i -= 1) {
                const drop = drops[i];
                drop.speed += GRAVITY * dt;
                drop.y -= drop.speed * dt;
                if (drop.y > heightOf(drop.serving.cell) + 0.5) continue;
                drops[i] = drops[drops.length - 1];
                drops.pop();
                onLand(drop.serving, drop.isPainting);
            }
        },

        /** Takes everything out of the air. */
        clear() {
            drops.length = 0;
        },
    };
}
