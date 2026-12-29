import { systems } from '../config/systems.js';

/** Planety potrzebne do „ALL SYSTEMS SCANNED": bez księżyców i ciał centralnych (pierwsze w każdym układzie). */
export const planetIds = Object.values(systems)
    .flatMap((system) => system.bodies.slice(1))
    .filter((body) => body.showInBar !== false)
    .map((body) => body.id);

