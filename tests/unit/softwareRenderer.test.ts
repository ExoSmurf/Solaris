import { describe, expect, it } from 'vitest';
import { isSoftwareRendererName, isSoftwareRendering } from '../../src/scene/softwareRenderer.ts';

describe('isSoftwareRendererName', () => {
    it.each([
        ['ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)'],
        ['Mesa Intel(R) Iris(R) Xe Graphics (TGL GT2)'],
        ['ANGLE (AMD, AMD Radeon RX 5700 XT Direct3D11 vs_5_0 ps_5_0, D3D11)'],
        ['AMD Radeon Pro 5300M OpenGL Engine'],
        ['ANGLE (NVIDIA Corporation, NVIDIA GeForce RTX 2060/PCIe/SSE2, OpenGL ES 3.2)'],
        ['ANGLE (Apple, Apple M2, OpenGL 4.1)'],
        ['Apple GPU'],
        ['Mesa DRI Intel(R) HD Graphics 620 (Kaby Lake GT2)'],
        ['Mesa/X.org, AMD Radeon RX 580 (POLARIS10)'],
        ['Mozilla'],
        ['WebKit WebGL'],
        [''],
    ])('treats %s as hardware', (name) => {
        expect(isSoftwareRendererName(name)).toBe(false);
    });

    it.each([
        ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)'],
        ['Google SwiftShader'],
        ['llvmpipe (LLVM 15.0.7, 256 bits)'],
        ['ANGLE (Mesa, llvmpipe (LLVM 14.0.0, 128 bits), OpenGL 4.5)'],
        ['softpipe'],
        ['ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)'],
        ['Microsoft Basic Render Driver'],
        ['Apple Software Renderer'],
    ])('recognises %s as software', (name) => {
        expect(isSoftwareRendererName(name)).toBe(true);
    });

    it('does not guess when the name is missing', () => {
        expect(isSoftwareRendererName(null)).toBe(false);
        expect(isSoftwareRendererName(undefined)).toBe(false);
    });

    it('reads the renderer name from the WebGL context, and treats a missing extension as hardware', () => {
        const contextWith = (extension: unknown, renderer: unknown) => ({
            getExtension: () => extension,
            getParameter: () => renderer,
        }) as unknown as WebGLRenderingContext;
        expect(isSoftwareRendering(contextWith(null, 'Google SwiftShader'))).toBe(false);
        expect(isSoftwareRendering(contextWith({ UNMASKED_RENDERER_WEBGL: 1 }, 'Google SwiftShader'))).toBe(true);
        expect(isSoftwareRendering(contextWith({ UNMASKED_RENDERER_WEBGL: 1 }, null))).toBe(false);
        expect(isSoftwareRendering(contextWith({ UNMASKED_RENDERER_WEBGL: 1 }, 'ANGLE (NVIDIA GeForce RTX 2060)'))).toBe(false);
    });
});
