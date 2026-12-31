import { useEffect, useState } from 'react';
import { copyText } from '../../lib/clipboard.ts';

const ANSWER_MS = 2000;

/** Copies the address of a render. The answer shows on the button for a moment. */
export function CopyLink({ address }: { address: string }) {
    const [answer, setAnswer] = useState('');

    useEffect(() => {
        if (!answer) return;
        const timer = setTimeout(() => setAnswer(''), ANSWER_MS);
        return () => clearTimeout(timer);
    }, [answer]);

    async function copy() {
        setAnswer((await copyText(`${location.origin}/${address}`)) ? 'Copied' : 'Failed');
    }

    return <button className="btn" aria-live="polite" onClick={copy}>{answer || 'Copy link'}</button>;
}
