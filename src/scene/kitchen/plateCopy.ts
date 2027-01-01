import type { Ground } from './ground.ts';
import type { PlateWorld } from './plateWorld.ts';
import type { Prop } from './trees.ts';

/** Everything that a visitor can change on the ground, cell by cell. */
export const LAYERS = ['height', 'water', 'block', 'stream', 'next'] as const;

/** A world that can go to a worker or come back from it. */
export type PlateCopy = Pick<Ground, typeof LAYERS[number] | 'waterKind' | 'under'> & { props: Prop[] };

/** Takes the world from the plate. The layers are still the ones of the plate, until they are sent. */
export function copyPlate({ ground: { height, water, block, stream, next, waterKind, under }, trees }: PlateWorld): PlateCopy {
    return { height, water, block, stream, next, waterKind, under, props: [...trees.placed] };
}

/** Puts a copied world on the plate, where nothing moves any more. */
export function putPlate(plate: PlateWorld, copy: PlateCopy) {
    const { ground, trees } = plate;
    plate.stop();
    for (const name of LAYERS) ground[name].set(copy[name]);
    ground.waterKind = copy.waterKind;
    ground.under = copy.under;
    ground.dirty.fill(1);
    trees.replace(copy.props);
}
