import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { agentPagesPlugin } from './tools/agentPages.ts';
import { seo } from './tools/seo.ts';
import { devRedirects } from './tools/devRedirects.ts';
import { devWorldPicture } from './tools/devWorldPicture.ts';

export default defineConfig(({ command }) => ({
    base: '/',
    plugins: [devRedirects(), devWorldPicture(), react(), seo(), agentPagesPlugin()],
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
                teapot: fileURLToPath(new URL('./teapot.html', import.meta.url)),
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
