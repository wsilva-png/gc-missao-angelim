# GCs · Missão Angelim

Página pública para encontrar o Grupo de Crescimento (GC) mais perto: a pessoa digita o CEP
(ou usa a localização) e vê no mapa os GCs do campus, do mais perto ao mais longe.

Endereço: **gc.missaoangelim.app**

- `/` — escolhe o campus, ou detecta pelo CEP / localização
- `/parnaiba`, `/piripiri` — mapa já centralizado na cidade
- `/parnaiba?cep=64200000` — link que já abre com a busca feita

## Estrutura
- `public/` — o site publicado pelo Cloudflare (index.html, config.js, ícones, manifest, cabeçalhos).
- `public/config.js` — campus (centro do mapa, faixa de CEP) e chave pública do Supabase. Supabase vazio = GCs de exemplo.
- `public/data/gcs-exemplo.json` — GCs de exemplo em Parnaíba (nomes, números e locais fictícios).
- `public/vendor/leaflet/` — Leaflet 1.9.4 (mapa), servido pelo próprio site.
- `src/worker.js` — só ajusta título e prévia de link (WhatsApp) por campus.
- `supabase/schema.sql` — tabelas `gc_*` e regras de acesso.

## Como funciona
1. **CEP → endereço:** ViaCEP. O campus é detectado pela cidade do CEP (ou pela faixa de CEP no `config.js`).
2. **Endereço → ponto no mapa:** Nominatim (OpenStreetMap), primeiro pela rua, depois pelo bairro.
   Se não achar, usa a região de um GC do mesmo bairro ou o centro da cidade.
3. **Distância:** em linha reta, do ponto da pessoa até a região do GC.
4. **Quero participar:** abre o WhatsApp do líder com uma mensagem pronta.

A localização da pessoa fica só no navegador; nada é salvo.

## Privacidade dos líderes
- O banco **não tem coluna de endereço**. Cada GC guarda só uma referência próxima
  (praça, esquina, igreja do bairro), e o banco arredonda para 3 casas decimais (~100 m).
- O mapa desenha um círculo de ~350 m em volta dessa referência, nunca um ponto na casa.
- O endereço exato é combinado com o líder pelo WhatsApp.

## Publicação
Igual à escala: Cloudflare Workers com arquivos estáticos, ligado a este repositório.
- Configuração em `wrangler.jsonc` (publica a pasta `public`; já declara o domínio `gc.missaoangelim.app`)
- Comando de build: (vazio)
- Comando de implantação: `npx wrangler deploy`
- Testar no computador: `npx wrangler dev`

## Banco (Supabase)
Plano grátis já tem 2 projetos (Criativo e Recepção), então as tabelas ficam **no projeto do Criativo**,
todas com prefixo `gc_`. Não se misturam com a escala: as regras da escala dependem do cadastro em
`people`, então um responsável de GC que entra no mesmo projeto não vê nada da escala.

1. No Supabase do Criativo, SQL Editor → rode `supabase/schema.sql`.
2. Cadastre os GCs em `gc_grupos` (Table Editor). `lider_whatsapp` só com números: `5586999999999`.
3. Em `public/config.js`, preencha `supabaseUrl` e `supabaseAnonKey` (os mesmos da escala do Criativo).

## Próximos passos
- Área do responsável por campus: login e cadastro/edição só dos GCs do seu campus
  (as regras em `gc_responsaveis` já estão no `schema.sql`).
- Ao cadastrar, escolher a referência no mapa (arrastando o ponto), em vez de digitar coordenadas.
- GCs de Piripiri.
