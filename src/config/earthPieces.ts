export interface EarthPiece {
    kind: 'core' | 'ground' | 'cloud' | 'whole';
    /** Pieces with a higher layer cover the lower ones. */
    layer: number;
    /** Corner of the piece in `sprites/earth-pieces.webp`, in pixels. */
    at: [x: number, y: number];
    /** Place of the piece in the finished picture, in pixels. */
    box: [left: number, top: number, width: number, height: number];
    /** Middle of the piece, as a part of the finished picture. */
    middle: [x: number, y: number];
    /** Move by one block away from the planet, as a part of the finished picture. */
    way: [x: number, y: number];
}

/** Side of the finished picture and size of the file with the pieces, in pixels. */
export const pictureSize = 512;
export const sheetSize = { width: 1024, height: 599 };

/** Earth cut into pieces, in the order in which they land. The core waits for them, and the whole planet covers them at the end. */
export const earthPieces: EarthPiece[] = [
    { kind: 'core', layer: 14, at: [529, 0], box: [181, 173, 150, 166], middle: [0.5, 0.5], way: [0, 0] },
    { kind: 'ground', layer: 5, at: [664, 295], box: [165, 231, 135, 131], middle: [0.4755, 0.5796], way: [-0.0082, 0.0266] },
    { kind: 'ground', layer: 16, at: [264, 441], box: [175, 297, 154, 101], middle: [0.5062, 0.6602], way: [0.002, 0.0511] },
    { kind: 'ground', layer: 7, at: [139, 295], box: [255, 217, 138, 140], middle: [0.6175, 0.5561], way: [0.0358, 0.0171] },
    { kind: 'ground', layer: 8, at: [550, 295], box: [119, 223, 112, 139], middle: [0.3581, 0.5627], way: [-0.042, 0.0186] },
    { kind: 'ground', layer: 20, at: [279, 295], box: [245, 249, 129, 140], middle: [0.5702, 0.6119], way: [0.025, 0.0398] },
    { kind: 'ground', layer: 4, at: [407, 0], box: [211, 138, 120, 170], middle: [0.5244, 0.4541], way: [0.0077, -0.0144] },
    { kind: 'ground', layer: 22, at: [0, 441], box: [150, 228, 107, 126], middle: [0.3975, 0.5736], way: [-0.0357, 0.0256] },
    { kind: 'ground', layer: 17, at: [291, 0], box: [292, 157, 114, 192], middle: [0.6603, 0.5077], way: [0.0511, 0.0024] },
    { kind: 'ground', layer: 10, at: [823, 0], box: [126, 124, 131, 150], middle: [0.3732, 0.4217], way: [-0.0405, -0.025] },
    { kind: 'ground', layer: 27, at: [681, 0], box: [198, 188, 140, 159], middle: [0.5218, 0.5106], way: [0.0064, 0.0031] },
    { kind: 'ground', layer: 9, at: [410, 295], box: [229, 107, 138, 140], middle: [0.5815, 0.3507], way: [0.0227, -0.0416] },
    { kind: 'ground', layer: 21, at: [0, 295], box: [126, 133, 137, 144], middle: [0.3683, 0.4151], way: [-0.0388, -0.025] },
    { kind: 'ground', layer: 25, at: [801, 295], box: [230, 142, 163, 127], middle: [0.6009, 0.4136], way: [0.0311, -0.0266] },
    { kind: 'ground', layer: 15, at: [109, 441], box: [165, 105, 153, 116], middle: [0.4804, 0.3201], way: [-0.0056, -0.051] },
    { kind: 'cloud', layer: 26, at: [171, 569], box: [311, 303, 20, 26], middle: [0.6252, 0.6175], way: [0.0363, 0.0182] },
    { kind: 'cloud', layer: 24, at: [663, 441], box: [349, 231, 58, 40], middle: [0.7373, 0.4885], way: [0.0363, 0.0182] },
    { kind: 'cloud', layer: 13, at: [125, 569], box: [355, 330, 44, 28], middle: [0.7349, 0.6698], way: [0.0363, 0.0182] },
    { kind: 'cloud', layer: 11, at: [610, 441], box: [118, 183, 51, 44], middle: [0.2822, 0.4001], way: [-0.0363, -0.0182] },
    { kind: 'cloud', layer: 3, at: [939, 441], box: [126, 283, 36, 31], middle: [0.2791, 0.5819], way: [-0.0363, -0.0182] },
    { kind: 'cloud', layer: 0, at: [908, 441], box: [193, 222, 29, 32], middle: [0.4049, 0.4658], way: [-0.0363, -0.0182] },
    { kind: 'cloud', layer: 1, at: [723, 441], box: [179, 308, 137, 40], middle: [0.4843, 0.6448], way: [0, 0.0444] },
    { kind: 'cloud', layer: 19, at: [0, 569], box: [201, 123, 100, 30], middle: [0.491, 0.2693], way: [0.0, -0.0444] },
    { kind: 'cloud', layer: 23, at: [420, 441], box: [163, 330, 59, 57], middle: [0.3756, 0.7006], way: [-0.0363, 0.0182] },
    { kind: 'cloud', layer: 18, at: [885, 441], box: [118, 243, 21, 35], middle: [0.2499, 0.5088], way: [-0.0363, 0.0182] },
    { kind: 'cloud', layer: 28, at: [549, 441], box: [170, 237, 59, 50], middle: [0.3902, 0.5112], way: [-0.0363, 0.0182] },
    { kind: 'cloud', layer: 6, at: [102, 569], box: [386, 278, 21, 30], middle: [0.7739, 0.5726], way: [0.0363, -0.0182] },
    { kind: 'cloud', layer: 2, at: [481, 441], box: [296, 167, 66, 56], middle: [0.6439, 0.381], way: [0.0363, -0.0182] },
    { kind: 'cloud', layer: 12, at: [862, 441], box: [386, 178, 21, 39], middle: [0.7753, 0.382], way: [0.0363, -0.0182] },
    { kind: 'whole', layer: 29, at: [0, 0], box: [118, 105, 289, 293], middle: [0.5, 0.5], way: [0, 0] },
];
