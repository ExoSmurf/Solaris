import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createBreaks } from '../../src/scene/breaks.ts';

const frame = vi.fn();

beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', frame);
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
});

it('works on in the same frame while there is time left', async () => {
    const takeBreak = createBreaks();
    vi.advanceTimersByTime(3);
    await takeBreak();
    expect(frame).not.toHaveBeenCalled();
});

it('waits for the next frame after using its time', async () => {
    const takeBreak = createBreaks();
    vi.advanceTimersByTime(20);
    const done = vi.fn();
    const wait = takeBreak().then(done);
    await Promise.resolve();
    expect(done).not.toHaveBeenCalled();
    frame.mock.calls[0][0]();
    await wait;
    expect(done).toHaveBeenCalled();
});

it('goes on in a hidden tab, which draws no frames', async () => {
    const takeBreak = createBreaks();
    vi.advanceTimersByTime(20);
    const wait = takeBreak();
    await vi.advanceTimersByTimeAsync(100);
    await expect(wait).resolves.toBeUndefined();
});
