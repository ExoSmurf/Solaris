/** Ships, satellites, their stations and the drone of the city. Each one is made of boxes and has its own name. */
export const spacecraftModel = '/models/spacecraft.gltf';

export type StationName = 'wheel' | 'hauler' | 'wings' | 'mothership' | 'observatory';

export type SurveyStyle = 'crumble' | 'fog' | 'drift' | 'raise' | 'far';

export interface SurveyConfig {
    /** What the unexplored places look like; each style is described in `scene/world/survey.ts`. */
    style: SurveyStyle;
    /** Distances and the width of the beam are counted in radii of the planet. */
    satellites: { count: number; near: number; far: number; reach: number; station: StationName };
    /** For about how many seconds a mapped place stays mapped. */
    memory: number;
    title: string;
    note: string;
    invite: string;
    /** Colors of the unfinished map in the panel. */
    colors: [string, string, string, string];
}

/** Planets without renders. Satellites map them all the time, and mapped places slowly get lost again. */
export const surveys: Record<string, SurveyConfig> = {
    saturn: {
        style: 'crumble',
        satellites: { count: 4, near: 1.35, far: 1.5, reach: 0.26, station: 'wheel' },
        memory: 13,
        title: 'Scan failed',
        note: 'The surface keeps breaking apart',
        invite: 'The surface will not hold still. Got an idea for it?',
        colors: ['#8d8069', '#6e6450', '#a99c84', '#574f40'],
    },
    mirethul: {
        style: 'fog',
        satellites: { count: 6, near: 2.3, far: 2.8, reach: 0.32, station: 'hauler' },
        memory: 14,
        title: 'Lost in the fog',
        note: 'Satellites are looking for the ground',
        invite: 'Nobody has seen the surface yet. Got an idea for it?',
        colors: ['#4c5a3c', '#66713f', '#3a4636', '#7a6a45'],
    },
    aerolith: {
        style: 'drift',
        satellites: { count: 5, near: 1.4, far: 1.65, reach: 0.2, station: 'wings' },
        memory: 16,
        title: 'Never the same twice',
        note: 'Its islands drift apart and come back',
        invite: 'This world has not decided what it wants to be. You can.',
        colors: ['#aebccd', '#74829a', '#6fb8ff', '#5e6b80'],
    },
    skarnis: {
        style: 'raise',
        satellites: { count: 3, near: 1.75, far: 1.9, reach: 0.36, station: 'mothership' },
        memory: 20,
        title: 'Block by block',
        note: 'Mountains rise where satellites look',
        invite: 'Still being built. Want yours next?',
        colors: ['#8b8a90', '#2d2f4c', '#bcbbc2', '#7a8cff'],
    },
    neptune: {
        style: 'far',
        satellites: { count: 7, near: 1.35, far: 1.75, reach: 0.17, station: 'observatory' },
        memory: 6,
        title: 'Still a long way off',
        note: 'Satellites are mapping it now',
        invite: 'The farthest world on the map. Details arrive slowly.',
        colors: ['#cfe7f3', '#1557b0', '#e6f4fb', '#6fa9cd'],
    },
};
