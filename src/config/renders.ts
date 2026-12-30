interface RenderPlace {
    /** Width of the image divided by its height. */
    ratio: number;
    /** Place on the planet in degrees: latitude -90 (south) to 90 (north), longitude -180 to 180. */
    lat: number;
    lon: number;
    /** What the image shows, for search engines and people who cannot see it. */
    description: string;
}

/** Shape, place on the planet and description of every render, by its name from config/info.ts. */
export const renderPlaces: Record<string, RenderPlace> = {
    'salt-flat-canyon-ridge': { ratio: 1.777, lat: 20, lon: -30, description: 'Long ridge of brown layered rock on a cracked salt flat' },
    'salt-flat-buttes': { ratio: 1.777, lat: -10, lon: 40, description: 'Curved canyon walls and small buttes on a cracked salt flat' },
    'mesa-island': { ratio: 2.400, lat: 35, lon: 110, description: 'Island of orange mesa with layered cliffs, seen from above' },
    'mesa-cliffs-grove': { ratio: 1.777, lat: 5, lon: -110, description: 'Grove of green trees below striped mesa cliffs' },
    'mesa-lakeshore-baobabs': { ratio: 1.777, lat: -30, lon: 175, description: 'Striped mesa hills with thick-trunked trees by the water' },
    'crystal-world-glass-block': { ratio: 1.263, lat: 51, lon: 130, description: 'Block of glass with a glowing crystal landscape inside' },
    'forest-coast-inlets': { ratio: 1.780, lat: 29, lon: -66, description: 'Dense forest on a coast with narrow inlets' },
    'forest-cliffs-fallen-trunks': { ratio: 1.777, lat: 47, lon: 70, description: 'Forest on grey cliffs with giant fallen trunks' },
    'mountain-river-valley': { ratio: 2.183, lat: 41, lon: 105, description: 'River between grey mountains and dark green forest' },
    'river-cliffs-sandbanks': { ratio: 1.777, lat: 19, lon: -107, description: 'Winding river with sandbanks between green cliffs' },
    'mountain-range-beach': { ratio: 1.777, lat: -6, lon: -147, description: 'Grey mountain range above a sandy beach with palms' },
    'tropical-archipelago': { ratio: 1.777, lat: 7, lon: 77, description: 'Tropical islands with villages, seen through the clouds' },
    'mountain-island-blue-grove': { ratio: 1.777, lat: -27, lon: -52, description: 'Mountain island with a small grove of blue trees beside it' },
    'snowy-canyon': { ratio: 2.728, lat: 12, lon: 25, description: 'Snowy canyon with grey rock and blue ice, seen from above' },
    'volcanic-island': { ratio: 2.400, lat: -15, lon: -40, description: 'Dark volcanic island with lava flowing from the crater' },
    'lava-lake-crater': { ratio: 1.777, lat: 38, lon: 70, description: 'Crater with a lava lake around a black rock island' },
};
