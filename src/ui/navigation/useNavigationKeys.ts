import { useEffect } from 'react';
import type { SolarScene } from '../../scene/createSolarScene.ts';
import { isShortcut } from './keyboard.ts';
import { levelOf } from './levels.ts';

/**
 * Keyboard flight: arrows change the world, Enter goes one level deeper, Escape one level up.
 * At the stars Escape goes back to the system, and the arrows belong to the reviews.
 * Does nothing before the start, in dialogs, for shortcuts of the browser and when Enter belongs to a focused control.
 */
export function useNavigationKeys(scene: SolarScene, isStarted: boolean) {
    useEffect(() => {
        if (!isStarted) return;

        function handleKey(event: KeyboardEvent) {
            const { key, target } = event;
            if (isShortcut(event) || document.querySelector('dialog[open]')) return;
            const { isVisitorShown } = scene.getSnapshot();
            const level = levelOf(scene.getSnapshot());

            if (level !== 'stars') {
                if (key === 'ArrowRight') scene.next();
                if (key === 'ArrowLeft') scene.previous();
            }
            if (key === 'Enter' && !(target as Element).closest('button, a')) {
                if (level === 'system') scene.next();
                if (level === 'planet') scene.setFocus(true);
            }
            if (key === 'Escape') {
                if (level === 'stars') scene.showOverview();
                if (level === 'renders' && isVisitorShown) scene.showVisitor(false);
                else if (level === 'renders') scene.setFocus(false);
                if (level === 'planet') scene.showOverview();
            }
        }

        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, [scene, isStarted]);
}
