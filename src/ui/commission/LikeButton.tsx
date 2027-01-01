import { mostReferences } from '../../config/commission.ts';
import type { Render } from '../../lib/renders.ts';

interface Props {
    render: Render;
    references: Render[];
    onToggle: (render: Render) => void;
}

/** Chooses the render as a reference for the brief, and the client keeps looking around. */
export function LikeButton({ render, references, onToggle }: Props) {
    const isChosen = references.some(({ src }) => src === render.src);
    const isFull = !isChosen && references.length >= mostReferences;

    if (isFull) return <button className="btn" data-like aria-disabled="true">{mostReferences} chosen already</button>;
    return (
        <button className={isChosen ? 'btn' : 'btn btn-main'} aria-pressed={isChosen} data-like onClick={() => onToggle(render)}>
            {isChosen ? 'Added. Remove' : 'I want one like this'}
        </button>
    );
}
