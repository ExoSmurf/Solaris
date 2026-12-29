export interface Store<T> {
    getSnapshot: () => T;
    subscribe: (listener: () => void) => () => void;
    update: (patch: Partial<T>) => void;
}

/**
 * Mały magazyn stanu. Zwraca ten sam obiekt, dopóki żadna wartość się nie zmieni,
 * więc pasuje do `useSyncExternalStore` i nie powoduje zbędnych renderów.
 */
export function createStore<T extends object>(initial: T): Store<T> {
    let snapshot = initial;
    const listeners = new Set<() => void>();

    return {
        getSnapshot: () => snapshot,
        subscribe(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        update(patch) {
            const keys = Object.keys(patch) as (keyof T)[];
            if (keys.every((key) => Object.is(patch[key], snapshot[key]))) return;
            snapshot = { ...snapshot, ...patch };
            for (const listener of [...listeners]) listener();
        },
    };
}
