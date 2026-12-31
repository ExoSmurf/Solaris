import { jars } from '../../config/kitchen.ts';
import { blocks } from './blocks.ts';
import type { Family } from './blocks.ts';
import { CELLS } from './ground.ts';
import type { Ground } from './ground.ts';

export interface TicketRow {
    name: string;
    amount: string;
}

type Census = ReturnType<typeof takeCensus>;

const SEA = 45_000;
const LAKE = 6000;

/**
 * Counts what lies on the plate: the share of every block on the dry land, and how many cells are under water.
 */
export function takeCensus({ height, water, stream, block, isPlate }: Ground) {
    const counts = new Uint32Array(blocks.length);
    let land = 0;
    let wet = 0;
    for (let cell = 0; cell < CELLS; cell += 1) {
        if (!isPlate[cell]) continue;
        if (water[cell] || stream[cell]) {
            wet += 1;
        } else if (height[cell]) {
            counts[block[cell]] += 1;
            land += 1;
        }
    }
    const shares = [...counts].map((count, i) => ({ block: i, share: count / Math.max(1, land) }));
    return { shares: shares.filter(({ block: i, share }) => i > 0 && share > 0.01).sort((a, b) => b.share - a.share), wet, raw: shares[0].share };
}

const percent = (share: number) => `${Math.round(share * 100)}%`;

/** Rows of the ticket: the main blocks, the water and the trees. */
export function ticketRows({ shares, wet }: Census, waterKind: number, trees: number): TicketRow[] {
    const rows = shares.slice(0, 7).map(({ block, share }) => ({ name: blocks[block].name, amount: percent(share) }));
    const size = wet > LAKE ? 'a lake' : 'a splash';
    if (wet) rows.push({ name: waterKind ? jars.water.kinds[waterKind].name.toLowerCase() : 'water', amount: wet > SEA ? 'a sea' : size });
    if (trees) rows.push({ name: 'trees and rocks', amount: String(trees) });
    return rows;
}

/** The main blocks in one line, for the brief. */
export function mainBlocks({ shares }: Census) {
    return shares.filter(({ share }) => share > 0.04).slice(0, 5).map(({ block, share }) => `${blocks[block].name} ${percent(share)}`).join(', ');
}

/** Name and description of a world that the visitor made without a recipe. */
export function describeDish({ shares, wet, raw }: Census, shape: string, trees: number) {
    const shareOf = (...families: Family[]) => shares.reduce((sum, { block, share }) => (families.includes(blocks[block].family) ? sum + share : sum), 0);
    const styles: [boolean, string][] = [
        [shareOf('lava') > 0.35, 'Overcooked'],
        [shareOf('lava') > 0.03, 'Flambéed'],
        [shareOf('obsidian', 'ash') > 0.08, 'Slightly burnt'],
        [shareOf('snow') > 0.45, 'Deep-frozen'],
        [raw + shareOf('rock') > 0.8, 'Raw'],
        [shareOf('grass') > 0.4, 'Garden-fresh'],
        [shareOf('sand') > 0.4, 'Sun-dried'],
    ];
    const extras: [boolean, string][] = [
        [shareOf('lava') > 0.01, 'hot lava sauce'],
        [shareOf('snow') > 0.05, 'a pinch of snow'],
        [shareOf('sand') > 0.05, 'toasted sand'],
        [shareOf('grass') > 0.05, 'fresh grass'],
        [wet > 0, wet > SEA ? 'plenty of sea broth' : 'a little water'],
        [trees > 4, `${trees} hand-planted trees and rocks`],
    ];
    const served = extras.filter(([isThere]) => isThere).map(([, text]) => text).slice(0, 3);
    const last = served.pop();
    const style = styles.find(([fits]) => fits)?.[1] ?? 'Mixed';
    const start = served.length ? `${served.join(', ')} and ` : '';
    return {
        name: `${style} ${shape.toLowerCase()}`,
        note: last ? `Served with ${start}${last}.` : 'Served plain, for people who like to imagine the rest.',
    };
}
