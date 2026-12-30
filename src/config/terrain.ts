export type Color = [red: number, green: number, blue: number];
export type Surface = 'ground' | 'lava' | 'water';

interface TerrainConfig {
    /** Height of a block for a color of the texture, as a part of the gap between the two layers of the model. */
    height: (color: Color) => number;
    surface?: (color: Color) => Surface;
    clouds?: boolean;
    /** Blocks are missing at the corners and edges, and lava shows from under them. */
    isChipped?: boolean;
}

const lightness = ([red, green, blue]: Color) => (0.3 * red + 0.59 * green + 0.11 * blue) / 255;
const isWater = (color: Color) => color[2] > color[1] + 10 && lightness(color) < 0.5;
/**
 * Whether a color of a texture is lava, which glows and moves.
 */
export const isLava = ([red, , blue]: Color) => red > 190 && blue < 90;

/** Explored planets made of blocks: every texel of the texture becomes a block of its own height. */
export const terrains: Record<string, TerrainConfig> = {
    earth: {
        height: (color) => {
            if (isWater(color)) return 0.12;
            return lightness(color) > 0.75 ? 1.9 : 1.1;
        },
        surface: (color) => (isWater(color) ? 'water' : 'ground'),
        clouds: true,
    },
    venus: { height: (color) => (color[1] > color[0] ? 0.35 : 0.8 + lightness(color)) },
    moon: { height: (color) => 0.4 + lightness(color) * 1.1 },
    pluto: { height: (color) => 0.4 + lightness(color) * 1.2 },
    mirethul: { height: (color) => 0.4 + lightness(color) * 1.6 },
    pyrox: { height: (color) => 0.6 + lightness(color) * 5, surface: (color) => (isLava(color) ? 'lava' : 'ground'), isChipped: true },
};
