import { useCallback, useEffect, useState } from 'react';
import { mostReferences } from '../config/commission.ts';
import { memorize, recall } from '../lib/memory.ts';
import { addRender, removeRender, renderAt } from '../lib/renders.ts';
import type { Render } from '../lib/renders.ts';

const MEMORY_KEY = 'solaris-references';

/** Renders from the last visit. One that is not on the page any more is left out. */
function readReferences() {
    return (recall(MEMORY_KEY) ?? '').split(' ').filter(Boolean)
        .map(renderAt)
        .filter((render) => render !== undefined)
        .slice(0, mostReferences);
}

/**
 * Renders that the client wants something similar to. The browser remembers them for the next visit.
 */
export function useReferences() {
    const [references, setReferences] = useState<Render[]>(readReferences);

    useEffect(() => memorize(MEMORY_KEY, references.map(({ address }) => address).join(' ')), [references]);

    const removeReference = useCallback((render: Render) => setReferences((liked) => removeRender(liked, render)), []);

    /** Adds the render, or takes it away when it is already chosen. Above the limit nothing changes. */
    const toggleReference = useCallback((render: Render) => setReferences((liked) => {
        if (liked.some(({ src }) => src === render.src)) return removeRender(liked, render);
        return liked.length < mostReferences ? addRender(liked, render) : liked;
    }), []);

    return { references, removeReference, toggleReference };
}
