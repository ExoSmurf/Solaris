import { describe, expect, it, vi } from 'vitest';
import { createStore } from '../../src/lib/store.ts';

describe('createStore', () => {
    it('keeps the same snapshot and stays silent when nothing changes', () => {
        const store = createStore({ mode: 'overview', busy: false });
        const before = store.getSnapshot();
        const listener = vi.fn();
        store.subscribe(listener);
        store.update({ mode: 'overview' });
        expect(store.getSnapshot()).toBe(before);
        expect(listener).not.toHaveBeenCalled();
    });

    it('creates a new snapshot and notifies until unsubscribed', () => {
        const store = createStore({ mode: 'overview', busy: false });
        const before = store.getSnapshot();
        const listener = vi.fn();
        const unsubscribe = store.subscribe(listener);
        store.update({ busy: true });
        expect(store.getSnapshot()).toEqual({ mode: 'overview', busy: true });
        expect(before.busy).toBe(false);
        unsubscribe();
        store.update({ busy: false });
        expect(listener).toHaveBeenCalledTimes(1);
    });
});
