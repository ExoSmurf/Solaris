import { courier } from '../../config/courier.ts';
import type { Card } from './card.ts';
import type { ShipPlan } from './ship.ts';

export const actNames = ['catch', 'cautious', 'gimme', 'dive', 'tug'] as const;
export type ActName = (typeof actNames)[number];

interface Point {
    x: number;
    y: number;
}

/** What the body of Exo should do now. The springs in `exo.ts` chase it. */
export interface Pose {
    x: number;
    y: number;
    lean: number;
    twist: number;
    tilt: number;
    nod: number;
    /** A place that the eyes follow, or the visitor. */
    look: Point | 'visitor';
    /** Goal of the reaching hand. */
    hand: Point;
    /** Direction in which the elbow goes out: 1 is down, -1 is up. */
    elbow: number;
    bodySpeed: number;
    handSpeed: number;
    isArmOnly: boolean;
}

/** What an act knows: seconds from the start of the peeling, seconds from the arrival of the ship, the card and the shoulder. */
export interface Moment {
    early: number;
    time: number;
    card: Card;
    shoulder: Point;
    isDropped: boolean;
}

interface Act {
    /** Place of the ship, `time` seconds after it came. */
    ship: (time: number) => ShipPlan;
    /** Poses before the card is in the hand. Returns true when the hand may take the card. */
    wait: (pose: Pose, moment: Moment) => boolean;
    /** Seconds after which the card goes to the hand also from a distance. */
    patience: number;
    /** Seconds for which Exo shows the card before hiding it. */
    show: number;
    /** Height of the body and place of the hand, counted from the shoulder, while the card is shown. */
    shown: { y: number; hand: Point; nod?: number };
    /** Seconds of the fight for the card. */
    fight?: number;
    /** Exo hides at once, without raising the card. */
    isHurried?: boolean;
}

const { meeting, ship: { tether }, card: { width } } = courier;
const atMeeting = (x = 0, y = 0): ShipPlan => ({ x: meeting.x + x, y: meeting.y + tether + y });

/** Right edge of the card, where the hand takes it. */
const edgeOf = ({ x, y }: Card): Point => ({ x: x.value + width / 2 + 1, y: y.value - 1 });

/** Head out to the eyes, looking at the card that comes. */
function peek(pose: Pose, card: Card) {
    pose.y = 74;
    pose.x = 4;
    pose.look = { x: card.x.value, y: card.y.value };
}

/** Body far out from behind the button, and the hand on the card. */
function reach(pose: Pose, card: Card) {
    pose.y = 32;
    pose.x = 8;
    pose.lean = -0.27;
    pose.twist = 0.12;
    pose.bodySpeed = 190;
    pose.handSpeed = 330;
    pose.hand = edgeOf(card);
}

const grabIt: Act['wait'] = (pose, { early, time, card, shoulder }) => {
    if (early < 0.12) return false;
    peek(pose, card);
    if (time < 0.1) return false;
    if (time < 0.27) {
        pose.y = 60;
        pose.lean = 0.1;
        pose.hand = { x: shoulder.x - 26, y: shoulder.y - 20 };
        return false;
    }
    reach(pose, card);
    return true;
};

/** What Exo does to get the card, and how the ship behaves. */
export const acts: Record<ActName, Act> = {
    /** Leans out, swings the arm and catches. */
    catch: { ship: () => atMeeting(), wait: grabIt, patience: 0.85, show: 0.5, shown: { y: 40, hand: { x: -52, y: -28 }, nod: 0.18 } },

    /** Only the head comes out. It holds the edge, looks left and right, snatches the card and hides. */
    cautious: {
        ship: () => atMeeting(),
        wait(pose, { early, card }) {
            pose.hand = { x: -45, y: 40 };
            if (early < 0.26) return false;
            pose.y = 56;
            pose.bodySpeed = 150;
            if (early < 0.68) {
                pose.look = { x: -400, y: -40 };
                pose.x = -5;
                pose.tilt = -0.08;
            } else if (early < 1.1) {
                pose.look = { x: 400, y: -40 };
                pose.x = 7;
                pose.tilt = 0.08;
            } else {
                pose.look = { x: card.x.value, y: card.y.value };
                pose.y = 62;
            }
            if (early < 1.26) return false;
            reach(pose, card);
            pose.bodySpeed = 420;
            pose.handSpeed = 900;
            return true;
        },
        patience: 1,
        show: 0.05,
        shown: { y: 50, hand: { x: -40, y: -34 } },
        isHurried: true,
    },

    /** Only an arm comes out. The ship teases it, the hand beckons, and after the second gesture it gets the card. */
    gimme: {
        ship(time) {
            if (time < 0.34) return atMeeting(-6, 0);
            if (time < 1.52) return { ...atMeeting(-74, 12 + Math.sin(time * 9) * 4), stiffness: 170, shake: time > 0.72 && time < 1.15 ? 0.5 : 0 };
            return { ...atMeeting(-4, 0), stiffness: 90 };
        },
        wait(pose, { early, time, card, shoulder }) {
            pose.isArmOnly = true;
            pose.elbow = 1;
            pose.twist = 0;
            pose.x = 8;
            if (early < 0.1) return false;
            pose.y = 58;
            pose.hand = early < 0.3 ? { x: shoulder.x - 8, y: shoulder.y - 90 } : { x: shoulder.x - 66, y: shoulder.y - 52 };
            if (time < 0.2) return false;
            if (time < 0.52) {
                pose.hand = { x: meeting.x + 20, y: meeting.y + 2 };
                pose.y = 46;
                pose.handSpeed = 520;
                return false;
            }
            if (time < 0.68) return false;
            pose.y = 40;
            if (time < 1.22) {
                const pull = 0.5 - Math.cos((time - 0.68) * 23.3) * 0.5;
                pose.hand = { x: shoulder.x - 78 + pull * 34, y: shoulder.y - 46 + pull * 36 };
                pose.handSpeed = 620;
                return false;
            }
            if (time < 1.6) {
                const tap = Math.abs(Math.sin((time - 1.22) * 16.5));
                pose.hand = { x: shoulder.x - 82, y: shoulder.y - 62 + tap * 30 };
                pose.handSpeed = 900;
                return false;
            }
            pose.hand = edgeOf(card);
            pose.handSpeed = 420;
            return true;
        },
        patience: 2.05,
        show: 0.2,
        shown: { y: 56, hand: { x: -58, y: -44 } },
    },

    /** The ship lets go too early, and Exo dives after the card. */
    dive: {
        ship: () => atMeeting(6, 14),
        wait(pose, { early, time, card, shoulder, isDropped }) {
            if (early < 0.12) return false;
            peek(pose, card);
            if (!isDropped) {
                if (time > 0.05) pose.hand = { x: shoulder.x - 50, y: shoulder.y - 40 };
                return false;
            }
            if (time < 0.07) {
                pose.nod = 0.35;
                pose.y = 88;
                return false;
            }
            const canCatch = time > 0.32;
            pose.y = -52;
            pose.x = 14;
            pose.lean = -0.12;
            pose.bodySpeed = 230;
            pose.handSpeed = 420;
            pose.hand = canCatch ? edgeOf(card) : { x: shoulder.x - 22, y: shoulder.y - 62 };
            return canCatch;
        },
        patience: 0.6,
        show: 0.5,
        shown: { y: -34, hand: { x: -50, y: -44 }, nod: 0.2 },
    },

    /** Exo catches the card, but the ship does not want to give it. */
    tug: { ship: () => atMeeting(-4, 4), wait: grabIt, patience: 0.85, show: 0.3, shown: { y: 44, hand: { x: -50, y: -24 }, nod: 0.2 }, fight: 0.7 },
};

/**
 * Draws the next act, never the same one twice in a row.
 * @param random - source of numbers from 0 to 1
 */
export function drawAct(last: ActName | null, random: () => number): ActName {
    const others = actNames.filter((name) => name !== last);
    return others[Math.floor(random() * others.length)];
}
