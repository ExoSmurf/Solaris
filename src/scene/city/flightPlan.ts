import { cityFlight as plan } from '../../config/city.ts';

interface Glide {
    maxSpeed: number;
    /** How late it slows down before the target. */
    pull: number;
    /** How fast the speed changes. */
    response: number;
    /** Closer than this it is already at the target. */
    snap: number;
}

/** Keeps a part between 0 and 1. */
export const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** Starts and stops slowly, without a jerk at either end. */
export const soften = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/**
 * What the flight to the city looks like after `age` seconds. The way back is the same flight played backwards.
 * First the camera turns away and stops. Only then the stars turn into streaks, and at the end it stops suddenly in front of the city.
 */
export function flightAt(age: number) {
    const isAtCity = age >= plan.jump;
    const speedUp = soften(clamp((age - plan.streakStart) / (plan.streakFull - plan.streakStart))) ** 2;
    const sinceStop = age - plan.jump;
    return {
        isAtCity,
        /** From 0 (camera of the system) to 1 (turned away from it). */
        turn: soften(clamp(age / plan.turnDuration)),
        streak: isAtCity ? (1 - clamp(sinceStop / plan.streakFade)) ** 2 : speedUp,
        /** From 1 (the city shows up far away) to 0 (the camera is there). */
        away: (1 - clamp(sinceStop / plan.arriveDuration)) ** 3,
        /** Strength of the shake after the stop, from 1 to 0. */
        shake: isAtCity ? (1 - clamp(sinceStop / plan.shake.duration)) ** 2 : 0,
        flash: plan.flash.strength * Math.exp(-((sinceStop / plan.flash.width) ** 2)),
    };
}

/**
 * Moves `value` to `target` with a speed that changes smoothly, also when the target changes on the way.
 * @returns the new value and speed; both stop exactly at the target
 */
export function glide({ value, speed }: { value: number; speed: number }, target: number, dt: number, { maxSpeed, pull, response, snap }: Glide) {
    const wanted = Math.max(-maxSpeed, Math.min(maxSpeed, (target - value) * pull));
    const next = speed + (wanted - speed) * Math.min(1, dt * response);
    const moved = value + next * dt;
    if (Math.abs(target - moved) < snap) return { value: target, speed: 0 };
    return { value: moved, speed: next };
}
