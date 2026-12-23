import type { Bindings } from '../env';

/** The branded 404 page (public/404.html) with a real 404 status. */
export async function notFoundPage(env: Bindings, requestUrl: string): Promise<Response> {
  // The assets server drops ".html", so the page lives at /404.
  const page = await env.ASSETS.fetch(new URL('/404', requestUrl));
  return new Response(page.body, {
    status: 404,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
  });
}
