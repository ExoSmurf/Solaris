/**
 * The courier: a small ship carries a liked render to the Commission button, and Exo hides it behind the button.
 * Places are in units of the design, counted from the middle of the bottom edge of the button, with y going up.
 */
export const courier = {
    /** Speed of the whole animation: 1 is the one in which the acts were set. */
    speed: 0.75,
    /** The simulation moves in steps not longer than this, in seconds, so the springs behave the same at every frame rate. */
    longestStep: 1 / 240,
    /** After a break longer than this the animation does not try to catch up. */
    longestFrame: 0.1,
    /** Largest picture drawn in one frame, in pixels of the screen. A bigger one is drawn smaller and stretched. */
    buffer: { width: 1280, height: 800 },
    /** A small picture is drawn this many times bigger and then made smaller, so the renders on the cards are not blurred. */
    sharpness: 2,
    /** Names of the models from the file with spacecraft. */
    ships: ['ship1', 'ship2', 'ship3', 'hauler', 'wings', 'mothership', 'iss', 'satellite1', 'satellite4', 'satellite7'],
    ship: {
        radius: 54,
        /** Distance from the ship to the card that hangs under it. */
        tether: 76,
        /** Distance between the ships that wait for their turn. */
        queue: 112,
    },
    card: {
        width: 63,
        height: 42,
        border: 2,
        /** Distance between the cards under the button, and how low their middles hang. */
        gap: 52,
        peek: 7,
    },
    /** Where the ship stops with the card, so that Exo can reach it. */
    meeting: { x: -130, y: -62 },
    /** Seconds of the flight to the render, and of the time in which the render becomes a card. */
    flight: { come: 0.4, peel: 0.48, longestWait: 1.5 },
    exo: {
        /** Size of one pixel of the skin. */
        pixel: 7.3,
        /** Height of the body at which nothing sticks out from behind the button. */
        hidden: 168,
        /** Where the other hand holds on to the button, behind it. */
        holdingPlace: { x: 78, y: 12 },
        /** Light around the character, which keeps it visible on a dark and on a bright render. */
        rim: '#e6dcff',
    },
    /** Time in which Exo greets the visitor when the last card is in place. */
    wave: 1.3,
};
