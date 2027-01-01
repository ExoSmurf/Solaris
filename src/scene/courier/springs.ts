export type Spring = ReturnType<typeof createSpring>;

/**
 * A number on a spring: it chases its goal, arrives a bit too far and settles.
 * @param ratio - 1 stops without swinging, a smaller number swings longer
 */
export function createSpring(value: number, stiffness: number, ratio: number) {
    return {
        value,
        goal: value,
        speed: 0,
        stiffness,
        ratio,

        /** Moves the number by one short step. */
        step(dt: number) {
            const pull = (this.goal - this.value) * this.stiffness;
            const brake = this.speed * 2 * Math.sqrt(this.stiffness) * this.ratio;
            this.speed += (pull - brake) * dt;
            this.value += this.speed * dt;
        },

        /** Puts the number at once at this value and stops it there. */
        place(next: number) {
            this.value = next;
            this.goal = next;
            this.speed = 0;
        },

        /** Whether the number has reached its goal and stopped. */
        isStill(tolerance = 0.05) {
            return Math.abs(this.goal - this.value) < tolerance && Math.abs(this.speed) < tolerance * 10;
        },
    };
}

/** Turns an angle so that it lies between -PI and PI. */
export const wrapAngle = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Keeps the number between two others. */
export const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Number between `from` and `to`. */
export const mix = (from: number, to: number, part: number) => from + (to - from) * part;

/** Progress from 0 to 1 without a jerk at its start and end. */
export function smooth(part: number) {
    const k = clamp(part, 0, 1);
    return k * k * k * (k * (k * 6 - 15) + 10);
}
