import type { Plugin } from 'vite';

/**
 * Draws pictures of cooked worlds on the development server. On the site a Netlify function does it.
 */
export function devWorldPicture(): Plugin {
    return {
        name: 'dev-world-picture',
        apply: 'serve',
        configureServer(server) {
            server.middlewares.use(async (request, response, next) => {
                if (!/^\/world\/[\w-]+\/picture\.png$/.test(request.url!)) {
                    next();
                    return;
                }
                try {
                    const { default: worldPicture } = await server.ssrLoadModule('/netlify/functions/world-picture.ts');
                    const answer: Response = await worldPicture(new Request(`http://${request.headers.host}${request.url}`));
                    response.writeHead(answer.status, Object.fromEntries(answer.headers)).end(Buffer.from(await answer.arrayBuffer()));
                } catch (error) {
                    next(error);
                }
            });
        },
    };
}
