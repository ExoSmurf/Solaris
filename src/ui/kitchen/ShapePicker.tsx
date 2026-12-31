import { useEffect, useRef } from 'react';
import { plate, shapes } from '../../config/kitchen.ts';
import styles from './ShapePicker.module.css';

interface Props {
    /** Heights of every shape, from 0 to 255, in rows of the plate. */
    heights: Uint8Array[];
    chosen: number;
    onChoose: (shape: number) => void;
}

const STEP = 4;
const SIDE = plate.size / STEP;

/** Draws the shape from above, with light from one side. */
function drawShape(canvas: HTMLCanvasElement, heights: Uint8Array, top: number) {
    const context = canvas.getContext('2d');
    if (!context) return;
    const image = context.createImageData(SIDE, SIDE);
    const strength = top / 1020;
    for (let i = 0; i < SIDE * SIDE; i += 1) {
        const cell = Math.floor(i / SIDE) * STEP * plate.size + (i % SIDE) * STEP;
        const height = heights[cell];
        const slope = ((heights[cell + STEP] ?? height) + (heights[cell + STEP * plate.size] ?? height) - 2 * height) * strength;
        const light = Math.max(0.15, Math.min(1.3, (1 + slope * 0.6) / Math.sqrt(1 + slope * slope))) * (0.55 + height / 420);
        image.data.set([190 * light, 178 * light, 205 * light, height > 4 ? 255 : 0], i * 4);
    }
    context.putImageData(image, 0, 0);
}

function ShapePreview({ heights, top }: { heights: Uint8Array; top: number }) {
    const canvas = useRef<HTMLCanvasElement>(null);
    useEffect(() => drawShape(canvas.current!, heights, top), [heights, top]);
    return <canvas ref={canvas} width={SIDE} height={SIDE} />;
}

/** The shapes from which a world can start. */
export function ShapePicker({ heights, chosen, onChoose }: Props) {
    return (
        <div className={styles.shapes} role="group" aria-label="Shape" data-lesson="shape">
            {shapes.map(({ name, top }, i) => (
                <button key={name} className={styles.shape} aria-pressed={i === chosen} onClick={() => onChoose(i)}>
                    <ShapePreview heights={heights[i]} top={top} />
                    {name}
                </button>
            ))}
        </div>
    );
}
