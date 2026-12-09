// gc.missaoangelim.app — por enquanto só a busca de banners dos GCs.
// A página é public/index.html; /api/* lê os banners do Google Drive (ver src/banners.js).
// Aqui também entram o título e a prévia de link (WhatsApp, etc.).
import { rotaBanners } from './banners.js';
import { rotaPainel } from './painel.js';

const TITULO = 'Banners dos GCs · Missão Angelim';
const DESC = 'Encontre o seu Grupo de Crescimento e baixe os banners de divulgação.';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) return Response.redirect(url.origin + '/painel/', 302);
    if (url.pathname.startsWith('/api/painel/')) return rotaPainel(request, env, ctx);
    if (url.pathname.startsWith('/api/')) return rotaBanners(request, env, ctx);

    let r = await env.ASSETS.fetch(request);
    if (r.status === 404 && request.method === 'GET') r = await env.ASSETS.fetch(new Request(new URL('/', url), request));
    if (!(r.headers.get('Content-Type') || '').includes('text/html')) return r;

    const img = `${url.origin}/icons/icon-512.png`;
    const og = `<meta property="og:type" content="website"><meta property="og:site_name" content="Missão Angelim">`
      + `<meta property="og:title" content="${TITULO}"><meta property="og:description" content="${DESC}">`
      + `<meta property="og:image" content="${img}"><meta property="og:url" content="${url.origin}/">`
      + `<meta name="description" content="${DESC}"><meta name="twitter:card" content="summary">`;
    return new HTMLRewriter()
      .on('title', { element(e) { e.setInnerContent(TITULO); } })
      .on('head', { element(e) { e.append(og, { html: true }); } })
      .transform(r);
  },
};
