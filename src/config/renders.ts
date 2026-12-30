interface RenderPlace {
    /** Width of the image divided by its height. */
    ratio: number;
    /** Place on the planet in degrees: latitude -90 (south) to 90 (north), longitude -180 to 180. */
    lat: number;
    lon: number;
}

/** Shape and place on the planet of every render, by its name from config/info.ts. */
export const renderPlaces: Record<string, RenderPlace> = {
    'salt-flat-canyon-ridge': { ratio: 1.777, lat: 20, lon: -30 },
    'salt-flat-buttes': { ratio: 1.777, lat: -10, lon: 40 },
    'mesa-island': { ratio: 2.400, lat: 35, lon: 110 },
    'mesa-cliffs-grove': { ratio: 1.777, lat: 5, lon: -110 },
    'mesa-lakeshore-baobabs': { ratio: 1.777, lat: -30, lon: 175 },
    'crystal-world-glass-block': { ratio: 1.263, lat: 18, lon: -60 },
    'forest-coast-inlets': { ratio: 1.780, lat: 42, lon: 75 },
    'forest-cliffs-fallen-trunks': { ratio: 1.777, lat: -22, lon: 60 },
    'mountain-river-valley': { ratio: 2.183, lat: 30, lon: 130 },
    'river-cliffs-sandbanks': { ratio: 1.777, lat: -5, lon: 165 },
    'mountain-range-beach': { ratio: 1.777, lat: 8, lon: 20 },
    'tropical-archipelago': { ratio: 1.777, lat: -35, lon: -25 },
    'mountain-island-blue-grove': { ratio: 1.777, lat: 55, lon: -120 },
    'snowy-canyon': { ratio: 2.728, lat: 12, lon: 25 },
    'volcanic-island': { ratio: 2.400, lat: -15, lon: -40 },
    'lava-lake-crater': { ratio: 1.777, lat: 38, lon: 70 },
};
