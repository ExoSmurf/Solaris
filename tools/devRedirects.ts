import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

/**
 * Makes the short addresses from `public/_redirects` work on the development server too. On the site Netlify does it.
 * Rules with `:name` are left out, because here every address without a file already opens the main page.
 */
export function devRedirects(): Plugin {
    return {
        name: 'dev-redirects',
        apply: 'serve',
        configureServer(server) {
            server.middlewares.use((request, response, next) => {
                const [path] = request.url!.split('?');
                const rule = readFileSync('public/_redirects', 'utf8').split('\n').map((line) => line.split(' ')).find(([from]) => from === path);
                if (!rule) {
                    next();
                    return;
                }
                response.writeHead(302, { Location: rule[1] }).end();
            });
        },
    };
}
