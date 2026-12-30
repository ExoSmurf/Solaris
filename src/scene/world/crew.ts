import { randomFrom } from '../math.ts';

/** How long each part of a shift takes, in seconds. */
const WORK = { min: 40, max: 90 };
const DOCKED = { min: 3, max: 9 };
export const FLIGHT_TIME = 8;

type Phase = 'launch' | 'work' | 'return' | 'docked';

export interface Shift {
    /** Number of the satellite model that is out now. */
    model: number;
    phase: Phase;
    /** Seconds to the end of the phase. */
    left: number;
    /** Where it is on the way: 0 at the station, 1 at its place above the planet. */
    out: number;
}

const NEXT: Record<Phase, Phase> = { launch: 'work', work: 'return', return: 'docked', docked: 'launch' };

/**
 * Satellites that work in shifts. After some time one flies back to the station,
 * and the one that has waited there the longest takes its place.
 * @param count - number of places above the planet
 * @param modelCount - number of different satellites, at least `count`
 */
export function createCrew(count: number, modelCount: number) {
    const waiting = Array.from({ length: modelCount - count }, (_, i) => count + i);
    let seed = count;
    const between = ({ min, max }: { min: number; max: number }) => min + randomFrom(seed += 1) * (max - min);
    const shifts: Shift[] = Array.from({ length: count }, (_, i) => ({ model: i, phase: 'work', left: between(WORK), out: 1 }));

    function startNext(shift: Shift) {
        shift.phase = NEXT[shift.phase];
        if (shift.phase === 'docked') {
            waiting.push(shift.model);
            shift.left += between(DOCKED);
        } else if (shift.phase === 'launch') {
            shift.model = waiting.shift()!;
            shift.left += FLIGHT_TIME;
        } else shift.left += shift.phase === 'work' ? between(WORK) : FLIGHT_TIME;
    }

    return {
        shifts,

        /** Moves the time forward by this many seconds. */
        step(dt: number) {
            for (const shift of shifts) {
                shift.left -= dt;
                while (shift.left <= 0) startNext(shift);
                const part = shift.left / FLIGHT_TIME;
                shift.out = { launch: 1 - part, work: 1, return: part, docked: 0 }[shift.phase];
            }
        },
    };
}
