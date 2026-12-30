import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { seo } from './tools/seo.ts';

export default defineConfig(({ command }) => ({
    base: '/',
    plugins: [react(), seo()],
    esbuild: command === 'build'
        ? { pure: ['console.log', 'console.info', 'console.debug'], legalComments: 'none' }
        : {},
    css: {
        transformer: 'lightningcss',
        lightningcss: {
            targets: { chrome: 111 << 16, firefox: 113 << 16, safari: (16 << 16) | (4 << 8) },
        },
    },
    build: {
        target: 'es2022',
        cssMinify: 'lightningcss',
        chunkSizeWarningLimit: 650,
        rollupOptions: {
            input: {
                main: fileURLToPath(new URL('./index.html', import.meta.url)),
                notFound: fileURLToPath(new URL('./404.html', import.meta.url)),
                mobile: fileURLToPath(new URL('./mobile.html', import.meta.url)),
            },
            output: {
                manualChunks(id) {
                    if (id.includes('node_modules/three')) return 'vendor-three';
                },
            },
        },
    },
}));
