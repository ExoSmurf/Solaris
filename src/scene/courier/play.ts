import { mostReferences } from '../../config/commission.ts';
import { courier } from '../../config/courier.ts';
import { acts, drawAct } from './acts.ts';
import type { ActName, Pose } from './acts.ts';
import { createCard, dropCard } from './card.ts';
import type { Box, Card } from './card.ts';
import { createExo, hiddenPose } from './exo.ts';
import { createFlight } from './ship.ts';
import type { Flight } from './ship.ts';
import { clamp, createSpring, mix, smooth } from './springs.ts';

export type Play = ReturnType<typeof createPlay>;

/** Which act and which ship to use, instead of random ones. */
export interface Choice {
    act?: ActName;
    ship?: string;
}

interface Held {
    card: Card;
    act: ActName;
    /** Seconds from the moment when the hand closed, or from the end of the fight. */
    time: number;
    /** The ship that still pulls at the card. */
    rival: Flight | null;
    /** Place of the card, counted from the hand. At first it is where the hand caught it. */
    offset: { x: number; y: number };
    caught: { x: number; y: number };
}

/** A short mark at the place where something was caught or torn off. */
export interface Mark {
    x: number;
    y: number;
    time: number;
}

const MARK_TIME = 0.26;
const RAISE_TIME = 0.16;
/** Where the hand goes behind the button, and how far to the side the card in it may be when it disappears. */
const HIDING_PLACE = -28;
const HIDDEN_SIDE = 62;
const { card: cardSize, exo: body, ship: fleet, meeting } = courier;

/**
 * The whole animation as numbers, without drawing: ships, cards, Exo and the button.
 * @param onStored - called when a card is behind the button
 */
export function createPlay({ random = Math.random, onStored }: { random?: () => number; onStored: (src: string) => void }) {
    const exo = createExo();
    const button = createSpring(0, 420, 0.35);
    let cards: Card[] = [];
    let flights: Flight[] = [];
    let falling: ReturnType<typeof dropCard>[] = [];
    let marks: Mark[] = [];
    let held: Held | null = null;
    let seconds = 0;
    let waving = 0;
    let lastAct: ActName | null = null;
    let lastShip = '';

    const stowed = () => cards.filter(({ isStowed }) => isStowed);

    /** Finds the places of the cards under the button. They share its width evenly. */
    function arrange() {
        const inside = stowed();
        inside.forEach((card, i) => {
            card.x.goal = (i - (inside.length - 1) / 2) * cardSize.gap;
            card.y.goal = cardSize.peek + button.value;
            card.turn.goal = 0;
            card.layer = -80 + i * 4;
        });
    }

    function stow(card: Card) {
        held = null;
        card.isStowed = true;
        card.isVisible = true;
        card.isBehindButton = true;
        card.width = cardSize.width;
        card.height = cardSize.height;
        card.x.stiffness = 170;
        card.y.stiffness = 210;
        card.turn.place(0);
        arrange();
        card.x.place(card.x.goal);
        card.y.speed = 0;
        button.speed += 130;
        if (stowed().length === mostReferences) waving = courier.wave;
        onStored(card.src);
    }

    function grab(flight: Flight) {
        const card = flight.card!;
        const { hand } = exo.arm;
        const caught = { x: card.x.value - hand.x, y: card.y.value - hand.y };
        held = { card, act: flight.act, time: 0, rival: null, offset: { ...caught }, caught };
        flight.card = null;
        if (acts[flight.act].fight) {
            held.rival = flight;
            flight.enter('tug');
        } else {
            flight.leave();
            flight.y.speed += 150;
        }
        card.isBehindButton = true;
        card.turn.speed += 5;
        marks.push({ x: hand.x - 8, y: hand.y, time: 0 });
        exo.kick({ lean: -2.2, y: flight.act === 'dive' ? -260 : -130, pitch: 4, handX: -160 });
        button.speed += 90;
    }

    /** The beam breaks: the ship flies away spinning, and Exo swings back with the card. */
    function win(rival: Flight, { card }: Held) {
        held!.rival = null;
        held!.time = 0;
        rival.leave();
        rival.x.speed = -900;
        rival.y.speed = 330;
        rival.bank.speed = 30;
        marks.push({ x: card.x.value - cardSize.width / 2, y: card.y.value + 12, time: 0 });
        exo.kick({ lean: 6.5, x: 330, y: 200, tilt: 5, pitch: 5 });
        card.turn.speed -= 9;
        button.speed -= 190;
    }

    /** Pose of Exo with the card in the hand: a fight for it, a look at it, and hiding. */
    function hold(pose: Pose, now: Held, dt: number) {
        const { act, card, rival } = now;
        const { show, shown, fight = 0, isHurried = false } = acts[act];
        now.time += dt;
        pose.isArmOnly = act === 'gimme';
        pose.look = { x: card.x.value, y: card.y.value };
        if (rival) {
            const pull = pullAt(now.time, fight);
            pose.x = -12 + pull * 26;
            pose.y = 34 + pull * 8;
            pose.lean = -0.3 + pull * 0.24;
            pose.nod = -pull * 0.25;
            pose.tilt = pull * 0.16;
            pose.bodySpeed = 260;
            pose.handSpeed = 420;
            pose.hand = { x: exo.shoulder.x - 62, y: exo.shoulder.y - 34 - pull * 6 };
            if (now.time > fight) win(rival, now);
            return;
        }
        if (now.time < show) {
            pose.x = 6;
            pose.y = shown.y;
            pose.lean = -0.06;
            pose.hand = { x: exo.shoulder.x + shown.hand.x, y: exo.shoulder.y + shown.hand.y };
            if (now.time > show * 0.55 && shown.nod) {
                pose.nod = shown.nod;
                pose.look = 'visitor';
            }
            pose.handSpeed = 260;
            return;
        }
        pose.x = 24;
        pose.hand = { x: Math.max(HIDING_PLACE, exo.shoulder.x + 2), y: exo.shoulder.y - 70 };
        pose.handSpeed = isHurried ? 900 : 420;
        pose.bodySpeed = isHurried ? 300 : 150;
        pose.y = now.time < show + 0.08 ? shown.y - 14 : body.hidden + 40;
    }

    /** Waves to the visitor when there is no place for more cards. */
    function greet(pose: Pose) {
        const swing = Math.sin(seconds * 15);
        pose.y = 46;
        pose.x = 6;
        pose.hand = { x: exo.shoulder.x - 62 + swing * 8, y: exo.shoulder.y - 30 + swing * 20 };
        pose.tilt = Math.sin(seconds * 7.5) * 0.12;
    }

    function moveExo(dt: number) {
        const pose = hiddenPose();
        const next = flights.find(({ card, stage }) => card && stage !== 'come');
        waving = Math.max(0, waving - dt);
        let canGrab = false;
        pose.hand = { x: exo.shoulder.x - 8, y: exo.shoulder.y - 40 };
        if (held) {
            hold(pose, held, dt);
        } else if (next) {
            const time = next.stage === 'peel' ? -1 : next.time;
            const early = next.stage === 'peel' ? next.time : courier.flight.peel + next.time;
            canGrab = acts[next.act].wait(pose, { early, time, card: next.card!, shoulder: exo.shoulder, isDropped: next.stage === 'drop' });
            waving = 0;
        } else if (waving > 0) {
            greet(pose);
        }
        if (pose.y < body.hidden) pose.y += Math.sin(seconds * 2.4) * 1.5;
        exo.step(pose, dt);
        if (!canGrab || !next?.card) return;
        const { card } = next;
        const { hand } = exo.arm;
        const distance = Math.hypot(card.x.value + cardSize.width / 2 - hand.x, card.y.value - hand.y);
        if (distance < 9 || next.time > acts[next.act].patience) grab(next);
    }

    /** Keeps the card in the hand. It swings a little behind the movement, and it ends under the button. */
    function carryHeld({ card, offset, caught, time, act, rival }: Held, dt: number) {
        const { show } = acts[act];
        const hiding = rival ? 0 : smooth((time - show) / 0.2);
        const settled = smooth(time / RAISE_TIME);
        offset.x = mix(mix(caught.x, -30, rival ? 0 : settled), -14, hiding);
        offset.y = mix(mix(caught.y, -4, rival ? 0 : settled), -14, hiding);
        const before = card.x.value;
        card.width = cardSize.width;
        card.height = cardSize.height;
        card.layer = 200;
        card.x.place(exo.arm.hand.x + offset.x);
        card.y.place(exo.arm.hand.y + offset.y);
        card.turn.goal = rival ? -0.3 + Math.sin(time * 30) * 0.05 : clamp(((card.x.value - before) / dt) * -0.0009, -0.3, 0.3) * (1 - hiding);
        card.turn.step(dt);
        if (!rival && card.y.value > cardSize.height / 2 + 6 && card.x.value > -HIDDEN_SIDE) stow(card);
    }

    /** Place of the ship: in the act, in the fight, or in the queue. */
    function planOf(flight: Flight) {
        if (flight.stage === 'tug' && held) {
            const pull = pullAt(flight.time, acts.tug.fight!);
            return { x: held.card.x.value - 92 - (1 - pull) * 16, y: held.card.y.value + 62 + Math.sin(seconds * 26) * 3, stiffness: 240, shake: 0.18 };
        }
        if (flight.stage === 'leave' || flight.stage === 'drop') return { x: meeting.x - 20, y: meeting.y + fleet.tether + 26 };
        const place = flights.filter(({ card }) => card).indexOf(flight) + (held ? 1 : 0);
        if (place <= 0) return acts[flight.act].ship(flight.stage === 'carry' ? flight.time : 0);
        if (flight.stage === 'carry') flight.time = 0;
        return { x: meeting.x - place * fleet.queue, y: meeting.y + fleet.tether + 6 + Math.sin(seconds * 3 + place) * 4 };
    }

    /** In one act the ship lets go of the card before Exo is ready. */
    function dropEarly(flight: Flight) {
        if (flight.act !== 'dive' || flight.stage !== 'carry' || flight.time < 0.3 || !flight.card) return;
        flight.enter('drop');
        flight.rope = null;
        flight.card.y.speed = 70;
        flight.card.turn.speed = 5;
    }

    function fall(flight: Flight, dt: number) {
        if (flight.stage !== 'drop' || !flight.card) return;
        const { x, y, turn } = flight.card;
        y.speed += (-1900 - y.speed * 2.6) * dt;
        y.value += y.speed * dt;
        x.speed += ((-116 - x.value) * 24 - x.speed * 5) * dt;
        x.value += x.speed * dt;
        turn.value = Math.sin(flight.time * 10) * 0.42;
    }

    function step(dt: number) {
        seconds += dt;
        flights = flights.filter((flight) => flight.step(dt, planOf(flight)));
        for (const flight of flights) {
            dropEarly(flight);
            fall(flight, dt);
        }
        moveExo(dt);
        if (held) carryHeld(held, dt);
        button.step(dt);
        arrange();
        for (const card of stowed()) card.step(dt);
        falling = falling.filter((drop) => drop.step(dt));
        for (const mark of marks) mark.time += dt;
        marks = marks.filter(({ time }) => time < MARK_TIME);
    }

    return {
        exo,
        button,
        get cards() { return [...cards, ...falling.map(({ card }) => card)].filter(({ isVisible }) => isVisible); },
        get flights() { return flights; },
        get marks() { return marks.map(({ x, y, time }) => ({ x, y, part: time / MARK_TIME })); },
        get held() { return held?.card.src ?? null; },

        /** Whether this card is still somewhere: on its way, under the button or falling. */
        has: (card: Card) => cards.includes(card) || falling.some((drop) => drop.card === card),

        /** Whether anything still moves. */
        get isActive() {
            return flights.length > 0 || held !== null || falling.length > 0 || waving > 0 || !exo.isHidden || !button.isStill(0.1)
                || stowed().some(({ x, y }) => !x.isStill(0.2) || !y.isStill(0.2));
        },

        /**
         * Sends a ship for a render.
         * @param from - place of the render, in units of the design
         * @param top - height of the upper edge of the screen
         */
        send({ src, ratio }: { src: string; ratio: number }, from: Box, top: number, choice: Choice = {}) {
            const card = createCard(src, ratio, from);
            const others = courier.ships.filter((name) => name !== lastShip);
            lastAct = choice.act ?? drawAct(lastAct, random);
            lastShip = choice.ship ?? others[Math.floor(random() * others.length)];
            cards.push(card);
            flights.push(createFlight(card, lastAct, lastShip, top));
            return card;
        },

        /** Puts a card under the button at once, without any movement. */
        place({ src, ratio }: { src: string; ratio: number }) {
            const card = createCard(src, ratio, { x: 0, y: 0, ...cardSize });
            cards.push(card);
            stow(card);
            waving = 0;
            button.place(0);
            arrange();
            for (const { x, y } of stowed()) {
                x.place(x.goal);
                y.place(y.goal);
            }
            return card;
        },

        /** Takes a card back, wherever it is now. */
        remove(src: string, isInstant = false) {
            const card = cards.find((one) => one.src === src);
            if (!card) return;
            cards = cards.filter((one) => one !== card);
            waving = 0;
            for (const flight of flights) if (flight.card === card || flight.rope === card) flight.leave();
            if (held?.card === card) held = null;
            if (card.isVisible && !isInstant) falling.push(dropCard(card));
            arrange();
            if (isInstant) for (const { x } of stowed()) x.place(x.goal);
        },

        /** Moves everything forward by this many seconds, in short equal steps. */
        update(dt: number) {
            const time = Math.min(dt, courier.longestFrame);
            const steps = Math.ceil(time / courier.longestStep);
            for (let i = 0; i < steps; i += 1) step(time / steps);
        },
    };
}

/** How strongly Exo pulls the card, from 0 to 1. The ship wins for a moment, and then Exo does. */
function pullAt(time: number, fight: number) {
    const part = time / fight;
    return part > 0.78 ? 0 : 0.5 - Math.cos(part * 14) * 0.5;
}
