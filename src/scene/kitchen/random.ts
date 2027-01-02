/** Gives the next number from 0 to 1, like `Math.random`. */
export type Random = () => number;

/** Joins whole numbers into one that looks random. The same numbers always give the same result. */
export function mix(...numbers: number[]) {
    let h = 2166136261;
    for (const number of numbers) {
        h = Math.imul(h ^ number, 16777619);
        h ^= h >>> 15;
    }
    return h >>> 0;
}

/** Random numbers that can be repeated: after the same `seed` they always come in the same order. */
export function createRandom() {
    let state = 0;

    return {
        /** Restarts the sequence with this seed. */
        seed(number: number) {
            state = number | 0;
        },

        /** Gives the next number from 0 to 1. */
        next: () => {
            state = (state + 0x6d2b79f5) | 0;
            let t = Math.imul(state ^ (state >>> 15), 1 | state);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        },
    };
}
