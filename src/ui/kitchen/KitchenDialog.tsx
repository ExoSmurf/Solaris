import { Suspense, lazy } from 'react';
import type { CookedWorld, Kitchen as KitchenScene } from '../../scene/kitchen/createKitchen.ts';
import { Dialog } from '../dialog/Dialog.tsx';
import styles from './Kitchen.module.css';

interface Props {
    /** Null until the visitor opens the kitchen for the first time. */
    kitchen: KitchenScene | null;
    onOrder: (world: CookedWorld) => void;
    onClose: () => void;
}

const Kitchen = lazy(() => import('./Kitchen.tsx').then((module) => ({ default: module.Kitchen })));

/** Window of the kitchen over the commission. It covers the whole page, and the plate can be seen through it. */
export function KitchenDialog({ kitchen, onOrder, onClose }: Props) {
    return (
        <Dialog id="kitchenDialog" label="World kitchen" className={styles.dialog} onClose={onClose}>
            {kitchen && <Suspense><Kitchen kitchen={kitchen} onOrder={onOrder} /></Suspense>}
        </Dialog>
    );
}
