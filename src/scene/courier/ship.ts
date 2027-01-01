import { courier } from '../../config/courier.ts';
import type { ActName } from './acts.ts';
import type { Card } from './card.ts';
import { clamp, createSpring, mix, smooth } from './springs.ts';

export type Flight = ReturnType<typeof createFlight>;
type Stage = 'come' | 'peel' | 'carry' | 'drop' | 'tug' | 'leave';

const { tether } = courier.ship;
const { come, peel, longestWait } = courier.flight;

/** Where the ship should be, counted from the place where it meets Exo, and how fast it flies there. */
export interface ShipPlan {
    x: number;
    y: number;
    stiffness?: number;
    /** Turns the ship from side to side, as if it said no. */
    shake?: number;
}

/**
 * One flight: the ship comes from above, turns the render into a card and carries it to the button.
 * It is on springs, so it speeds up, brakes and banks, and the card swings under it.
 * @param top - height of the upper edge of the screen
 */
export function createFlight(card: Card, act: ActName, model: string, top: number) {
    const above = card.from.y + card.from.height / 2 + 24;
    const x = createSpring(card.from.x - 430, 62, 0.8);
    const y = createSpring(Math.max(top + 90, above + 190), 62, 0.76);
    const bank = createSpring(0, 80, 0.5);
    const yaw = createSpring(Math.PI / 2, 46, 0.7);
    let swing = 0;
    let swingSpeed = 0;
    x.speed = 700;

    const flight = {
        act,
        model,
        /** The card that hangs under the ship. Null when Exo has it, or when it was removed. */
        card: card as Card | null,
        /** The card at the other end of the beam. */
        rope: card as Card | null,
        stage: 'come' as Stage,
        /** Seconds from the start of the stage. */
        time: 0,
        beam: 0,
        x,
        y,
        bank,
        yaw,

        /** Changes the stage and counts its time from zero. */
        enter(stage: Stage) {
            this.stage = stage;
            this.time = 0;
        },

        /** Sends the ship away. It lets go of the card. */
        leave() {
            this.card = null;
            this.rope = null;
            this.enter('leave');
        },

        /** Moves the ship by one step. Returns false when it has left the screen. */
        step(dt: number, plan: ShipPlan) {
            this.time += dt;
            const speedBefore = x.speed;
            this.aim(plan);
            x.step(dt);
            y.step(dt);
            yaw.step(dt);
            bank.step(dt);
            const push = (x.speed - speedBefore) / dt;
            swingSpeed += (-54 * swing - 3 * swingSpeed - (push / tether) * 0.42) * dt;
            swing = clamp(swing + swingSpeed * dt, -0.8, 0.8);
            this.beam = mix(this.beam, this.rope && this.stage !== 'come' ? 1 : 0, Math.min(1, dt * 16));
            if (this.card && (this.stage === 'peel' || this.stage === 'carry')) this.carry(this.card);
            return this.stage !== 'leave' || y.value < top + 100;
        },

        /** Chooses the place to fly to. */
        aim({ x: goalX, y: goalY, stiffness = 62, shake = 0 }: ShipPlan) {
            x.stiffness = stiffness;
            y.stiffness = stiffness;
            yaw.goal = Math.PI / 2 + Math.sin(this.time * 24) * shake;
            bank.goal = clamp(-x.speed * 0.0012, -0.5, 0.5);
            if (this.stage === 'leave') {
                x.stiffness = 15;
                y.stiffness = 24;
                x.goal = goalX - 560;
                y.goal = top + 220;
                yaw.goal = -Math.PI / 2;
                return;
            }
            if (this.stage === 'come' || (this.stage === 'peel' && this.time < peel * 0.5)) {
                x.goal = card.from.x;
                y.goal = above;
                const isPatient = this.time < longestWait && !card.isReady;
                if (this.stage === 'come' && this.time > come && !isPatient) this.enter('peel');
                return;
            }
            x.goal = goalX;
            y.goal = goalY;
            if (this.stage === 'peel' && this.time > peel) this.enter('carry');
        },

        /** Hangs the card under the ship. While it peels off, it shrinks from the size of the render. */
        carry(held: Card) {
            const part = this.stage === 'peel' ? smooth(this.time / peel) : 1;
            const { from } = held;
            held.isVisible = true;
            held.width = Math.exp(mix(Math.log(from.width), Math.log(courier.card.width), part));
            held.height = Math.exp(mix(Math.log(from.height), Math.log(courier.card.height), part));
            const nextX = mix(from.x, x.value + Math.sin(swing) * tether, part);
            const nextY = mix(from.y, y.value - Math.cos(swing) * tether, part);
            held.x.place(nextX);
            held.y.place(nextY);
            held.x.speed = x.speed * part;
            held.y.speed = y.speed * part;
            held.turn.place(swing * 0.8 * part);
            held.turn.speed = swingSpeed * 0.8 * part;
        },
    };
    return flight;
}
