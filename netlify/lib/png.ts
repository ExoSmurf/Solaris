import { crc32, deflateSync } from 'node:zlib';

export interface Picture {
    width: number;
    height: number;
    /** Red, green and blue of every pixel. */
    colors: Uint8Array;
}

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const TAKE_ABOVE = 2;

function chunk(name: string, data: Buffer) {
    const body = Buffer.concat([Buffer.from(name), data]);
    const ends = Buffer.alloc(8);
    ends.writeUInt32BE(data.length);
    ends.writeUInt32BE(crc32(body), 4);
    return Buffer.concat([ends.subarray(0, 4), body, ends.subarray(4)]);
}

/**
 * Packs a picture into a PNG file. Every row keeps how much it differs from the one above, because that packs well.
 */
export function toPng({ width, height, colors }: Picture) {
    const row = width * 3;
    const raw = Buffer.alloc((row + 1) * height);
    for (let y = 0; y < height; y += 1) {
        const at = y * (row + 1);
        raw[at] = TAKE_ABOVE;
        for (let i = 0; i < row; i += 1) raw[at + 1 + i] = colors[y * row + i] - (y ? colors[(y - 1) * row + i] : 0);
    }
    const header = Buffer.alloc(13);
    header.writeUInt32BE(width);
    header.writeUInt32BE(height, 4);
    header.set([8, 2], 8);
    return Buffer.concat([SIGNATURE, chunk('IHDR', header), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
