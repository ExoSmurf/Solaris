type Point = [x: number, y: number];
type Edge = [from: Point, to: Point];

/** Everything on the printed page is counted in millimeters. */
export const page = { width: 259, height: 186 };
export const FACE = 55;
/**
 * Upper left corner of the picture with all the sides, 4 wide and 3 tall: left, front, right and back in the middle row,
 * top and bottom over and under the front.
 */
export const corner: Point = [2, 9];

const TAB = 7;
/** Edges with a tab for glue, clockwise around the side they belong to, one for every two edges that meet in the cube. */
const glued: Edge[] = [
    [[1, 0], [2, 0]],
    [[2, 0], [2, 1]],
    [[1, 1], [1, 0]],
    [[4, 1], [4, 2]],
    [[2, 2], [2, 3]],
    [[2, 3], [1, 3]],
    [[1, 3], [1, 2]],
];

/** Lines to fold between two sides. */
const folded: Edge[] = [
    [[1, 1], [2, 1]],
    [[1, 1], [1, 2]],
    [[2, 1], [2, 2]],
    [[3, 1], [3, 2]],
    [[1, 2], [2, 2]],
];

const place = ([x, y]: Point): Point => [corner[0] + x * FACE, corner[1] + y * FACE];

function tab([from, to]: Edge) {
    const [a, b] = [place(from), place(to)];
    const along = [(b[0] - a[0]) / FACE, (b[1] - a[1]) / FACE];
    const corners = [
        a,
        [a[0] + (along[0] + along[1]) * TAB, a[1] + (along[1] - along[0]) * TAB],
        [b[0] - (along[0] - along[1]) * TAB, b[1] - (along[1] + along[0]) * TAB],
        b,
    ];
    return `M${corners.map((point) => point.join(' ')).join('L')}`;
}

export const tabs = glued.map(tab);
export const folds = folded.map((edge) => `M${edge.map((point) => place(point).join(' ')).join('L')}`).join('');
