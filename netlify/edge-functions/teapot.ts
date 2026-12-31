interface Context {
    next(): Promise<Response>;
}

/**
 * The page of the teapot with the status that a teapot should have. Static files can only be sent with 200.
 */
export default async function teapot(_request: Request, context: Context) {
    const { body, headers } = await context.next();
    return new Response(body, { status: 418, headers });
}

export const config = { path: '/teapot' };
