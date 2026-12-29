import { useEffect, useState } from 'react';
import { SolarScene } from '../../scene/createSolarScene.ts';
import { planetIds } from '../../app/easterEggs.ts';

export function ScanToast({ scene }: { scene: SolarScene }) {
    const [isVisible, setIsVisible] = useState(false);
    const TOAST_MS = 2600;

    useEffect(() => {
        const remaining = new Set<string | null>(planetIds);
        let timer: number;

        const unsubscribe = scene.subscribe(() => {
            remaining.delete(scene.getSnapshot().bodyId);
            if (remaining.size > 0) return;

            unsubscribe();
            scene.flashStars();

            setIsVisible(true);
            timer = window.setTimeout(() => {
                setIsVisible(false);
            }, TOAST_MS);

        });
        return () => {
            unsubscribe();
            clearTimeout(timer);
        };
    }, [scene]);

    return <p id="eggToast" data-state={isVisible ? 'visible' : 'hidden'}>ALL SYSTEMS SCANNED</p>;
}
