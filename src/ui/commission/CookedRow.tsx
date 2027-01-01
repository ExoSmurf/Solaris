import { useState } from 'react';
import type { OrderedWorld } from '../../lib/orderedWorld.ts';
import styles from './Commission.module.css';

interface Props {
    /** World that the client cooked, or null when there is none yet. */
    world: OrderedWorld | null;
    /** Whether the kitchen still holds a world that is not in the brief. */
    isPlateFull: boolean;
    onOpen: () => Promise<void>;
    onRemove: () => void;
}

/** The way to the kitchen for clients who find it hard to describe a world, and then the world they cooked. */
export function CookedRow({ world, isPlateFull, onOpen, onRemove }: Props) {
    const [state, setState] = useState<'idle' | 'opening' | 'failed'>('idle');

    async function open() {
        if (state === 'opening') return;
        setState('opening');
        try {
            await onOpen();
            setState('idle');
        } catch (error) {
            console.error(error);
            setState('failed');
        }
    }

    const offer = isPlateFull
        ? { title: 'Your world is waiting', text: 'Serve it to add it here.' }
        : { title: 'Hard to describe?', text: 'Cook a rough version of it.' };
    const label = { idle: 'Open the kitchen', opening: 'Heating up...', failed: 'Try again' }[state];

    if (world) {
        return (
            <div className={styles.reference}>
                <img src={world.url} alt="" />
                <p>{world.name}<br /><span>{world.shape}{world.blocks && `: ${world.blocks}`}</span></p>
                <button className="link" onClick={open}>{state === 'opening' ? label : 'Change'}</button>
                <button className="link" onClick={onRemove}>Remove</button>
            </div>
        );
    }

    return (
        <button className={styles.kitchen} aria-label={`${offer.title} ${label}`} aria-disabled={state === 'opening'} onClick={open}>
            <span>{offer.title}<br /><span>{state === 'failed' ? 'It did not open. If it fails again, reload the page.' : offer.text}</span></span>
            <span role="status">{label}</span>
        </button>
    );
}
