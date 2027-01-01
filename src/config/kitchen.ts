type Place = [number, number, number];

/** The round plate on which the client cooks a world. One unit is one block. */
export const plate = {
    /** Side of the square grid. It has to be a multiple of `chunk`. */
    size: 432,
    radius: 207,
    /** The ground is drawn in square tiles of this side, and only the changed ones again. */
    chunk: 24,
    highest: 250,
    /** Water at the edge of the plate cannot stand higher than this. */
    seaLimit: 15,
    /** The recipes are written for a plate that was this many times smaller. */
    detail: 2.25,
};

export const kitchenFiles = {
    shapes: '/kitchen/shapes.dat',
    props: '/kitchen/props.json',
    guide: '/kitchen/guide.glb',
};

/** Shapes to start from, in the order in which `shapes.dat` keeps them. `sea` is the water that the shape always has. */
export const shapes: { name: string; top: number; sea?: number }[] = [
    { name: 'Volcano', top: 138 },
    { name: 'Alps', top: 134 },
    { name: 'Canyon', top: 90 },
    { name: 'Atoll', top: 76 },
    { name: 'Islands', top: 76 },
    { name: 'Mesa', top: 104 },
    { name: 'Highlands', top: 121 },
    { name: 'River bend', top: 71, sea: 6.2 },
    { name: 'Lake cliff', top: 213, sea: 6.2 },
    { name: 'Long ridge', top: 226 },
    { name: 'West wall', top: 161 },
    { name: 'Crescent', top: 103 },
];

export type ShapingTool = 'raise' | 'dig' | 'smooth';
export type JarName = 'grass' | 'sand' | 'snow' | 'rock' | 'water' | 'lava' | 'trees';
export type Tool = ShapingTool | 'clear' | JarName;

export interface Ingredient {
    name: string;
    top: string;
    side: string;
    /** Colors of the layers, from the bottom to the top. */
    bands?: string[];
    /** Color of deep water. */
    deep?: string;
}

/** Tools without a jar. */
export const handTools: { tool: ShapingTool | 'clear'; label: string }[] = [
    { tool: 'raise', label: 'Raise' },
    { tool: 'dig', label: 'Dig' },
    { tool: 'smooth', label: 'Smooth' },
    { tool: 'clear', label: 'Clear trees' },
];

/** Every jar is a family of blocks. The first kind is the one chosen at the start. */
export const jars: Record<JarName, { label: string; kinds: Ingredient[] }> = {
    grass: {
        label: 'Grass',
        kinds: [
            { name: 'Meadow', top: '#6cab3e', side: '#6f5236' },
            { name: 'Jungle', top: '#3f9a2c', side: '#5d452d' },
            { name: 'Savanna', top: '#b3a848', side: '#7d5e3a' },
            { name: 'Moss', top: '#5f7f33', side: '#55603a' },
            { name: 'Forest floor', top: '#7a5a34', side: '#5f4429' },
            { name: 'Mycelium', top: '#8d7b91', side: '#6f5236' },
        ],
    },
    sand: {
        label: 'Sand',
        kinds: [
            { name: 'Sand', top: '#ead8a0', side: '#d0b173' },
            { name: 'Red sand', top: '#cf7a38', side: '#b3622a' },
            { name: 'White sand', top: '#f1ece0', side: '#d8d0bf' },
            { name: 'Gravel', top: '#8f8a87', side: '#77726f' },
            { name: 'Clay', top: '#a3abbb', side: '#8b93a5' },
            { name: 'Soul sand', top: '#5b4638', side: '#48372c' },
        ],
    },
    snow: {
        label: 'Snow',
        kinds: [
            { name: 'Snow', top: '#f6faff', side: '#c3cfde' },
            { name: 'Ice', top: '#a9cdfa', side: '#7fb0ee' },
            { name: 'Blue ice', top: '#6ea6f5', side: '#4f86e0' },
            { name: 'Frosted grass', top: '#c9dccb', side: '#6f5236' },
        ],
    },
    rock: {
        label: 'Rock',
        kinds: [
            { name: 'Stone', top: '#85858b', side: '#6b6a70' },
            { name: 'Deepslate', top: '#55555d', side: '#44444c' },
            { name: 'Granite', top: '#a3705c', side: '#8c5d4b' },
            { name: 'Sandstone', top: '#dcc88f', side: '#c9b179' },
            { name: 'Terracotta', top: '#b9653a', side: '#a85a35', bands: ['#a85a35', '#a85a35', '#c9824a', '#e0c2a0', '#8a4630', '#a85a35', '#d9a05a', '#74412f'] },
            { name: 'Basalt', top: '#4c4a50', side: '#3a383e', bands: ['#3a383e', '#46444b', '#3a383e', '#56535b'] },
            { name: 'Calcite', top: '#e9e6e0', side: '#d5d1c9' },
            { name: 'Amethyst', top: '#a884e0', side: '#7f5cc0' },
        ],
    },
    water: {
        label: 'Water',
        kinds: [
            { name: 'Sea', top: '#3f8fe0', side: '#5fd0d8', deep: '#1c4fa8' },
            { name: 'Swamp', top: '#5d7a42', side: '#8aa35a', deep: '#36502c' },
            { name: 'Acid', top: '#8fe03a', side: '#c8f56a', deep: '#4fa01c' },
            { name: 'Pink lake', top: '#e58ac0', side: '#f7c0dc', deep: '#b85a98' },
            { name: 'Ink', top: '#2a2f55', side: '#4a5290', deep: '#12142c' },
        ],
    },
    lava: {
        label: 'Lava',
        kinds: [
            { name: 'Lava', top: '#ff8a1f', side: '#ff4a08' },
            { name: 'Blue fire', top: '#3fd8ff', side: '#1f8cff' },
            { name: 'Purple fire', top: '#d47aff', side: '#9a3cff' },
        ],
    },
    trees: {
        label: 'Trees',
        kinds: [
            { name: 'What fits', top: '#79b03a', side: '#6b4a2c' },
            { name: 'Oak', top: '#5c8f2e', side: '#6b4a2c' },
            { name: 'Autumn', top: '#d9772b', side: '#5e4028' },
            { name: 'Cherry', top: '#f3a9c8', side: '#5b3b36' },
            { name: 'Snowy tree', top: '#eff5fb', side: '#4a3423' },
            { name: 'Palm', top: '#4f9a3a', side: '#9a7748' },
            { name: 'Swamp tree', top: '#4c5f2a', side: '#33261c' },
            { name: 'Strange tree', top: '#b56cf0', side: '#75648e' },
            { name: 'Boulder', top: '#8a8a8f', side: '#6f6f75' },
            { name: 'Desert boulder', top: '#d9772b', side: '#77777d' },
            { name: 'Birch', top: '#83bb48', side: '#e4e2da' },
            { name: 'Spruce', top: '#2f5c3c', side: '#4a3423' },
            { name: 'Acacia', top: '#8fa338', side: '#7b6a5a' },
            { name: 'Jungle giant', top: '#3c8f2e', side: '#6a5236' },
            { name: 'Cactus', top: '#4f8a3c', side: '#457a35' },
            { name: 'Dead tree', top: '#6a5442', side: '#4a392c' },
            { name: 'Fallen log', top: '#6a9a3d', side: '#5f4a33' },
            { name: 'Bush', top: '#549a37', side: '#3f8a2c' },
            { name: 'Giant mushroom', top: '#c4402f', side: '#d9cfc0' },
            { name: 'Crystal', top: '#cdb4ff', side: '#7f5cc0' },
            { name: 'Ice spike', top: '#c4deff', side: '#5b93e8' },
        ],
    },
};

/** Blocks that nobody pours: the raw ground, and what lava leaves behind. */
export const otherBlocks = {
    raw: { name: 'raw', top: '#9a938d', side: '#7d7975' },
    obsidian: { name: 'obsidian', top: '#2f2145', side: '#1d142c' },
    ash: { name: 'ash', top: '#454040', side: '#2c2a2a' },
};

export const brushes = {
    sizes: ['Small', 'Medium', 'Large'],
    radius: [9, 24, 48],
    /** Blocks of height per second in the middle of the brush. */
    shapingSpeed: [16, 26, 40],
    /** Drops per frame of 60 FPS. */
    pour: { water: [0.5, 1.6, 4], lava: [0.15, 0.4, 0.8] } as Partial<Record<Tool, number[]>>,
    /** Seconds between two trees. */
    plantEvery: [0.28, 0.12, 0.05],
};

export const cooking = {
    maxProps: 420,
    /** Most copies of one model. */
    maxCopies: 300,
    maxUndo: 15,
    /** How often a plain recipe comes up. The good ones share the rest. */
    rareShare: 0.1,
    /** Most milliseconds of a frame that drawing the changed ground may take. */
    drawBudget: 7,
    /** Milliseconds between two updates of the shadows. */
    shadowEvery: 70,
    /** Milliseconds between two updates of the ticket. */
    ticketEvery: 600,
};

/** Camera at the plate, counted in blocks. It is one for all shapes, far enough for the tallest one. */
export const kitchenView = {
    target: [0, 61, 0] as Place,
    direction: [95, 193, 345] as Place,
    distance: 990,
    minDistance: 202,
    maxDistance: 1057,
    maxPolarAngle: 1.3,
    fov: 30,
    /** The plate stands a bit above the middle of the screen, over the counter. */
    shiftY: -0.05,
    near: 0.2,
};

/** The way of the hologram between the harbor and the pad. Times are in seconds. */
export const journey = {
    fly: 1.7,
    /** How softly the flight starts, stops and turns back in the middle. */
    turnBack: { pull: 12, response: 10, snap: 0.01 },
    /** How long the hologram turns into a real world. */
    build: 1.2,
    /** How long a world that was not ordered disappears over the plate, and the flight back after it. */
    fade: 0.45,
    back: 1.2,
    /** How high the camera and the hologram jump on the way, in blocks of the city. */
    cameraJump: 14,
    worldJump: 3,
    /** Size of an ordered world in the harbor, and how much higher than the sketch it stands, in blocks of the city. */
    dockedSize: 0.56,
    dockedLift: 7,
    /** Light away from the plate, where the glow of the city would make snow shine like a lamp. */
    dockedLight: 0.6,
    /** Width of one block of the world in the harbor, in blocks of the plate. From there the real blocks are smaller than a pixel. */
    dockedBlock: 12,
    glow: '#8a4dff',
    edge: '#d9bcff',
};

/** Links to worlds. */
export const link = {
    /** Most letters in a code. A message on Discord has room for 2000, and the colored brief with three references has to fit in it too. */
    longest: 1050,
    /** Most letters in a code that still opens. Older links are longer. */
    longestOpened: 1500,
};

/** The picture of the world for the client. */
export const picture = {
    width: 900,
    footer: 96,
    padding: 0.05,
    background: '#0b0b10',
};
