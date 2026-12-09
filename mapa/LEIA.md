# Mapa dos GCs (guardado para depois)

O protótipo do mapa (busca por CEP, GC mais perto) saiu do site por enquanto: hoje o
gc.missaoangelim.app mostra só a busca de banners.

Para voltar com o mapa: mova `index.html`, `config.js` e `vendor/` de volta para `public/`
(e `gcs-exemplo.json` para `public/data/`), leve a busca de banners para `public/banners/index.html`
e recoloque as rotas `/parnaiba` e `/piripiri` no `src/worker.js`.
