import { useCallback, useEffect, useRef, useState } from 'react';
import { lessons } from '../../config/kitchenTips.ts';
import type { Lesson } from '../../config/kitchenTips.ts';
import type { Kitchen } from '../../scene/kitchen/createKitchen.ts';

const STORAGE_KEY = 'kitchen-tips';
const LESSON_TIME = 15_000;
const REMARK_TIME = 2300;
const PAUSE = 1800;

function readKnown() {
    try {
        return new Set<Lesson>(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]'));
    } catch {
        return new Set<Lesson>();
    }
}

function saveKnown(known: Set<Lesson>) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify([...known]));
    } catch {
        return;
    }
}

/** Middle of an element on the page. */
function middleOf(selector: string) {
    const box = document.querySelector(selector)?.getBoundingClientRect();
    return box && { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

/**
 * What the guide says. It explains only what the visitor has not done yet, and every thing once, also on the next visit.
 */
export function useGuide(kitchen: Kitchen, isReady: boolean) {
    const [text, setText] = useState('');
    const known = useRef(readKnown());
    const shown = useRef<Lesson | null>(null);
    const timer = useRef(0);

    const say = useCallback((words: string, time: number, then?: () => void) => {
        window.clearTimeout(timer.current);
        setText(words);
        timer.current = window.setTimeout(() => {
            setText('');
            then?.();
        }, time);
    }, []);

    const teach = useCallback(() => {
        const lesson = lessons.find(({ id }) => !known.current.has(id));
        shown.current = lesson?.id ?? null;
        if (!lesson) return;
        const place = middleOf(lesson.at);
        say(lesson.text, LESSON_TIME);
        kitchen.look([
            { at: 'visitor', seconds: 1.5 },
            ...(place ? [{ at: place, seconds: 2.4, isPointing: lesson.id !== 'shape' }] : []),
            { at: 'visitor', seconds: 1 },
        ]);
    }, [kitchen, say]);

    const learn = useCallback((lesson: Lesson) => {
        if (known.current.has(lesson)) return;
        known.current.add(lesson);
        saveKnown(known.current);
        if (shown.current !== null && shown.current !== lesson) return;
        shown.current = null;
        setText('');
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(teach, PAUSE);
    }, [teach]);

    const poke = useCallback((side: 1 | -1) => {
        const remark = kitchen.poke(side);
        if (!remark) return;
        if (remark.isDown) {
            known.current.clear();
            saveKnown(known.current);
        }
        say(remark.text, REMARK_TIME, teach);
    }, [kitchen, say, teach]);

    useEffect(() => {
        if (!isReady) return;
        const start = window.setTimeout(teach, 400);
        return () => {
            window.clearTimeout(start);
            window.clearTimeout(timer.current);
            setText('');
        };
    }, [isReady, teach]);

    return { text, learn, poke };
}
