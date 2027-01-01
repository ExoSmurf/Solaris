import { courier } from '../../config/courier.ts';
import { createSpring, smooth } from './springs.ts';

export type Card = ReturnType<typeof createCard>;

export interface Box {
    x: number;
    y: number;
    width: number;
    height: number;
}

/** A render made into a small card. At first it covers the render exactly. */
export function createCard(src: string, ratio: number, from: Box) {
    return {
        src,
        ratio,
        from,
        x: createSpring(from.x, 170, 0.62),
        y: createSpring(from.y, 210, 0.5),
        turn: createSpring(0, 90, 0.24),
        width: from.width,
        height: from.height,
        /** Part of the size that is left. A card that was removed shrinks to nothing. */
        scale: 1,
        /** Depth on which the card is drawn. */
        layer: 200,
        isVisible: false,
        /** The card is or was in the hand of Exo, so the button covers it. */
        isBehindButton: false,
        isStowed: false,
        /** The picture is on the graphics card and can be shown. */
        isReady: false,

        /** Moves and turns the card on its springs. */
        step(dt: number) {
            this.x.step(dt);
            this.y.step(dt);
            this.turn.step(dt);
        },
    };
}

/** Lets go of a card that was removed: a small one falls down, a big one shrinks over its render. */
export function dropCard(card: Card) {
    const isBig = card.height > courier.card.height * 2.5;
    const pop = card.isStowed ? -90 : 70;
    card.y.speed = isBig ? 0 : card.y.speed * 0.3 + pop;
    card.x.speed *= isBig ? 0 : 0.3;
    card.turn.speed = isBig ? 0 : 2.4;
    card.isStowed = false;
    return {
        card,
        time: 0,

        /** Moves the falling card. Returns false when nothing of it is left. */
        step(dt: number) {
            this.time += dt;
            if (!isBig) {
                card.y.speed -= 1700 * dt;
                card.x.value += card.x.speed * dt;
                card.y.value += card.y.speed * dt;
                card.turn.value += card.turn.speed * dt;
            }
            card.scale = 1 - smooth(isBig ? this.time / 0.3 : (this.time - 0.12) / 0.4);
            return card.scale > 0.02;
        },
    };
}
