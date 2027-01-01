import { courier } from '../../config/courier.ts';
import type { Pose } from './acts.ts';
import { clamp, createSpring } from './springs.ts';

export type Exo = ReturnType<typeof createExo>;

const { pixel, hidden, holdingPlace } = courier.exo;
/** Lengths of the upper arm and of the forearm. */
const UPPER = 5 * pixel;
const FOREARM = 5.8 * pixel;
const SHOULDER = { x: 6 * pixel, y: 7 * pixel };
const HEAD = 12 * pixel;
/** Distance of the things that Exo looks at, towards the visitor. It keeps both eyes visible. */
const LOOK_DEPTH = 95;
/** Alone, the arm is longer, because nothing else shows who it belongs to. */
const LONG_ARM = 1.3;

/** The pose in which Exo is hidden behind the button. */
export const hiddenPose = (): Pose => ({
    x: 10,
    y: hidden,
    lean: 0,
    twist: 0,
    tilt: 0,
    nod: 0,
    look: 'visitor',
    hand: { x: -40, y: 60 },
    elbow: -1,
    bodySpeed: 130,
    handSpeed: 230,
    isArmOnly: false,
});

/**
 * Angles of an arm with two parts that puts the hand at the goal, or as close as the arm can reach.
 * @param side - side of the line from the shoulder to the hand on which the elbow is
 */
export function bendArm(shoulder: { x: number; y: number }, goal: { x: number; y: number }, scale: number, side: number) {
    const upper = UPPER * scale;
    const forearm = FOREARM * scale;
    const direction = Math.atan2(goal.y - shoulder.y, goal.x - shoulder.x);
    const distance = clamp(Math.hypot(goal.x - shoulder.x, goal.y - shoulder.y), upper * 0.45, (upper + forearm) * 0.995);
    const open = Math.acos(clamp((upper ** 2 + distance ** 2 - forearm ** 2) / (2 * upper * distance), -1, 1));
    const upperAngle = direction + open * side;
    const hand = { x: shoulder.x + Math.cos(direction) * distance, y: shoulder.y + Math.sin(direction) * distance };
    const elbow = { x: shoulder.x + Math.cos(upperAngle) * upper, y: shoulder.y + Math.sin(upperAngle) * upper };
    return { upper: upperAngle, forearm: Math.atan2(hand.y - elbow.y, hand.x - elbow.x), hand };
}

/** The body of Exo on springs. He hangs head down behind the button. */
export function createExo() {
    const springs = {
        x: createSpring(10, 130, 0.66),
        y: createSpring(hidden, 130, 0.62),
        lean: createSpring(0, 70, 0.36),
        twist: createSpring(0, 70, 0.55),
        tilt: createSpring(0, 80, 0.42),
        yaw: createSpring(0, 150, 0.62),
        pitch: createSpring(0, 130, 0.55),
        handX: createSpring(-40, 230, 0.62),
        handY: createSpring(60, 230, 0.62),
        elbow: createSpring(-1, 60, 0.8),
    };

    /** Turns a place of the body, counted from the hips, to a place on the screen. */
    const place = (x: number, y: number) => {
        const cos = -Math.cos(springs.lean.value);
        const sin = -Math.sin(springs.lean.value);
        return { x: springs.x.value + (x * cos - y * sin) * Math.cos(springs.twist.value), y: springs.y.value + x * sin + y * cos };
    };
    const reachOut = (isArmOnly: boolean) => {
        const shoulder = place(SHOULDER.x, SHOULDER.y);
        const arm = bendArm(shoulder, { x: springs.handX.value, y: springs.handY.value }, isArmOnly ? LONG_ARM : 1, springs.elbow.value);
        return { shoulder, arm };
    };

    return {
        springs,
        isArmOnly: false,
        ...reachOut(false),
        /** Scale of the reaching arm. */
        armScale: 1,

        get head() {
            return place(0, HEAD);
        },

        /** Shoulder of the arm that holds on to the button, and the angles of that arm. */
        get holdingArm() {
            const shoulder = place(-SHOULDER.x, SHOULDER.y);
            return bendArm(shoulder, holdingPlace, 1, 1);
        },

        /** Whether nothing of Exo sticks out from behind the button. */
        get isHidden() {
            return springs.y.value > hidden - 22;
        },

        /** Moves the body towards the pose by one step. */
        step(pose: Pose, dt: number) {
            const { x, y, lean, twist, tilt, handX, handY, elbow } = springs;
            if (this.isArmOnly !== pose.isArmOnly && springs.y.value > hidden - 30) {
                this.isArmOnly = pose.isArmOnly;
                this.armScale = pose.isArmOnly ? LONG_ARM : 1;
            }
            x.goal = pose.x;
            y.goal = pose.y;
            lean.goal = pose.lean;
            twist.goal = pose.twist;
            tilt.goal = pose.tilt;
            elbow.goal = pose.elbow;
            handX.goal = pose.hand.x;
            handY.goal = pose.hand.y;
            y.stiffness = pose.bodySpeed;
            x.stiffness = pose.bodySpeed;
            handX.stiffness = pose.handSpeed;
            handY.stiffness = pose.handSpeed;
            this.turnHead(pose);
            for (const spring of Object.values(springs)) spring.step(dt);
            Object.assign(this, reachOut(this.isArmOnly));
        },

        /** Turns the eyes to the place from the pose. The body hangs head down, so both directions are opposite. */
        turnHead({ look, nod }: Pose) {
            if (look === 'visitor') {
                springs.yaw.goal = -springs.twist.value;
                springs.pitch.goal = nod;
                return;
            }
            const { x, y } = this.head;
            const lean = springs.lean.value;
            const right = -((look.x - x) * Math.cos(lean) + (look.y - y) * Math.sin(lean));
            const down = (look.x - x) * Math.sin(lean) - (look.y - y) * Math.cos(lean);
            springs.yaw.goal = clamp(Math.atan2(right, LOOK_DEPTH), -0.82, 0.82) - springs.twist.value;
            springs.pitch.goal = clamp(Math.atan2(-down, Math.hypot(LOOK_DEPTH, right)), -0.5, 0.5) + nod;
        },

        /** Pushes the body, for example when the hand takes something. */
        kick(speeds: Partial<Record<keyof typeof springs, number>>) {
            for (const [name, speed] of Object.entries(speeds)) springs[name as keyof typeof springs].speed += speed;
        },
    };
}
