import { useEffect, useState } from 'react';
import type { SolarScene } from '../scene/createSolarScene.ts';
import { easterEggs } from '../config/settings.ts';
import { planetIds } from '../config/systems.ts';

export function ScanToast({ scene }: { scene: SolarScene }) {
    const [isVisible, setIsVisible] = useState(false);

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
            }, easterEggs.toastDuration * 1000);

        });
        return () => {
            unsubscribe();
            clearTimeout(timer);
        };
    }, [scene]);

    return <p id="eggToast" data-state={isVisible ? 'visible' : 'hidden'}>ALL SYSTEMS SCANNED</p>;
}
