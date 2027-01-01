/** @vitest-environment jsdom */
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useReferences } from '../../src/hooks/useReferences.ts';
import { rendersOf } from '../../src/lib/renders.ts';

const earth = rendersOf('earth');

afterEach(() => {
    cleanup();
    localStorage.clear();
});

describe('useReferences', () => {
    it('adds and takes away with the same button, and stops at three', () => {
        const { result } = renderHook(useReferences);
        for (const render of earth.slice(0, 4)) act(() => result.current.toggleReference(render));
        expect(result.current.references).toEqual(earth.slice(0, 3));
        act(() => result.current.toggleReference({ ...earth[1] }));
        expect(result.current.references).toEqual([earth[0], earth[2]]);
        act(() => result.current.removeReference(earth[0]));
        expect(result.current.references).toEqual([earth[2]]);
    });

    it('remembers them for the next visit, without renders that are gone', () => {
        const first = renderHook(useReferences);
        act(() => first.result.current.toggleReference(earth[5]));
        first.unmount();
        expect(renderHook(useReferences).result.current.references).toEqual([earth[5]]);
        localStorage.setItem('solaris-references', `earth/gone nowhere/else ${earth[2].address}`);
        cleanup();
        expect(renderHook(useReferences).result.current.references).toEqual([earth[2]]);
    });
});
