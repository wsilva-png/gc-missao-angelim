// Ajusta o título e a prévia de link (WhatsApp, etc.) para cada campus.
// O app em si continua sendo os arquivos de ./public; este código só reescreve o HTML.
const CAMPUS = {
  parnaiba: 'Parnaíba',
  piripiri: 'Piripiri',
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const id = url.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
    const nome = CAMPUS[id];

    let r = await env.ASSETS.fetch(request);
    if (r.status === 404 && request.method === 'GET') r = await env.ASSETS.fetch(new Request(new URL('/', url), request));
    if (!(r.headers.get('Content-Type') || '').includes('text/html')) return r;

    const titulo = nome ? `GCs em ${nome} · Missão Angelim` : 'GCs · Missão Angelim';
    const desc = nome
      ? `Encontre o Grupo de Crescimento da Missão Angelim mais perto de você em ${nome}.`
      : 'Encontre o Grupo de Crescimento da Missão Angelim mais perto de você.';
    const img = `${url.origin}/icons/icon-512.png`;
    const og = `<meta property="og:type" content="website"><meta property="og:site_name" content="Missão Angelim">`
      + `<meta property="og:title" content="${titulo}"><meta property="og:description" content="${desc}">`
      + `<meta property="og:image" content="${img}"><meta property="og:url" content="${url.origin}${url.pathname}">`
      + `<meta name="description" content="${desc}"><meta name="twitter:card" content="summary">`;
    return new HTMLRewriter()
      .on('title', { element(e) { e.setInnerContent(titulo); } })
      .on('head', { element(e) { e.append(og, { html: true }); } })
      .transform(r);
  },
};
