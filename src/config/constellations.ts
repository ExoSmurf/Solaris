export interface ConstellationShape {
    /** Where it hangs: degrees to the right of the first one, as seen from the camera at the stars. */
    turn: number;
    /** Places of the stars, seen from the front. The first one is chosen at the start. A bigger z is closer to the camera. */
    stars: [x: number, y: number, z: number][];
    /** Pairs of stars, in the order in which the lines are drawn. */
    edges: [number, number][];
}

/** A block, a pickaxe and a sword. They fit in a circle with a radius of about 1. */
export const constellations: ConstellationShape[] = [
    {
        turn: 0,
        stars: [[0, 0, 1.06], [0, 1, -0.35], [0.87, 0.5, 0.35], [0.87, -0.5, -0.35], [0, -1, 0.35], [-0.87, -0.5, -0.35], [-0.87, 0.5, 0.35]],
        edges: [[1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 1], [6, 0], [0, 2], [0, 4]],
    },
    {
        turn: 48,
        stars: [[0.68, 0.68, 0], [0.12, 0.94, 0], [-0.55, 0.72, 0], [0.94, 0.12, 0], [0.72, -0.55, 0], [-0.85, -0.85, 0]],
        edges: [[2, 1], [1, 0], [0, 3], [3, 4], [0, 5]],
    },
    {
        turn: 96,
        stars: [[-0.28, -0.28, 0], [0.92, 0.92, 0], [-0.7, 0.14, 0], [0.14, -0.7, 0], [-0.88, -0.88, 0]],
        edges: [[1, 0], [0, 2], [0, 3], [0, 4]],
    },
];
