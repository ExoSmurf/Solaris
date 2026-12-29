import type { BodyInfo } from '../../config/info.ts';

/**
 * Turns a value from config/info.ts into one plain line: without its own label, line breaks and hard spaces.
 */
function plain(value: string) {
    return value
        .replace(/^[^:<]+:\s*<br>/, '')
        .replaceAll('&nbsp;', '')
        .replaceAll('<br>', ' ')
        .trim();
}

/**
 * Labels and values of the planet's data; missing ones are left out.
 */
export function planetFacts({ diameter, mass, orbitalPeriod, temperature, axialTilt, resources }: BodyInfo) {
    const facts: [string, string | undefined][] = [
        ['Diameter', diameter],
        ['Mass', mass],
        ['Orbital period', orbitalPeriod],
        ['Temperature', temperature],
        ['Axial tilt', axialTilt],
        ['Resources', resources],
    ];
    return facts.filter(([, value]) => value).map(([label, value]) => [label, plain(value!)]);
}
