const MAX_ROWS = 8;
const MIN_ROWS = 5;

/**
 * Layout of the core sample. A layer takes from 1/8 to 1/5 of the height. More than 8 renders go into two columns,
 * and more than 16 do not fit, so the core scrolls.
 */
export function coreLayout(count: number) {
    const layers = Number.isFinite(count) ? Math.max(1, Math.floor(count)) : 1;
    const columns = layers > MAX_ROWS ? 2 : 1;
    const rows = Math.ceil(layers / columns);
    return {
        columns,
        rows,
        /** Height of one layer as a part of the core. */
        height: 1 / Math.min(MAX_ROWS, Math.max(MIN_ROWS, rows)),
        /** Whether some of the core stays empty. */
        hasGap: rows < MIN_ROWS || layers % columns > 0,
    };
}
