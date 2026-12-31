import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';
import { jars, shapingTools } from '../../config/kitchen.ts';
import type { JarName, Tool } from '../../config/kitchen.ts';
import { releaseFocus } from '../navigation/keyboard.ts';
import { BlockIcon } from './BlockIcon.tsx';
import styles from './Jars.module.css';

interface Props {
    tool: Tool;
    kinds: Record<JarName, number>;
    onChoose: (tool: Tool, kind?: number) => void;
}

const jarNames = Object.keys(jars) as JarName[];

/** The tools and the jars. A right click or the dots open the list with more kinds. */
export function Jars({ tool, kinds, onChoose }: Props) {
    const [opened, setOpened] = useState<{ jar: JarName; at: number } | null>(null);
    const menu = useRef<HTMLDivElement>(null);
    const bar = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!opened) return;
        menu.current?.querySelector<HTMLElement>('[aria-pressed=true]')?.focus({ preventScroll: true });
        const closeOutside = (event: PointerEvent) => {
            if (!menu.current?.contains(event.target as Node)) setOpened(null);
        };
        window.addEventListener('pointerdown', closeOutside);
        return () => window.removeEventListener('pointerdown', closeOutside);
    }, [opened]);

    function open(jar: JarName) {
        const box = bar.current?.querySelector(`[data-tool=${jar}]`)?.getBoundingClientRect();
        setOpened({ jar, at: box ? box.left + box.width / 2 : 0 });
    }

    function closeOnEscape(event: KeyboardEvent) {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        setOpened(null);
        bar.current?.querySelector<HTMLElement>(`[data-tool=${opened?.jar}]`)?.focus();
    }

    return (
        <div ref={bar} className={styles.jars} data-lesson="jars">
            {shapingTools.map(({ tool: name, label }) => (
                <button key={name} className={styles.tool} data-tool={name} aria-pressed={tool === name} onClick={(event) => { onChoose(name); releaseFocus(event); }}>
                    <BlockIcon tool={name} />
                    {label}
                </button>
            ))}
            {jarNames.map((jar) => {
                const { label, kinds: list } = jars[jar];
                const { name, top, side } = list[kinds[jar]];
                return (
                    <div key={jar} className={styles.jar}>
                        <button
                            className={styles.tool}
                            data-tool={jar}
                            aria-pressed={tool === jar}
                            onClick={(event) => { onChoose(jar); releaseFocus(event); }}
                            onContextMenu={(event) => { event.preventDefault(); open(jar); }}
                        >
                            <BlockIcon tool={jar} top={top} side={side} />
                            {kinds[jar] ? name : label}
                        </button>
                        <button className={styles.more} aria-label={`More kinds: ${label}`} onClick={() => open(jar)}>...</button>
                    </div>
                );
            })}
            {opened && (
                <div ref={menu} className={styles.menu} role="group" aria-label={jars[opened.jar].label} style={{ '--at': `${opened.at}px` } as CSSProperties} onKeyDown={closeOnEscape}>
                    {jars[opened.jar].kinds.map(({ name, top, side }, kind) => (
                        <button key={name} className={styles.kind} aria-pressed={kinds[opened.jar] === kind} onClick={() => { onChoose(opened.jar, kind); setOpened(null); }}>
                            <BlockIcon tool={opened.jar} top={top} side={side} />
                            {name}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
