/** Learns how often every number comes, so the frequent ones take less space. */
export interface Model {
    counts: number[];
    total: number;
}

/**
 * Writes or reads the same data. Both sides call the same methods in the same order: the writer gets the values, and the reader
 * ignores what it gets and returns the written ones.
 */
export interface Coder {
    /** One of `count` numbers that are equally likely. */
    pick: (count: number, value: number) => number;
    /** A number from a model that learns on the way. */
    learn: (model: Model, value: number) => number;
    /** A number with these chances, which can have any sum. */
    expect: (chances: Float64Array, value: number) => number;
}

/** The world needs a longer code than it may have. */
export class TooLongError extends Error {}

const TOP = 2 ** 32;
const HALF = 2 ** 31;
const QUARTER = 2 ** 30;
const LESSON = 24;
const MOST = 4000;
/** Sum of the counts made from chances. */
const PRECISION = 65536;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** A model that starts from these counts. */
export const createModel = (counts: number[]): Model => ({ counts: [...counts], total: counts.reduce((sum, count) => sum + count, 0) });

function teach(model: Model, value: number) {
    model.counts[value] += LESSON;
    model.total += LESSON;
    if (model.total <= MOST) return;
    model.counts = model.counts.map((count) => Math.ceil(count / 2));
    model.total = model.counts.reduce((sum, count) => sum + count, 0);
}

/** Whole counts in place of chances. Also the smallest chance gets one, so every number can be written. */
function countChances(chances: Float64Array) {
    let sum = 0;
    for (const chance of chances) sum += chance;
    const counts = new Array<number>(chances.length);
    let total = 0;
    for (let i = 0; i < chances.length; i += 1) {
        counts[i] = 1 + Math.floor((chances[i] / sum) * (PRECISION - chances.length));
        total += counts[i];
    }
    return { counts, total };
}

/**
 * The range of an arithmetic coder. Every number narrows it, and `onBit` is called for every bit that both its ends already share.
 */
function createRange(onBit: (bit: 0 | 1 | null) => void) {
    let low = 0;
    let high = TOP - 1;
    return {
        get low() { return low; },
        get size() { return high - low + 1; },
        narrow(from: number, to: number, total: number) {
            const size = high - low + 1;
            high = low + Math.floor((size * to) / total) - 1;
            low += Math.floor((size * from) / total);
            for (;;) {
                let cut = 0;
                if (high < HALF) {
                    onBit(0);
                } else if (low >= HALF) {
                    onBit(1);
                    cut = HALF;
                } else if (low >= QUARTER && high < HALF + QUARTER) {
                    onBit(null);
                    cut = QUARTER;
                } else {
                    return;
                }
                low = (low - cut) * 2;
                high = (high - cut) * 2 + 1;
            }
        },
    };
}

/**
 * Writes numbers as text that fits in an address. Throws `TooLongError` as soon as the text gets longer than `most` letters.
 */
export function createWriter(most = Infinity): Coder & { end: () => string } {
    const bits: number[] = [];
    let waiting = 0;
    const range = createRange((bit) => {
        if (bit === null) waiting += 1;
        else put(bit);
    });

    function put(bit: 0 | 1) {
        if (bits.length > most * 6) throw new TooLongError('The code of the world is too long.');
        bits.push(bit);
        for (; waiting; waiting -= 1) bits.push(1 - bit);
    }

    function write({ counts, total }: Model, value: number) {
        let from = 0;
        for (let i = 0; i < value; i += 1) from += counts[i];
        range.narrow(from, from + counts[value], total);
        return value;
    }

    return {
        pick(count, value) {
            range.narrow(value, value + 1, count);
            return value;
        },
        learn(model, value) {
            write(model, value);
            teach(model, value);
            return value;
        },
        expect: (chances, value) => write(countChances(chances), value),
        end() {
            waiting += 1;
            put(range.low < QUARTER ? 0 : 1);
            while (bits.length % 6) bits.push(0);
            let text = '';
            for (let i = 0; i < bits.length; i += 6) text += LETTERS[bits.slice(i, i + 6).reduce((sum, bit) => sum * 2 + bit, 0)];
            return text.replace(/A+$/, '');
        },
    };
}

/** Reads the numbers back. Missing letters at the end count as zeros. Throws when the text has other letters. */
export function createReader(text: string): Coder {
    const letters = [...text].map((letter) => LETTERS.indexOf(letter));
    if (letters.includes(-1)) throw new Error('The code of the world has a wrong letter.');
    let at = 0;
    const nextBit = () => {
        const bit = ((letters[Math.floor(at / 6)] ?? 0) >> (5 - (at % 6))) & 1;
        at += 1;
        return bit;
    };
    let value = 0;
    for (let i = 0; i < 32; i += 1) value = value * 2 + nextBit();
    const range = createRange((bit) => {
        const cut = bit === null ? QUARTER : bit * HALF;
        value = (value - cut) * 2 + nextBit();
    });
    const find = (total: number) => Math.floor(((value - range.low + 1) * total - 1) / range.size);

    function read({ counts, total }: Model) {
        const wanted = find(total);
        let from = 0;
        let found = 0;
        while (from + counts[found] <= wanted) {
            from += counts[found];
            found += 1;
        }
        range.narrow(from, from + counts[found], total);
        return found;
    }

    return {
        pick(count) {
            const found = find(count);
            range.narrow(found, found + 1, count);
            return found;
        },
        learn(model) {
            const found = read(model);
            teach(model, found);
            return found;
        },
        expect: (chances) => read(countChances(chances)),
    };
}
