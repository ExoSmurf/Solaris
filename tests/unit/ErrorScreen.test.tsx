/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorScreen } from '../../src/ui/error/ErrorScreen.tsx';

afterEach(() => {
    cleanup();
    document.body.innerHTML = '';
});

describe('ErrorScreen', () => {
    it.each([
        ['webgl', 'needs WebGL'],
        ['load', 'did not load'],
        ['autoplay', 'blocked the intro video'],
    ] as const)('explains only the %s problem', (reason, text) => {
        const { container } = render(<ErrorScreen reason={reason} onClose={() => {}} />);
        const shown = ['needs WebGL', 'did not load', 'blocked the intro video'].filter((part) => container.textContent!.includes(part));
        expect(shown).toEqual([text]);
        expect(screen.getByRole('button', { name: 'Reload' }).id).toBe('errorRetry');
        expect(screen.getByRole('link').getAttribute('href')).toBe('mobile.html');
        expect(screen.queryAllByRole('button', { name: 'Start anyway' })).toHaveLength(reason === 'autoplay' ? 1 : 0);
    });

    it('closes after the video starts, and stays when it is still blocked', async () => {
        const video = document.createElement('video');
        video.id = 'loading';
        const play = vi.spyOn(video, 'play').mockRejectedValueOnce(new Error('blocked')).mockResolvedValueOnce();
        document.body.append(video);
        const onClose = vi.fn();
        render(<ErrorScreen reason="autoplay" onClose={onClose} />);
        fireEvent.click(screen.getByRole('button', { name: 'Start anyway' }));
        await Promise.resolve();
        expect(onClose).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: 'Start anyway' }));
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(play).toHaveBeenCalledTimes(2);
    });
});
