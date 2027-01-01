const TURN = 2 * Math.PI;

/**
 * Sine from plain arithmetic. `Math.sin` may end with other digits in every browser, and a world from a link has to be the same everywhere.
 */
export function sin(angle: number) {
    let x = angle - Math.round(angle / TURN) * TURN;
    if (x > TURN / 4) x = TURN / 2 - x;
    else if (x < -TURN / 4) x = -TURN / 2 - x;
    const square = x * x;
    let sum = 1;
    for (let k = 16; k > 0; k -= 2) sum = 1 - (sum * square) / (k * (k + 1));
    return x * sum;
}

/** Cosine from plain arithmetic. */
export const cos = (angle: number) => sin(angle + TURN / 4);

/** Length of the way `x` to the side and `z` forward. Unlike `Math.hypot`, a square root has one right result in every browser. */
export const lengthOf = (x: number, z: number) => Math.sqrt(x * x + z * z);
