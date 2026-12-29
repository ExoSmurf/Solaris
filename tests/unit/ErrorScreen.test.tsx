/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ErrorScreen } from '../../src/ui/error/ErrorScreen.tsx';

afterEach(cleanup);

describe('ErrorScreen', () => {
    it.each([
        ['webgl', 'needs WebGL'],
        ['load', 'did not load'],
    ] as const)('explains only the %s problem', (reason, text) => {
        const { container } = render(<ErrorScreen reason={reason} />);
        const shown = ['needs WebGL', 'did not load'].filter((part) => container.textContent!.includes(part));
        expect(shown).toEqual([text]);
        expect(screen.getByRole('button', { name: 'Reload' }).id).toBe('errorRetry');
        expect(screen.getByRole('link').getAttribute('href')).toBe('mobile.html');
    });
});
