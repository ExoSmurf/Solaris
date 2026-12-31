type Place = [number, number, number];

/** Sun and sky over the city. They are saved in the colors of the blocks, and the moving things use them too. */
export const cityLight = {
    sun: [0.85, 0.42, 0.5] as Place,
    sunColor: { color: 0xffe8cc, power: 1.7 },
    above: 0x2b3350,
    below: 0x3a2f5e,
};

/** Colors of the hull, the same for the city and the pad of the kitchen. */
export const cityHull = { hull: [0xb4b6b8, 0xa3a6aa, 0xc6c6c4, 0x868a92], dark: 0x4b4f5c, deep: 0x2b2d38, accent: 0x2f8f9c, second: 0xb8533c };

/** The city behind the commission window. Places are counted in blocks. */
export const city = {
    /** Size of one block in the scene. */
    scale: 0.1,
    /** Brightness of the city. It is dimmed, so the world of the client stands out. */
    shine: 0.42,
    view: { eye: [-27, 33, 93] as Place, look: [0, 10, 26] as Place, shift: -0.2, fov: 44, swing: 0.09, swingSpeed: 0.18 },
    /** World of the client, in the harbor. `middle` is its place, `buildDuration` is the time of one step. */
    world: { middle: [0, 10, 40] as Place, scale: 0.95, buildDuration: 1.8 },
    /** Drones that fly around the world and build it with beams. `radius` keeps them outside of it. */
    drones: { count: 6, radius: 14, speed: 0.4, idleHeight: 2, bob: 0.6 },
    shield: { at: [0, 0.5, 3.6] as Place, size: [23, 18] as [number, number], color: 0x5a6cff },
    /** Landing pads of the small ships. Each one stands somewhere else, so the two sides of the city differ. */
    parkedShips: [[24, 3.2, 49], [49, 3.2, -4], [-49, 3.2, 20]] as Place[],
    /** The round pad in front of the harbor, where the kitchen stands. */
    pad: { at: [0, 0, 85] as Place, radius: 19 },
    /** Ways of the small ships. In front of the harbor they fly under the pad: how many fly there and how many seconds one flight takes. */
    routes: [
        { points: [[6, -3, -6], [6, -5, 8], [5, -8, 34], [8, -14, 54], [14, -23, 72], [50, -10, 150]] as Place[], ships: 3, duration: 13 },
        { points: [[-80, -8, 150], [-14, -23, 72], [-9, -14, 54], [-5, -8, 34], [-6, -5, 8], [-6, -3, -6]] as Place[], ships: 3, duration: 14 },
        { points: [[-140, 24, 30], [-50, 30, 14], [-14, 34, 4], [40, 30, 8], [130, 34, -30]] as Place[], ships: 5, duration: 22 },
        { points: [[110, -14, 80], [50, -16, 60], [-10, -22, 64], [-100, -26, 20]] as Place[], ships: 4, duration: 20 },
    ],
    /** The carrier that flies far behind the city. `turn` is its direction, `length` is where it starts again. */
    carrier: { start: [74, 29, -142] as Place, turn: 1.01, scale: 0.32, speed: 1.6, length: 520, shine: 1.7 },
};

/** Flight to the city and back. Times are in seconds from the opening of the window. */
export const cityFlight = {
    /** The camera turns away from the system and stops. */
    turnDuration: 1.6,
    turn: { up: 0.42, left: 1.35 },
    /** Only when the camera stands still, the stars turn into streaks. */
    streakStart: 1.8,
    streakFull: 2.9,
    /** The sudden stop: the city is there at once, and the camera shakes. */
    jump: 3.3,
    streakFade: 0.15,
    arriveDuration: 0.18,
    /** How far the city is at the first moment, in the units of the scene. */
    distance: 40,
    shake: { duration: 0.5, angle: 0.011, speed: 55 },
    duration: 3.9,
    fovGrowth: 22,
    flash: { strength: 0.8, width: 0.16 },
    /** How fast the flight changes its direction when the window closes on the way. */
    turnBack: 4,
    streaks: { count: 420, length: 26, depth: 60, speed: 90, radius: 9.9, hue: 0.6, hueRange: 0.16 },
};
