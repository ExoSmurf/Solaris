type Axis = 'x' | 'y' | 'z';

/** Wartości na wybranych osiach; brakujące osie zostają bez zmian. */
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

export interface BodyConfig {
    id: string;
    /** Ścieżka do pliku .gltf. */
    model: string;
    position?: Axes;
    spin: number;
    scale?: number;
    /** Room for what surrounds the body in the close view, counted in its radii (1 when missing). */
    room?: number;
    orbit?: { speed: number; position?: Axes };
    wobble?: Wobble;
    /** Small rocks that circle around the body. */
    debris?: DebrisConfig;
    shadow?: 'cast' | 'both' | 'none';
    /** Id ciała, wokół którego krąży księżyc. */
    parent?: string;
    /** False dla księżyców. */
    showInBar?: boolean;
}

export interface SystemConfig {
    name: string;
    /** Size of the satellites around unexplored planets, the same in the whole system. */
    satelliteSize: number;
    bodies: BodyConfig[];
}

/** 1: Słońce, 2: czarna dziura. */
export type SolarNo = 1 | 2;

export const systems: Record<'sun' | 'blackhole', SystemConfig> = {
    sun: {
        name: 'Solar System',
        satelliteSize: 0.96,
        bodies: [
            {
                id: 'sun',
                model: '/models/sun/sun.gltf',
                position: { x: 0, y: 0, z: 0 },
                spin: 0.01,
                shadow: 'cast',
            },
            {
                id: 'venus',
                model: '/models/Venus/Venus.gltf',
                position: { x: 3 },
                spin: 0.01,
                orbit: {
                    speed: 0.00035,
                    position: { x: 0, y: 0 },
                },
            },
            {
                id: 'earth',
                model: '/models/earth/earth.gltf',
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
                model: '/models/moon/moon.gltf',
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
                model: '/models/saturn/saturn.gltf',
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
                model: '/models/pluto/pluto.gltf',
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
                model: '/models/blackhole/blackhole.gltf',
                position: { x: 0, y: 0, z: 0 },
                spin: 0.001,
                scale: 4,
                shadow: 'cast',
            },
            {
                id: 'pyrox',
                model: '/models/pyrox/pyrox.gltf',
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
                    model: '/models/pyrox/pyroxBlob.gltf',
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
                model: '/models/Mirethul/Mirethul.gltf',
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
                model: '/models/Aerolith/aerolith.gltf',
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
                model: '/models/skarnis/skarnis.gltf',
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
                model: '/models/neptune/neptune.gltf',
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
 * Księżyce nie mają przycisku na pasku ani własnego celu dla kamery.
 */
export function isMoon(body: BodyConfig) {
    return body.showInBar === false;
}

/** Planety potrzebne do „ALL SYSTEMS SCANNED": bez księżyców i ciał centralnych (pierwsze w każdym układzie). */
export const planetIds = Object.values(systems)
    .flatMap((system) => system.bodies.slice(1))
    .filter((body) => !isMoon(body))
    .map((body) => body.id);
