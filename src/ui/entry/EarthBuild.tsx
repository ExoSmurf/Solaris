import type { CSSProperties } from 'react';
import { useEffect, useRef } from 'react';
import { earthPieces, pictureSize, sheetSize } from '../../config/earthPieces.ts';
import type { EarthPiece } from '../../config/earthPieces.ts';
import styles from './EarthBuild.module.css';
import { isMotionReduced } from '../../lib/reducedMotion.ts';

/** Times are in milliseconds, `reach` is the length of the flight and `hover` the height before the click, in blocks. */
const flights = {
    ground: { reach: 5.6, hover: 1, turn: 24, duration: 1150, pause: 90 },
    cloud: { reach: 2.7, hover: 0.5, turn: 0, duration: 900, pause: 35 },
};
const FADE = 300;

const flying = earthPieces.flatMap((piece, index) => (piece.kind === 'ground' || piece.kind === 'cloud' ? { ...piece, kind: piece.kind, index } : []));

function pieceStyle({ layer, at, box: [left, top, width, height], middle }: EarthPiece): CSSProperties {
    return {
        zIndex: layer,
        left: `${(left / pictureSize) * 100}%`,
        top: `${(top / pictureSize) * 100}%`,
        width: `${(width / pictureSize) * 100}%`,
        height: `${(height / pictureSize) * 100}%`,
        backgroundSize: `${(sheetSize.width / width) * 100}% ${(sheetSize.height / height) * 100}%`,
        backgroundPosition: `${(at[0] / (sheetSize.width - width)) * 100}% ${(at[1] / (sheetSize.height - height)) * 100}%`,
        transformOrigin: `${((middle[0] * pictureSize - left) / width) * 100}% ${((middle[1] * pictureSize - top) / height) * 100}%`,
    };
}

function landing({ kind, box, way, index }: (typeof flying)[number]): Keyframe[] {
    const { reach, hover, turn } = flights[kind];
    const move = (blocks: number) => way.map((side, axis) => `${((side * blocks * pictureSize) / box[axis + 2]) * 100}%`).join(', ');
    return [
        { transform: `translate(${move(reach)}) rotate(${index % 2 ? turn : -turn}deg) scale(0)`, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        { transform: `translate(${move(hover)}) rotate(0deg) scale(1)`, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', offset: 0.68 },
        { transform: 'translate(0%, 0%) rotate(0deg) scale(1)' },
    ];
}

interface Props {
    /** Loaded part of the scene, from 0 to 1. */
    progress: number;
}

export function EarthBuild({ progress }: Props) {
    const planet = useRef<HTMLDivElement>(null);
    const landed = useRef(0);
    const nextStart = useRef(0);

    useEffect(() => {
        const isStill = isMotionReduced();
        const now = performance.now();
        const due = Math.floor(progress * flying.length);

        function play(index: number, keyframes: Keyframe[], start: number, duration: number) {
            planet.current!.children[index].animate(keyframes, { delay: isStill ? 0 : start - now, duration: isStill ? 1 : duration, fill: 'both' });
        }

        for (const piece of flying.slice(landed.current, due)) {
            const { duration, pause } = flights[piece.kind];
            const start = Math.max(now, nextStart.current);
            play(piece.index, landing(piece), start, duration);
            nextStart.current = start + pause;
        }
        if (due === flying.length && landed.current < due) {
            play(earthPieces.length - 1, [{ opacity: 0 }, { opacity: 1 }], nextStart.current + flights.cloud.duration, FADE);
        }
        landed.current = Math.max(landed.current, due);
    }, [progress]);

    return (
        <div className={styles.frame}>
            <div ref={planet} className={styles.planet}>
                {earthPieces.map((piece, index) => <div key={index} className={`${styles.piece} ${styles[piece.kind] ?? ''}`} style={pieceStyle(piece)} />)}
            </div>
        </div>
    );
}
