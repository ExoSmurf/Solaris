type Axis = 'x' | 'y' | 'z';

/** Values on the chosen axes; missing axes stay unchanged. */
export type Axes = Partial<Record<Axis, number>>;

interface Turn {
    axis: Axis;
    step: number;
}

export interface Wobble extends Turn {
    limit: number;
    followers?: { id: string; down?: Turn; up?: Turn }[];
}

export interface DebrisConfig {
    model: string;
    /** Free space between rings, and between the first ring and the planet. */
    gap: number;
    /** From the closest to the furthest. Size is the longest side of a piece, tilt is in radians. */
    rings: { count: number; size: number; speed: number; tilt: { x: number; z: number } }[];
}

export interface VisitorConfig {
    /** Name of the model in the file with spacecraft. */
    model: string;
    /** Its length, in world units. */
    size: number;
    /** How far from the middle it flies, in radii of the planet. */
    distance: number;
    /** Angle between the orbit and the equator, in radians. */
    tilt: number;
    /** Radians per 60 FPS frame. */
    speed: number;
}

export interface BodyConfig {
    id: string;
    /** Path to the .gltf file. */
    /** File with the model. Bodies without it are built in code. */
    model?: string;
    /** Width, height and depth of a body built in code. */
    size?: [number, number, number];
    position?: Axes;
    spin: number;
    scale?: number;
    /** Room for what surrounds the body in the close view, counted in its radii (1 when missing). */
    room?: number;
    orbit?: { speed: number; position?: Axes };
    wobble?: Wobble;
    /** Small rocks that circle around the body. */
    debris?: DebrisConfig;
    /** A spacecraft that circles around the planet. */
    visitor?: VisitorConfig;
    /** Id of the body that the moon circles around. */
    parent?: string;
    /** False for moons. */
    showInBar?: boolean;
}

export interface SystemConfig {
    name: string;
    /** Size of the satellites around unexplored planets, the same in the whole system. */
    satelliteSize: number;
    bodies: BodyConfig[];
}

/** 1: the Sun, 2: the black hole. */
export type SolarNo = 1 | 2;

const modelPath = (bodyId: string, file = 'model') => `/planets/${bodyId}/${file}.gltf`;

export const systems: Record<'sun' | 'blackhole', SystemConfig> = {
    sun: {
        name: 'Solar System',
        satelliteSize: 0.42,
        bodies: [
            {
                id: 'sun',
                size: [1.4375, 1.4375, 1.4375],
                position: { x: 0, y: 0, z: 0 },
                spin: 0.01,
            },
            {
                id: 'venus',
                model: modelPath('venus'),
                position: { x: 3 },
                spin: 0.01,
                orbit: {
                    speed: 0.00035,
                    position: { x: 0, y: 0 },
                },
            },
            {
                id: 'earth',
                model: modelPath('earth'),
                visitor: { model: 'iss', size: 0.3, distance: 1.05, tilt: 0.9, speed: 0.0035 },
                position: { x: -9 },
                spin: 0.01,
                orbit: {
                    speed: 0.005,
                    position: { x: 0 },
                },
                wobble: {
                    axis: 'x',
                    limit: 0.5,
                    step: 0.002,
                    followers: [
                        {
                            id: 'moon',
                            down: { axis: 'x', step: 0.01 },
                            up: { axis: 'y', step: 0.01 },
                        },
                    ],
                },
            },
            {
                id: 'moon',
                model: modelPath('moon'),
                parent: 'earth',
                position: { x: 1 },
                spin: 0.02,
                orbit: {
                    speed: -0.001,
                    position: { x: 0, y: 0 },
                },
                showInBar: false,
            },
            {
                id: 'saturn',
                size: [6.8875, 1.525, 6.8875],
                position: { x: 17.2 },
                spin: 0.01,
                orbit: {
                    speed: 0.0008,
                    position: { x: 0, y: 0 },
                },
                wobble: {
                    axis: 'x',
                    limit: 0.7,
                    step: 0.002,
                },
            },
            {
                id: 'pluto',
                model: modelPath('pluto'),
                position: { x: -24.6 },
                spin: 0.01,
                orbit: {
                    speed: 0.0005,
                    position: { x: 0, y: 0 },
                },
            },
        ],
    },

    blackhole: {
        name: 'Black Hole System',
        satelliteSize: 0.36,
        bodies: [
            {
                id: 'blackhole',
                size: [1.25, 0.625, 1.25],
                position: { x: 0, y: 0, z: 0 },
                spin: 0.001,
                scale: 4,
            },
            {
                id: 'pyrox',
                model: modelPath('pyrox'),
                position: { z: -5 },
                spin: 0.005,
                orbit: {
                    speed: -0.001,
                    position: { x: 0, y: 0 },
                },
                wobble: {
                    axis: 'x',
                    limit: 0.5,
                    step: 0.0036,
                },
                debris: {
                    model: modelPath('pyrox', 'rock'),
                    gap: 0.008,
                    rings: [
                        { count: 4, size: 0.05, speed: 0.006, tilt: { x: 0.35, z: 0.2 } },
                        { count: 2, size: 0.1, speed: -0.0035, tilt: { x: -0.5, z: 0.45 } },
                        { count: 5, size: 0.035, speed: 0.0045, tilt: { x: 1.1, z: -0.3 } },
                        { count: 3, size: 0.07, speed: 0.0025, tilt: { x: -0.2, z: -0.6 } },
                        { count: 5, size: 0.03, speed: -0.004, tilt: { x: 0.7, z: 0.9 } },
                        { count: 3, size: 0.08, speed: -0.0018, tilt: { x: 0.15, z: -0.15 } },
                    ],
                },
            },
            {
                id: 'mirethul',
                model: modelPath('mirethul'),
                position: { x: -8 },
                spin: 0.003,
                room: 2.2,
                orbit: {
                    speed: 0.0001,
                    position: { x: 0, y: 0 },
                },
            },
            {
                id: 'aerolith',
                size: [1.5, 0.5625, 1.5],
                position: { x: 12.2 },
                spin: 0.005,
                room: 1.1,
                scale: 2,
                orbit: {
                    speed: 0.0003,
                    position: { x: 0, y: 0 },
                },
            },
            {
                id: 'skarnis',
                size: [0.5625, 0.5625, 0.5625],
                position: { z: 18.3 },
                spin: 0,
                room: 1.25,
                scale: 4,
                orbit: {
                    speed: 0.001,
                    position: { x: 0, y: 0 },
                },
            },
            {
                id: 'neptune',
                model: modelPath('neptune'),
                position: { y: 0, z: 23.3 },
                spin: 0.007,
                room: 1.15,
                orbit: {
                    speed: 0.0002,
                },
            },
        ],
    },
};

export const solarSystems: Record<SolarNo, SystemConfig> = { 1: systems.sun, 2: systems.blackhole };

/**
 * Moons have no button on the bar and no camera target of their own.
 */
export function isMoon(body: BodyConfig) {
    return body.showInBar === false;
}

/** Planets needed for "ALL SYSTEMS SCANNED": without moons and central bodies (the first one in every system). */
export const planetIds = Object.values(systems)
    .flatMap((system) => system.bodies.slice(1))
    .filter((body) => !isMoon(body))
    .map((body) => body.id);
