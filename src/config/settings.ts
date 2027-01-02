export const camera = {
    clip: {
        near: 1,
        far: 10000,
    },
    fov: {
        default: 45,
        lock: 20,
        min: 10,
        max: 40,
    },
    position: {
        start: { x: 20, y: 20, z: 20 },
    },
    orbit: {
        dampingFactor: 1,
        minDistance: 5,
        maxDistance: 40,
        rotateSpeed: 0.1,
        autoRotateSpeed: 0.5,
    },
    intro: {
        start: { x: -14, y: 40, z: 34 },
        duration: 2.6,
    },
    fly: {
        duration: 1.4,
        barDuration: 1,
    },
    /** Above the system, turned to the open sky where the reviews are. */
    stars: {
        position: { x: 26, y: 32, z: 26 },
        look: { x: -20, y: 92, z: -20 },
        duration: 1.8,
        /** From one constellation to another. */
        panDuration: 1.5,
    },
    focus: {
        /** Radius of the planet on the screen, as a part of the screen height and width. */
        fill: { height: 0.33, width: 0.17 },
        /** Where the planet moves from the middle, as a part of the screen, to make room for the panel. */
        shift: { x: -0.21, y: -0.06 },
        lockDuration: 0.55,
        holdDuration: 0.2,
        zoomDuration: 1.1,
        outDuration: 0.7,
        wobble: {
            amplitude: 0.04,
            frequency: 14,
        },
    },
};

export const light = {
    color: 0xfffed1,
    intensity: 34,
    /** Real light gets weaker with the square of the distance (2). Here far planets have to stay visible. */
    decay: 1,
    sky: { above: 0xd4d8ea, below: 0x77707f, intensity: 0.9 },
};

export const render = {
    exposure: 1,
    /** Very dense screens are drawn a bit less sharp, because every pixel costs time on the GPU. */
    maxPixelRatio: 1.5,
    /** Share of the full pixel ratio in the low quality mode: a little lower on a graphics card, much lower on the processor. */
    lowQuality: {
        hardware: 0.85,
        software: 0.4,
    },
    bloom: {
        strength: 0.55,
        radius: 0.6,
        threshold: 0.85,
    },
};

export const motion = {
    fps: 60,
    maxFrames: 6,
};

export const hud = {
    brackets: {
        padding: 1.15,
        minSize: 28,
        startScale: 1,
        searchClosing: 0.35,
        searchJitterRate: 6,
    },
    hover: {
        padding: 1.15,
        minSize: 28,
        startScale: 1,
        clickTolerance: 6,
        /** A finger moves more than a mouse during a tap. */
        tapTolerance: 16,
        minHitRadius: 28,
        hitScale: 1.6,
        hintOffset: 18,
        scrambleDuration: 0.35,
        scrambleDelay: 0.25,
    },
    delta: {
        smoothing: 0.85,
    },
    orbitTrail: {
        segments: 160,
        color: 0xa259ff,
        opacity: 0.45,
    },
};

export const stars = {
    count: 3000,
    /** Far enough to have stars on every side also from above the system. */
    minRadius: 90,
    depth: 65,
    size: 0.5,
    /** Zooming in closer than this does not zoom the stars, so there are always some behind the planet. */
    minFov: 30,
    /** Most stars are faint, only a few are bright: the higher the power, the fewer bright ones. */
    brightness: { min: 0.12, power: 2.5 },
    /** The brightest stars are this many times bigger than the faint ones. */
    brightSize: 2.4,
    /** How much of its light a star loses while it twinkles, and how fast (radians per second). */
    twinkle: { depth: 0.45, minSpeed: 0.6, maxSpeed: 2.4 },
    /** From time to time a star flares up to `growth` times its size and brightness. Times are in seconds. */
    flare: { share: 0.25, growth: 2, duration: 1.8, minPause: 60, maxPause: 180 },
    /**
     * The black hole bends the light of the stars behind it. `size`: the bent ring in radii of the hole with its disk,
     * `stretch`: how long the arcs get, `extra`: faint stars all over the sky that are seen only in the bent light.
     */
    lens: { size: 0.72, stretch: 14, extra: 14000 },
    hue: 0.6,
    saturation: 0.2,
    texture: '/sprites/star.webp',
};

/** How the constellations of reviews look; their shapes are in `config/constellations.ts`. Sizes are in world units, `distance` is counted from the camera at the stars. */
export const constellation = {
    distance: 100,
    radius: 23,
    offset: { x: -19, y: 1 },
    /** Narrower screens get a smaller block, like the rest of the interface. */
    fullAspect: 16 / 9,
    /** Its stars come from the starfield: size and lightness compared with the others. */
    starSize: 3,
    starLight: 0.85,
    /** Lines. `gap` is the free space between a line and its star. */
    edgeWidth: 0.09,
    litEdgeWidth: 0.24,
    gap: 1.5,
    /** Drawing the lines, in seconds. It starts at this part of the flight and goes back faster. */
    drawFrom: 0.8,
    drawDelay: 0.13,
    drawDuration: 0.45,
    eraseSpeed: 4,
    glowSpeed: 7,
    colors: { edge: 0x6a48a8, litEdge: 0xe2ceff },
};

/** The planet at the renders level: it turns to the chosen render and gets its own light. */
export const surface = {
    turnDuration: 0.95,
    turnSpeed: 6,
    facing: { x: 0.28, z: 1 },
    light: 1.9,
};

export const viewer = {
    maxZoom: 4,
    wheelStep: 1.15,
    buttonStep: 1.4,
    clickStep: 2,
    minSwipe: 50,
};

export const easterEggs = {
    plutoDwell: 5,
    toastDuration: 2.6,
    starFlashScale: 2.2,
    starFlashDuration: 1.2,
};

export const warp = {
    distance: 60,
    accelerateDuration: 1.5,
    decelerateDuration: 1.5,
    minCruiseDuration: 0.6,
    stars: {
        count: 500,
        nearDepth: 6,
        farDepth: 70,
        screenMargin: 1.2,
        streakDuration: 0.05,
        hue: stars.hue,
        saturation: stars.saturation,
    },
};

/**
 * Paths from the root of the site, because pages have addresses like `/earth`.
 * The high resolution version of a render has `-hd` added to its name (`name-hd.webp`).
 */
export const paths = {
    renders: '/renders/',
    planets: '/planets/',
};
