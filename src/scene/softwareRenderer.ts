const SOFTWARE_NAMES = [/swiftshader/i, /llvmpipe/i, /softpipe/i, /microsoft basic render/i, /\bsoftware\b/i];

/**
 * Whether a renderer name from WebGL means the graphics are drawn on the processor.
 * Missing or masked names count as a graphics card.
 */
export function isSoftwareRendererName(name: string | null | undefined) {
    return typeof name === 'string' && SOFTWARE_NAMES.some((pattern) => pattern.test(name));
}

/**
 * Whether the existing WebGL context draws on the processor (SwiftShader, llvmpipe, Microsoft Basic Render).
 */
export function isSoftwareRendering(context: WebGLRenderingContext | WebGL2RenderingContext) {
    const info = context.getExtension('WEBGL_debug_renderer_info');
    if (!info) return false;
    return isSoftwareRendererName(context.getParameter(info.UNMASKED_RENDERER_WEBGL) as string | null);
}
