import { describe, expect, it } from 'vitest';
import { courier } from '../../src/config/courier.ts';
import { acts, actNames, drawAct } from '../../src/scene/courier/acts.ts';
import type { ActName } from '../../src/scene/courier/acts.ts';
import { bendArm } from '../../src/scene/courier/exo.ts';
import { findArea } from '../../src/scene/courier/picture.ts';
import { createPlay } from '../../src/scene/courier/play.ts';
import { createSpring } from '../../src/scene/courier/springs.ts';
import { readSpacecraft } from '../../src/scene/world/spacecraft.ts';
import { loadSpacecraftFile } from './spacecraftFile.ts';

const FROM = { x: -246, y: -240, width: 644, height: 401 };
const TOP = 77;
const names = ['a', 'b', 'c'];

/** A play whose pictures are ready at once. */
function start(random = Math.random) {
    const stored: string[] = [];
    const play = createPlay({ random, onStored: (src) => stored.push(src) });
    const send = (src: string, act?: ActName) => {
        const card = play.send({ src, ratio: 16 / 9 }, FROM, TOP, { act });
        card.isReady = true;
        return card;
    };
    /** Runs until the condition is true and returns the time, or null after the limit. */
    const runUntil = (isDone: () => boolean, dt = 1 / 60, limit = 20) => {
        for (let time = 0; time < limit; time += dt) {
            if (isDone()) return time;
            play.update(dt);
        }
        return null;
    };
    return { play, stored, send, runUntil };
}

describe('springs', () => {
    it('end at the goal, also when they were pushed', () => {
        const spring = createSpring(0, 420, 0.35);
        spring.goal = 10;
        spring.speed = 300;
        for (let i = 0; i < 1000; i += 1) spring.step(courier.longestStep);
        expect(spring.value).toBeCloseTo(10, 2);
        expect(spring.isStill()).toBe(true);
    });
});

describe('the arm', () => {
    it.each([1, -1])('puts the hand at a goal within its reach (elbow on side %i)', (side) => {
        const goal = { x: -40, y: -45 };
        const { hand, upper, forearm } = bendArm({ x: 0, y: 0 }, goal, 1, side);
        const { pixel } = courier.exo;
        expect(hand.x).toBeCloseTo(goal.x);
        expect(Math.cos(upper) * 5 * pixel + Math.cos(forearm) * 5.8 * pixel).toBeCloseTo(goal.x);
        expect(Math.sin(upper) * 5 * pixel + Math.sin(forearm) * 5.8 * pixel).toBeCloseTo(goal.y);
    });

    it('is never longer than it is', () => {
        const { hand } = bendArm({ x: 0, y: 0 }, { x: -900, y: 0 }, 1, 1);
        expect(-hand.x).toBeLessThan(11 * courier.exo.pixel);
    });
});

describe('acts', () => {
    it('never repeat twice in a row, and all of them come up', () => {
        let last: ActName | null = null;
        const seen = new Set<ActName>();
        for (let i = 0; i < 200; i += 1) {
            const next = drawAct(last, () => ((i * 37) % 100) / 100);
            expect(next).not.toBe(last);
            seen.add(next);
            last = next;
        }
        expect(seen.size).toBe(actNames.length);
    });

    const cases = actNames.flatMap((act) => [144, 60, 20].map((fps) => [act, fps] as const));
    it.each(cases)('%s hides the card in time at %i frames per second', (act, fps) => {
        const { play, stored, send, runUntil } = start();
        send('a', act);
        const time = runUntil(() => stored.length > 0, 1 / fps);
        expect(time).toBeGreaterThan(1.7);
        expect(time).toBeLessThan(act === 'gimme' ? 3.5 : 2.7);
        expect(stored).toEqual(['a']);
        expect(runUntil(() => !play.isActive, 1 / fps, 3)).not.toBeNull();
        expect(play.exo.isHidden).toBe(true);
    });

    it.each(actNames)('%s never moves the visible card in a jump', (act) => {
        const { play, stored, send, runUntil } = start();
        const card = send('a', act);
        let last: { x: number; y: number } | null = null;
        let longest = 0;
        runUntil(() => {
            if (stored.length) return true;
            if (card.isVisible) {
                if (last) longest = Math.max(longest, Math.hypot(card.x.value - last.x, card.y.value - last.y));
                last = { x: card.x.value, y: card.y.value };
            }
            return false;
        }, courier.longestStep);
        expect(longest * 1 / courier.longestStep).toBeLessThan(2600);
        expect(play.cards).toHaveLength(1);
    });

    it.each(actNames)('in %s Exo looks towards the card just before taking it', (act) => {
        const { play, send, runUntil } = start();
        const card = send('a', act);
        runUntil(() => play.held === 'a', courier.longestStep);
        expect(card.x.value).toBeLessThan(play.exo.head.x);
        if (!acts[act].fight && act !== 'gimme') expect(play.exo.springs.yaw.value).toBeGreaterThan(0.1);
    });
});

describe('many clicks', () => {
    it('three renders sent at once are hidden one after another', () => {
        const { play, stored, send, runUntil } = start();
        for (const name of names) send(name);
        expect(runUntil(() => stored.length === 3)).toBeLessThan(10);
        expect(stored).toEqual(names);
        expect(runUntil(() => !play.isActive, 1 / 60, 4)).not.toBeNull();
        const places = play.cards.map(({ x }) => Math.round(x.value) + 0);
        expect(places).toEqual([-courier.card.gap, 0, courier.card.gap]);
    });

    it.each(actNames)('a render can be taken back at any moment of %s', (act) => {
        for (let moment = 0.05; moment < 3.4; moment += 0.15) {
            const { play, stored, send, runUntil } = start();
            send('a', act);
            runUntil(() => false, 1 / 60, moment);
            const wasStored = stored.length > 0;
            play.remove('a');
            expect(runUntil(() => !play.isActive, 1 / 60, 5), `${act} at ${moment}`).not.toBeNull();
            expect(play.cards).toHaveLength(0);
            expect(stored).toHaveLength(Number(wasStored));
        }
    });

    it('the other renders still arrive when the first one is taken back', () => {
        const { play, stored, send, runUntil } = start();
        for (const name of names) send(name);
        runUntil(() => play.held === 'a');
        play.remove('a');
        runUntil(() => stored.length === 2);
        expect(stored).toEqual(['b', 'c']);
    });

    it('a card taken from under the button falls, and the rest moves together', () => {
        const { play } = start();
        for (const src of names) play.place({ src, ratio: 1.5 });
        play.remove('b');
        for (let i = 0; i < 180; i += 1) play.update(1 / 60);
        expect(play.cards.map(({ src }) => src)).toEqual(['a', 'c']);
        expect(play.cards.map(({ x }) => Math.round(x.value))).toEqual([-courier.card.gap / 2, courier.card.gap / 2]);
    });
});

describe('without movement', () => {
    it('a card is in its place at once', () => {
        const { play, stored } = start();
        play.place({ src: 'a', ratio: 1.5 });
        expect(stored).toEqual(['a']);
        expect(play.isActive).toBe(false);
        expect(play.cards[0].y.value).toBe(courier.card.peek);
    });

    it('there is nothing to draw before the first render', () => {
        const { play } = start();
        expect(play.isActive).toBe(false);
        expect(findArea(play)).toBeNull();
    });
});

it('every ship is in the file with spacecraft', async () => {
    const { read } = readSpacecraft(await loadSpacecraftFile());
    for (const name of courier.ships) expect(read(name).attributes.light).toBeDefined();
});
