export const MAP_COLUMNS = 32;
export const MAP_ROWS = 10;

const TONES = 4;
/** Middle of the unmapped hole. */
const HOLE = { x: 21, y: 4 };

const distanceToHole = (x: number, y: number) => {
    const right = x - HOLE.x;
    const down = (y - HOLE.y) * 1.6;
    return Math.hypot(right, down) + 1.6 * Math.sin(right * 1.3 + down);
};

/**
 * Cells of the small map in the panel. A cell is visible when the mapped part of the planet is above its `lostBelow`,
 * so the hole grows from its middle.
 */
export const mapCells = Array.from({ length: MAP_COLUMNS * MAP_ROWS }, (_, i) => ({ x: i % MAP_COLUMNS, y: Math.floor(i / MAP_COLUMNS) }))
    .sort((a, b) => distanceToHole(b.x, b.y) - distanceToHole(a.x, a.y))
    .map(({ x, y }, order, { length }) => ({
        x,
        y,
        tone: Math.min(TONES - 1, Math.floor(Math.sin(x * 0.55) + Math.cos(y * 0.8 + x * 0.2) + 2)),
        lostBelow: order / length,
    }));
