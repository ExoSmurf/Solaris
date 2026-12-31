/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorScreen } from '../../src/ui/entry/ErrorScreen.tsx';

afterEach(cleanup);

describe('ErrorScreen', () => {
    it.each([
        ['webgl', 'needs WebGL'],
        ['load', 'did not load'],
        ['crash', 'Something broke'],
    ] as const)('explains only the %s problem', (reason, text) => {
        const { container } = render(<ErrorScreen reason={reason} />);
        const shown = ['needs WebGL', 'did not load', 'Something broke'].filter((part) => container.textContent!.includes(part));
        expect(shown).toEqual([text]);
        expect(screen.getByRole('button', { name: 'Reload' }).id).toBe('errorRetry');
        expect(screen.getByRole('link').getAttribute('href')).toBe('/mobile.html');
    });

    it('gives the steps for Firefox only in Firefox', () => {
        const agent = vi.spyOn(navigator, 'userAgent', 'get');
        for (const [browser, isFirefox] of [['Mozilla/5.0 Firefox/140.0', true], ['Mozilla/5.0 Chrome/140.0', false]] as const) {
            agent.mockReturnValue(browser);
            const { container, unmount } = render(<ErrorScreen reason="webgl" />);
            expect(container.textContent!.includes('Firefox')).toBe(isFirefox);
            unmount();
        }
        agent.mockRestore();
    });
});
