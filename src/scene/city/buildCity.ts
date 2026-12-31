import { city, cityLight } from '../../config/city.ts';
import { bakeBlocks, sketchLines } from './bake.ts';
import type { Place } from './blockGrid.ts';
import { planCarrier } from './carrierPlan.ts';
import { planCity } from './cityPlan.ts';
import { planClientWorld } from './clientWorld.ts';
import { measureGround } from './ground.ts';
import { planPad } from './padPlan.ts';

export type CityBlocks = ReturnType<typeof buildCity>;

/** The sun as seen from the carrier, which is turned to the side. */
function sunFromCarrier(): Place {
    const [x, y, z] = cityLight.sun;
    const cos = Math.cos(city.carrier.turn);
    const sin = Math.sin(city.carrier.turn);
    return [x * cos - z * sin, y, x * sin + z * cos];
}

/**
 * Builds all the blocks of the city, its pad, the carrier and the world of the client. It takes about a second, so it runs in a worker.
 */
export function buildCity() {
    const hull = planCity();
    const carrier = planCarrier(sunFromCarrier());
    const pad = planPad();
    const client = planClientWorld();
    const world = bakeBlocks(client.grid, client.light, { order: client.order, bare: client.bare });
    return {
        city: bakeBlocks(hull.grid, hull.light),
        pad: bakeBlocks(pad.grid, pad.light),
        carrier: bakeBlocks(carrier.grid, carrier.light),
        world,
        sketch: sketchLines(client.grid),
        ground: measureGround(world),
    };
}
