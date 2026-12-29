interface RenderPlace {
    /** Width of the image divided by its height. */
    ratio: number;
    /** Place on the planet in degrees: latitude -90 (south) to 90 (north), longitude -180 to 180. */
    lat: number;
    lon: number;
}

/** Shape and place on the planet of every render, by its name from config/info.ts. */
export const renderPlaces: Record<string, RenderPlace> = {
    cares: { ratio: 1.777, lat: 20, lon: -30 },
    caresOther: { ratio: 1.777, lat: -10, lon: 40 },
    mesa: { ratio: 2.400, lat: 35, lon: 110 },
    mesas: { ratio: 1.777, lat: 5, lon: -110 },
    mesass: { ratio: 1.777, lat: -30, lon: 175 },
    preview: { ratio: 1.263, lat: 18, lon: -60 },
    '1kx1khonor2': { ratio: 1.780, lat: 42, lon: 75 },
    '323': { ratio: 1.777, lat: -22, lon: 60 },
    Tython: { ratio: 2.183, lat: 30, lon: 130 },
    def: { ratio: 1.777, lat: -5, lon: 165 },
    orax: { ratio: 1.777, lat: 8, lon: 20 },
    explo: { ratio: 1.777, lat: -35, lon: -25 },
    key: { ratio: 1.777, lat: 55, lon: -120 },
    cany: { ratio: 2.728, lat: 12, lon: 25 },
    Nether: { ratio: 2.400, lat: -15, lon: -40 },
    volcano: { ratio: 1.777, lat: 38, lon: 70 },
};
