import type { Tool } from '../../config/kitchen.ts';

interface Props {
    tool: Tool;
    top?: string;
    side?: string;
}

type Place = [x: number, y: number, size: number];

const PILE: Place[] = [[12, 25, 10], [32, 25, 10], [22, 12, 11]];
/** Places of the blocks in the pictures that are not a simple pile. */
const PLACES: Partial<Record<Tool, Place[]>> = {
    trees: [[12, 24, 7], [31, 26, 7], [22, 12, 8]],
    raise: [[12, 30, 8], [32, 30, 8], [22, 22, 8]],
    smooth: [[13, 24, 9], [31, 24, 9]],
    dig: [[12, 28, 9]],
    clear: [[14, 27, 8], [31, 30, 5]],
};

/** A block seen from its corner: the top and two sides. */
function Cube({ place: [x, y, size], top, side }: { place: Place; top: string; side: string }) {
    const points = (list: number[][]) => list.map(([u, v]) => `${x + u * size},${y + v * size}`).join(' ');
    const left = points([[-1, 0], [0, 0.5], [0, 1.5], [-1, 1]]);
    const right = points([[1, 0], [0, 0.5], [0, 1.5], [1, 1]]);
    return (
        <>
            <polygon points={points([[0, -0.5], [1, 0], [0, 0.5], [-1, 0]])} fill={top} />
            <polygon points={left} fill={side} />
            <polygon points={left} fillOpacity={0.12} />
            <polygon points={right} fill={side} />
            <polygon points={right} fillOpacity={0.32} />
        </>
    );
}

/** Small picture of a tool or of what is in a jar. */
export function BlockIcon({ tool, top = '#6cab3e', side = '#6f5236' }: Props) {
    return (
        <svg viewBox="0 0 44 44" aria-hidden="true">
            {(PLACES[tool] ?? PILE).map((place) => (
                <Cube key={place.join()} place={place} top={tool === 'dig' ? '#7a5a3a' : top} side={side} />
            ))}
            {tool === 'raise' && <path d="M20 4h4v9h-4zM16 7h12v3H16z" fill="#c79bff" />}
            {tool === 'smooth' && <path d="M5 9h34v6H5zM19 2h6v8h-6z" fill="#c9ced8" />}
            {tool === 'clear' && <path d="M9 8h5v5H9zM14 13h5v5h-5zM19 18h6v6h-6zM25 13h5v5h-5zM30 8h5v5h-5zM14 24h5v5h-5zM25 24h5v5h-5zM9 29h5v5H9zM30 29h5v5h-5z" fill="#ff8d8d" />}
            {tool === 'dig' && (
                <g transform="translate(27 20) rotate(40)">
                    <path d="M-2-19h4V3h-4z" fill="#8a6a42" />
                    <path d="M-6 3H6v13H-6z" fill="#c9ced8" />
                </g>
            )}
        </svg>
    );
}
