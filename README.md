# GCs · Missão Angelim

Endereço: **gc.missaoangelim.app**

Por enquanto o site é só a **busca de banners dos GCs**: o líder pesquisa o GC pelo nome, pelo líder
ou pela supervisão e baixa os banners de Feed e Stories. O mapa (GC mais perto pelo CEP) está guardado
na pasta `mapa/` para voltar depois.

## Como funciona
- Os banners ficam **só no Google Drive**, na pasta "GC" (uma pasta por supervisão, uma pasta por GC).
  O site não guarda nada: lê o Drive com uma **conta de serviço** do Google (um usuário-robô só leitor).
- A lista fica em cache por 10 minutos e cada imagem por 1 dia (a cópia muda quando o arquivo muda).
  Banner novo ou trocado no Drive aparece no site em até ~10 minutos.
- Em cada pasta de GC, vale o arquivo mais novo com `FEED` no nome e o mais novo com `STORIES` (ou `ST`).
- Pastas repetidas com o mesmo nome: aparece a de banner mais novo. A pasta "ARQUIVADOS" fica de fora.
- O site só entrega imagens que estão nas pastas das supervisões.

### Dados dos GCs
Planilha **"Dados dos GCs (site)"** dentro da pasta GC do Drive: GC | Supervisão | Líder | Dia | Horário | Bairro.
Mudou o líder? Atualiza a planilha e o site acompanha em até ~10 minutos.
**Sem endereço e sem telefone.** O nome do GC precisa bater com o nome da pasta no Drive (sem o "GC ").
GC da planilha sem pasta no Drive aparece como "sem banner ainda".
Se a planilha não for encontrada, o site usa `public/data/gcs-info.json` como reserva.

### Busca
- Aba **Nome ou líder**: a partir de 3 letras, até 5 resultados (aceita erro de digitação e falta de acento).
- Aba **Supervisão**: Blue, Green, Red, Yellow.

## Estrutura
- `public/index.html` — a página.
- `public/data/gcs-info.json` — dados dos GCs (acima).
- `src/worker.js` — título/prévia de link e as rotas `/api/*`.
- `src/banners.js` — lê o Drive: `GET /api/banners` (lista) e `GET /api/banner/<id>` (imagem; `?dl=1` baixa).
- `mapa/` — protótipo do mapa, fora do site por enquanto (ver `mapa/LEIA.md`).
- `supabase/schema.sql` — tabelas do mapa (para depois).

## Configuração (uma vez)
1. **Conta de serviço do Google**: no Google Cloud, crie um projeto, ative a **Google Drive API** e crie
   uma conta de serviço com uma chave **JSON** (grátis, sem cartão).
2. **Compartilhe a pasta "GC"** do Drive com o e-mail da conta de serviço como **Leitor**.
3. **Cloudflare** → Workers → `gc-missao-angelim` → Configurações → Variáveis e segredos →
   adicione o segredo `GOOGLE_SA_KEY` com o conteúdo inteiro do arquivo JSON.
4. Publicação igual à escala: Cloudflare Workers ligado a este repositório.
   - Comando de build: (vazio) · Implantação: `npx wrangler deploy`
   - O domínio `gc.missaoangelim.app` já está declarado no `wrangler.jsonc`.

## Testar no computador
Crie `.dev.vars` (não vai para o GitHub) com `GOOGLE_SA_KEY='{...json...}'` e rode `npx wrangler dev`.
