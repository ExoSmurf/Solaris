import { useLayoutEffect, useRef, useState } from 'react';
import { exposeForTests } from '../app/exposeForTests.ts';
import { createSolarScene } from '../scene/createSolarScene.ts';
import type { SolarScene } from '../scene/createSolarScene.ts';
import { App } from './App.tsx';
import { Hud } from './hud/Hud.tsx';

export function SolarPage() {
    const container = useRef<HTMLDivElement>(null);
    const [scene, setScene] = useState<SolarScene | null>(null);

    useLayoutEffect(() => {
        const newScene = createSolarScene(container.current!);
        exposeForTests(newScene);
        setScene(newScene);

        return () => {
            newScene.dispose();
        };
    }, []);

    return (
        <>
            <Hud />
            <div id="container3D" ref={container} />
            {scene && <App scene={scene} />}
        </>
    );
}
