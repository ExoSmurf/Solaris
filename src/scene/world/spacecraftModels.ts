import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Triple = [number, number, number];
/** Color, middle and size of one box. The satellite looks along +z, where its lens is. */
type Part = [color: number, middle: Triple, size: Triple];

const WHITE = 0xa4a7b4;
const GRAY = 0x8b90a0;
const GOLD = 0xd9a441;
const BLUE = 0x3f5fc4;
const VIOLET = 0x5a3fb8;
const TEAL = 0x2f8f9c;
const RED = 0xc4483f;
const LENS = 0xc79bff;
const GAS = 0x6fd9a0;

const bothSides = (make: (side: number) => Part[]) => [...make(-1), ...make(1)];

/** A tank of gas between two metal caps. */
const tank = ([x, y, z]: Triple): Part[] => [
    [GAS, [x, y, z], [0.15, 0.15, 0.17]],
    [WHITE, [x, y, z + 0.1], [0.165, 0.165, 0.03]],
    [WHITE, [x, y, z - 0.1], [0.165, 0.165, 0.03]],
];

const SATELLITES: Part[][] = [
    [
        [WHITE, [0, 0, 0], [0.09, 0.09, 0.11]],
        [LENS, [0, 0, 0.07], [0.045, 0.045, 0.04]],
        [GRAY, [0, 0, 0], [0.3, 0.015, 0.015]],
        ...bothSides((side) => [[VIOLET, [side * 0.115, 0, 0], [0.065, 0.02, 0.11]], [VIOLET, [side * 0.19, 0, 0], [0.065, 0.02, 0.11]]]),
    ],
    [
        [GOLD, [0, 0, -0.03], [0.08, 0.08, 0.2]],
        [LENS, [0, 0, 0.09], [0.05, 0.05, 0.05]],
        [WHITE, [0, 0, -0.14], [0.11, 0.11, 0.03]],
        ...bothSides((side) => [[BLUE, [0, side * 0.17, -0.03], [0.1, 0.2, 0.02]], [GRAY, [0, side * 0.055, -0.03], [0.02, 0.04, 0.02]]]),
    ],
    [
        [GRAY, [0, 0, 0], [0.12, 0.12, 0.08]],
        [WHITE, [0, 0, 0.05], [0.2, 0.2, 0.02]],
        [LENS, [0, 0, 0.09], [0.04, 0.04, 0.06]],
        [TEAL, [-0.2, 0, -0.02], [0.2, 0.1, 0.02]],
        [GRAY, [0.12, 0, -0.02], [0.14, 0.015, 0.015]],
        [RED, [0.2, 0, -0.02], [0.03, 0.03, 0.03]],
    ],
    [
        [WHITE, [0, 0, 0], [0.13, 0.13, 0.13]],
        [LENS, [0, 0, 0.08], [0.07, 0.07, 0.03]],
        [RED, [0, 0.075, 0], [0.13, 0.02, 0.04]],
        ...bothSides((side) => [[GRAY, [side * 0.05, 0.13, -0.05], [0.012, 0.14, 0.012]], [GRAY, [side * 0.05, -0.13, -0.05], [0.012, 0.14, 0.012]]]),
    ],
    [
        [GRAY, [0, 0, 0], [0.34, 0.05, 0.05]],
        [WHITE, [0, 0, 0], [0.08, 0.1, 0.1]],
        [LENS, [0, 0, 0.07], [0.05, 0.05, 0.05]],
        ...bothSides((side) => [[GOLD, [side * 0.14, 0.09, 0], [0.09, 0.13, 0.015]], [GOLD, [side * 0.14, -0.09, 0], [0.09, 0.13, 0.015]]]),
    ],
    [
        [TEAL, [0, 0, -0.02], [0.07, 0.07, 0.16]],
        [LENS, [0, 0, 0.075], [0.04, 0.04, 0.04]],
        ...bothSides((side) => [
            [WHITE, [side * 0.12, 0, -0.06], [0.03, 0.24, 0.05]],
            [WHITE, [0, side * 0.12, -0.06], [0.24, 0.03, 0.05]],
            [GRAY, [side * 0.075, 0, -0.06], [0.08, 0.015, 0.015]],
        ]),
    ],
    [
        [WHITE, [0, 0, 0], [0.1, 0.06, 0.14]],
        [LENS, [0, 0, 0.085], [0.05, 0.03, 0.04]],
        [BLUE, [0, 0.045, -0.04], [0.32, 0.015, 0.1]],
        [GOLD, [0, -0.06, -0.03], [0.05, 0.07, 0.05]],
        [RED, [0, 0.1, -0.09], [0.02, 0.1, 0.02]],
    ],
    [
        [GOLD, [0, 0, 0], [0.14, 0.08, 0.08]],
        [LENS, [0, 0, 0.06], [0.06, 0.04, 0.04]],
        [GRAY, [0, 0, -0.1], [0.02, 0.02, 0.14]],
        [VIOLET, [0, 0, -0.18], [0.24, 0.16, 0.015]],
    ],
    [
        [RED, [0, 0, 0], [0.07, 0.07, 0.1]],
        [LENS, [0, 0, 0.07], [0.04, 0.04, 0.05]],
        [WHITE, [0, 0, -0.07], [0.16, 0.16, 0.04]],
        ...bothSides((side) => [[TEAL, [side * 0.14, side * 0.09, -0.07], [0.1, 0.08, 0.015]], [TEAL, [side * 0.14, side * -0.09, -0.07], [0.1, 0.08, 0.015]]]),
    ],
];

export type StationName = 'wheel' | 'hauler' | 'wings' | 'mothership' | 'observatory';

/** Stations where satellites wait for their shift, one for each planet. Every part has its own color. */
const STATIONS: Record<StationName, Part[]> = {
    /** A square ring around the living part, like the rings of Saturn. */
    wheel: [
        [WHITE, [0, 0, 0], [0.18, 0.18, 0.3]],
        [LENS, [0, 0, 0.16], [0.08, 0.08, 0.02]],
        [GOLD, [0, 0, -0.18], [0.12, 0.12, 0.06]],
        [GRAY, [0, 0, 0], [0.8, 0.035, 0.035]],
        [GRAY, [0, 0, 0], [0.035, 0.8, 0.035]],
        ...bothSides((side) => [
            [WHITE, [side * 0.43, 0, 0], [0.09, 0.62, 0.12]],
            [WHITE, [0, side * 0.43, 0], [0.62, 0.09, 0.12]],
            [GOLD, [side * 0.37, side * 0.37, 0], [0.14, 0.14, 0.1]],
            [GOLD, [side * 0.37, side * -0.37, 0], [0.14, 0.14, 0.1]],
            [LENS, [side * 0.43, 0, 0.065], [0.03, 0.44, 0.01]],
            [LENS, [0, side * 0.43, 0.065], [0.44, 0.03, 0.01]],
        ]),
    ],
    /** A long ship that carries Mirethium gas: the crew in front, four tanks on the spine, big engines behind. */
    hauler: [
        [GRAY, [0, 0, -0.04], [0.05, 0.05, 0.8]],
        [WHITE, [0, 0, 0.38], [0.18, 0.14, 0.2]],
        [WHITE, [0, 0, 0.5], [0.12, 0.09, 0.06]],
        [LENS, [0, 0.03, 0.535], [0.09, 0.03, 0.01]],
        [RED, [0, 0.075, 0.36], [0.07, 0.012, 0.16]],
        [GRAY, [0, 0, -0.4], [0.24, 0.12, 0.14]],
        ...bothSides((side) => [
            ...tank([side * 0.12, 0, 0.12]),
            ...tank([side * 0.12, 0, -0.15]),
            [GOLD, [side * 0.12, 0, -0.5], [0.13, 0.13, 0.08]],
            [LENS, [side * 0.12, 0, -0.545], [0.09, 0.09, 0.01]],
            [BLUE, [side * 0.3, 0, -0.38], [0.3, 0.015, 0.14]],
            [BLUE, [0, side * 0.2, -0.38], [0.015, 0.28, 0.12]],
        ]),
    ],
    /** Long solar wings, with a laboratory above and a storage below. */
    wings: [
        [WHITE, [0, 0, 0], [0.16, 0.16, 0.34]],
        [GRAY, [0, 0, 0], [1, 0.03, 0.03]],
        [GRAY, [0, 0, 0.19], [0.1, 0.1, 0.04]],
        [LENS, [0, 0, 0.215], [0.06, 0.06, 0.02]],
        [TEAL, [0, 0.14, -0.06], [0.12, 0.12, 0.16]],
        [LENS, [0, 0.16, 0.025], [0.08, 0.02, 0.01]],
        [GOLD, [0, -0.14, -0.06], [0.14, 0.12, 0.12]],
        [RED, [0, 0.215, -0.06], [0.06, 0.03, 0.06]],
        [GRAY, [0, 0.29, -0.06], [0.012, 0.12, 0.012]],
        [WHITE, [0, 0, -0.22], [0.1, 0.1, 0.1]],
        ...bothSides((side) => [
            [WHITE, [side * 0.17, 0, 0], [0.12, 0.1, 0.1]],
            [LENS, [side * 0.17, 0.02, 0.055], [0.08, 0.02, 0.01]],
            [BLUE, [side * 0.33, 0.15, 0], [0.13, 0.24, 0.015]],
            [BLUE, [side * 0.33, -0.15, 0], [0.13, 0.24, 0.015]],
            [BLUE, [side * 0.48, 0.15, 0], [0.13, 0.24, 0.015]],
            [BLUE, [side * 0.48, -0.15, 0], [0.13, 0.24, 0.015]],
        ]),
    ],
    /** A mothership: an open hangar in front, satellites docked on both sides, a bridge on top and engines behind. */
    mothership: [
        [WHITE, [0, 0, -0.16], [0.26, 0.2, 0.4]],
        [WHITE, [0, 0.1, 0.16], [0.26, 0.04, 0.28]],
        [WHITE, [0, -0.1, 0.16], [0.26, 0.04, 0.28]],
        [LENS, [0, 0, 0.045], [0.2, 0.14, 0.01]],
        [GOLD, [0, 0, 0.17], [0.07, 0.07, 0.09]],
        [BLUE, [0, 0, 0.17], [0.17, 0.05, 0.015]],
        [RED, [0, 0.125, 0.16], [0.08, 0.012, 0.28]],
        [GRAY, [0, 0.16, -0.18], [0.16, 0.12, 0.2]],
        [LENS, [0, 0.18, -0.075], [0.12, 0.04, 0.01]],
        [GRAY, [0, 0.3, -0.22], [0.012, 0.18, 0.012]],
        [GRAY, [0, 0, -0.1], [0.62, 0.04, 0.05]],
        ...bothSides((side) => [
            [WHITE, [side * 0.115, 0, 0.16], [0.03, 0.16, 0.28]],
            [GRAY, [side * 0.31, 0, -0.1], [0.05, 0.08, 0.44]],
            [GOLD, [side * 0.385, 0, 0.02], [0.08, 0.06, 0.06]],
            [BLUE, [side * 0.385, 0, 0.02], [0.02, 0.2, 0.05]],
            [TEAL, [side * 0.385, 0, -0.2], [0.08, 0.06, 0.06]],
            [VIOLET, [side * 0.385, 0, -0.2], [0.02, 0.2, 0.05]],
            [GRAY, [side * 0.08, 0, -0.4], [0.09, 0.12, 0.1]],
            [LENS, [side * 0.08, 0, -0.455], [0.06, 0.08, 0.01]],
        ]),
    ],
    /** A huge antenna that listens to the far Neptune. */
    observatory: [
        [WHITE, [0, 0, -0.14], [0.16, 0.16, 0.26]],
        [TEAL, [0, 0, -0.3], [0.24, 0.24, 0.08]],
        [GRAY, [0, 0, 0.03], [0.06, 0.06, 0.1]],
        [WHITE, [0, 0, 0.09], [0.36, 0.36, 0.03]],
        [LENS, [0, 0, 0.32], [0.06, 0.06, 0.06]],
        [GRAY, [0, 0, 0.2], [0.02, 0.02, 0.2]],
        [LENS, [0, 0.085, -0.14], [0.08, 0.01, 0.16]],
        ...bothSides((side) => [
            [WHITE, [side * 0.24, 0, 0.13], [0.13, 0.36, 0.03]],
            [WHITE, [0, side * 0.24, 0.13], [0.36, 0.13, 0.03]],
            [TEAL, [side * 0.33, 0, 0.18], [0.07, 0.24, 0.03]],
            [TEAL, [0, side * 0.33, 0.18], [0.24, 0.07, 0.03]],
            [VIOLET, [side * 0.27, 0, -0.3], [0.28, 0.12, 0.015]],
        ]),
    ],
};

/**
 * Joins the boxes into one geometry with their colors saved in it.
 */
function build(parts: Part[], size: number) {
    const boxes = parts.map(([color, middle, sides]) => {
        const box = new THREE.BoxGeometry(...sides).translate(...middle);
        const { r, g, b } = new THREE.Color(color);
        const colors = Array.from({ length: box.getAttribute('position').count }, () => [r, g, b]).flat();
        return box.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    });
    return mergeGeometries(boxes).scale(size, size, size);
}

/** All satellites, each looks different. */
export const createSatelliteModels = (size: number) => SATELLITES.map((parts) => build(parts, size));

/** The station of one planet. */
export const createStationModel = (name: StationName, size: number) => build(STATIONS[name], size);
