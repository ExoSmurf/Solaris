/** Creates a module worker, or gives null when the browser refuses to make one. */
export function makeWorker(url: URL): Worker | null {
    try {
        return new Worker(url, { type: 'module' });
    } catch {
        return null;
    }
}
