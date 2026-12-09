// Banners dos GCs: lê a pasta "GC" do Google Drive com uma conta de serviço (só leitura).
// Os banners continuam só no Drive; aqui nada é guardado, só uma cópia em cache por alguns minutos.
//
// Segredo necessário (Cloudflare → Workers → gc-missao-angelim → Configurações → Variáveis e segredos):
//   GOOGLE_SA_KEY = o conteúdo inteiro do arquivo .json da conta de serviço
// A pasta "GC" do Drive precisa estar compartilhada com o e-mail da conta de serviço (Leitor).
//
//   GET /api/banners            → lista dos GCs com os banners mais novos de Feed e Stories
//   GET /api/banner/<id>        → a imagem (prévia)
//   GET /api/banner/<id>?dl=1   → a imagem como download

const DRIVE = 'https://www.googleapis.com/drive/v3';
const PASTA = "mimeType = 'application/vnd.google-apps.folder'";
const LISTA_TTL = 600;       // a lista fica 10 min em cache
const IMG_TTL = 86400;       // a imagem fica 1 dia em cache (a chave muda quando o arquivo muda)
const CACHE_V = 'v4';

let tokenMem = null;

function json(obj, status = 200, extra = {}) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra } });
}

// ---------- Google: token da conta de serviço (JWT assinado com RS256) ----------
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64urlTxt = (s) => b64url(new TextEncoder().encode(s));

async function tokenGoogle(env) {
  const agora = Math.floor(Date.now() / 1000);
  if (tokenMem && tokenMem.exp - 120 > agora) return tokenMem.t;
  let sa;
  try { sa = JSON.parse(env.GOOGLE_SA_KEY); } catch (e) { throw new Erro('config', 'O segredo GOOGLE_SA_KEY não é um JSON válido.'); }
  const pem = String(sa.private_key || '').replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const chave = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const aud = sa.token_uri || 'https://oauth2.googleapis.com/token';
  const corpo = b64urlTxt(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) + '.' + b64urlTxt(JSON.stringify({
    iss: sa.client_email, scope: 'https://www.googleapis.com/auth/drive.readonly', aud, iat: agora, exp: agora + 3600,
  }));
  const assinatura = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', chave, new TextEncoder().encode(corpo));
  const r = await fetch(aud, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + corpo + '.' + b64url(assinatura),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.access_token) throw new Erro('google', 'O Google recusou a conta de serviço: ' + (d.error_description || d.error || r.status));
  tokenMem = { t: d.access_token, exp: agora + (d.expires_in || 3600) };
  return tokenMem.t;
}

class Erro extends Error { constructor(code, msg) { super(msg); this.code = code; } }

async function listar(env, q) {
  const tk = await tokenGoogle(env);
  let todos = [], page = '';
  for (let volta = 0; volta < 10; volta++) {
    const u = new URL((env.DRIVE_API || DRIVE) + '/files');
    u.searchParams.set('q', q + ' and trashed = false');
    u.searchParams.set('fields', 'nextPageToken, files(id, name, parents, mimeType, modifiedTime, size)');
    u.searchParams.set('pageSize', '1000');
    u.searchParams.set('supportsAllDrives', 'true');
    u.searchParams.set('includeItemsFromAllDrives', 'true');
    if (page) u.searchParams.set('pageToken', page);
    const r = await fetch(u, { headers: { Authorization: 'Bearer ' + tk } });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Erro('google', 'O Drive recusou a busca: ' + ((d.error && d.error.message) || r.status));
    todos = todos.concat(d.files || []);
    if (!d.nextPageToken) break;
    page = d.nextPageToken;
  }
  return todos;
}
async function filhos(env, ids, filtro) {
  const lotes = [];
  for (let i = 0; i < ids.length; i += 30) lotes.push(ids.slice(i, i + 30));
  const rs = await Promise.all(lotes.map((l) => listar(env, '(' + l.map((id) => `'${id}' in parents`).join(' or ') + ') and ' + filtro)));
  return rs.flat();
}

// ---------- montar a lista ----------
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const rom = (s) => norm(s).replace(/(\d)$/, (d) => ({ 1: 'i', 2: 'ii', 3: 'iii', 4: 'iv' }[d] || d));
// chave que ignora acento, ordem das palavras e o "I" final ("Reis Veloso Kids II" = "Reis Veloso II Kids"; "Planalto" = "Planalto I")
const chave = (s) => String(s || '').replace(/^\s*GC\s+/i, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/\b([1-4])\b/g, (d) => ({ 1: 'i', 2: 'ii', 3: 'iii', 4: 'iv' }[d])).split(/[^a-z0-9]+/).filter(Boolean).sort().join(' ');
const semI = (k) => k.split(' ').filter((w) => w !== 'i').join(' ');

// ---------- dados dos GCs: planilha "Dados dos GCs (site)" dentro da pasta GC ----------
// Colunas: GC | Supervisão | Líder | Dia | Horário | Bairro. Sem a planilha, usa public/data/gcs-info.json.
const DIAS = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
function csv(txt) {
  const linhas = []; let linha = [], campo = '', aspas = false;
  for (let i = 0; i < txt.length; i++) {
    const c = txt[i];
    if (aspas) { if (c === '"' && txt[i + 1] === '"') { campo += '"'; i++; } else if (c === '"') aspas = false; else campo += c; }
    else if (c === '"') aspas = true;
    else if (c === ',') { linha.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && txt[i + 1] === '\n') i++; linha.push(campo); linhas.push(linha); linha = []; campo = ''; }
    else campo += c;
  }
  if (campo || linha.length) { linha.push(campo); linhas.push(linha); }
  return linhas;
}
// ---------- dados dos GCs: banco do painel (Supabase) ----------
async function dadosDoBanco(env) {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return null;
  const r = await fetch(env.SUPABASE_URL + '/rest/v1/rpc/gc_publico', {
    method: 'POST', headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + env.SUPABASE_ANON_KEY, 'Content-Type': 'application/json' }, body: '{}',
  });
  if (!r.ok) return null;
  const rows = await r.json();
  return rows.map((g) => ({ nome: g.nome, sup: g.supervisao, dia: g.dia, hora: g.horario || '', bairro: g.bairro || '', lider: g.lider || '', pasta: g.pasta_drive || null }));
}
export async function limparCache(origem) {
  await caches.default.delete(new Request(origem + '/__cache/' + CACHE_V + '/drive'));
}

async function dadosDaPlanilha(env, raiz) {
  const pl = (await listar(env, `'${raiz}' in parents and mimeType = 'application/vnd.google-apps.spreadsheet' and name contains 'Dados dos GCs'`))[0];
  if (!pl) return null;
  const tk = await tokenGoogle(env);
  const r = await fetch((env.DRIVE_API || DRIVE) + '/files/' + pl.id + '/export?mimeType=text/csv', { headers: { Authorization: 'Bearer ' + tk } });
  if (!r.ok) return null;
  const [cab, ...linhas] = csv(await r.text());
  const col = (nome) => cab.findIndex((c) => norm(c).startsWith(nome));
  const iG = col('gc'), iS = col('supervis'), iL = col('lider'), iD = col('dia'), iH = col('hor'), iB = col('bairro');
  if (iG < 0) return null;
  const v = (l, i) => (i >= 0 && l[i] != null ? String(l[i]).trim() : '');
  return linhas.filter((l) => v(l, iG)).map((l) => {
    const d = DIAS.findIndex((x) => norm(v(l, iD)).startsWith(x.slice(0, 3)));
    const h = v(l, iH).match(/(\d{1,2})\s*[:hH]\s*(\d{2})?/);
    return {
      nome: v(l, iG).replace(/^GC\s+/i, ''), sup: v(l, iS).toUpperCase(), lider: v(l, iL), bairro: v(l, iB),
      dia: d >= 0 ? d : null, hora: h ? h[1].padStart(2, '0') + ':' + (h[2] || '00') : '', pasta: null,
    };
  });
}

// Dados dos GCs (nome, supervisão, dia, horário, bairro, líder): vêm SEMPRE na hora do banco do painel,
// para a busca ficar igual ao painel. Só a varredura do Drive (pastas e banners) fica em cache.
async function dadosDosGCs(env, origem, raiz) {
  let doBanco = null;
  try { doBanco = await dadosDoBanco(env); } catch (e) { console.error('supabase', e); }
  if (doBanco && doBanco.length) return { gcs: doBanco, banco: true };
  const info = await env.ASSETS.fetch(new Request(origem + '/data/gcs-info.json')).then((r) => r.json());
  try { const pl = await dadosDaPlanilha(env, raiz); if (pl && pl.length) return { gcs: pl, banco: false }; } catch (e) { console.error('planilha', e); }
  return { gcs: info.gcs, banco: false };
}

async function varrerDrive(env, raiz) {
  const naRaiz = await listar(env, `'${raiz}' in parents and ${PASTA}`);
  // pastas das supervisões: "GC's BLUE", "GC's SUPERVISÃO BLUE"... (o ARQUIVADOS fica de fora)
  const CORES = ['BLUE', 'GREEN', 'RED', 'YELLOW'];
  const sups = naRaiz.filter((p) => !/ARQUIV/i.test(p.name) && (/SUPERVIS/i.test(p.name) || CORES.includes(p.name.trim().split(/\s+/).pop().toUpperCase())));
  if (!sups.length) {
    // diagnóstico: o robô consegue abrir a pasta GC? o que ele vê dentro dela?
    const tk = await tokenGoogle(env);
    const r = await fetch((env.DRIVE_API || DRIVE) + '/files/' + raiz + '?fields=id,name&supportsAllDrives=true', { headers: { Authorization: 'Bearer ' + tk } });
    const pasta = await r.json().catch(() => ({}));
    const quem = (() => { try { return JSON.parse(env.GOOGLE_SA_KEY).client_email; } catch (e) { return '?'; } })();
    throw new Erro('google', 'A conta de serviço não encontrou as pastas de supervisão. Robô: ' + quem
      + ' · abre a pasta GC: ' + (r.ok ? 'sim (' + pasta.name + ')' : 'não (' + r.status + ')')
      + ' · pastas que ele vê dentro dela: ' + (naRaiz.map((p) => p.name).join(', ') || 'nenhuma'));
  }
  const supDe = Object.fromEntries(sups.map((s) => [s.id, s.name.trim().split(/\s+/).pop().toUpperCase()]));
  const pastas = await filhos(env, sups.map((s) => s.id), PASTA);
  const imgs = await filhos(env, pastas.map((p) => p.id), "mimeType contains 'image/'");
  return pastas.map((p) => {
    const arqs = imgs.filter((i) => (i.parents || []).includes(p.id));
    const pega = (re) => {
      const a = arqs.filter((i) => re.test(i.name.toUpperCase())).sort((x, y) => String(y.modifiedTime).localeCompare(String(x.modifiedTime)))[0];
      return a ? { id: a.id, nome: a.name, tam: +a.size || 0, mod: a.modifiedTime } : null;
    };
    return { id: p.id, nome: p.name.replace(/^\s*GC\s+/i, '').trim(), sup: supDe[(p.parents || [])[0]] || '', feed: pega(/FEED/), st: pega(/STOR|\bST\b|-ST\./) };
  });
}

function juntar(dados, pastas) {
  const lista = dados.gcs;
  const porNome = {};
  for (const p of pastas) {
    const kp = chave(p.nome);
    const i = lista.find((x) => x.pasta && x.pasta === p.id) || lista.find((x) => chave(x.nome) === kp)
      || lista.find((x) => semI(chave(x.nome)) === semI(kp)) || lista.find((x) => norm(x.nome) === norm(p.nome)) || null;
    if (!i && dados.banco) continue; // com o banco do painel: pasta sem GC ativo cadastrado fica de fora
    i && (i._achou = true);
    const g = {
      nome: i ? i.nome : p.nome, sup: (dados.banco && i && i.sup) || p.sup || (i && i.sup) || '', dia: i ? i.dia ?? null : null, hora: i ? i.hora || '' : '',
      bairro: i ? i.bairro || '' : '', lider: i ? i.lider || '' : '', feed: p.feed, st: p.st,
    };
    const novo = [g.feed, g.st].filter(Boolean).map((f) => f.mod).sort().pop() || '';
    const k = semI(chave(g.nome));
    // pasta repetida com o mesmo nome: fica a de banner mais novo
    if (!porNome[k] || novo > porNome[k]._novo) porNome[k] = Object.assign(g, { _novo: novo });
  }
  // GC cadastrado que ainda não tem pasta/banner no Drive: aparece sem banner
  for (const i of lista) {
    const k = semI(chave(i.nome));
    if (!porNome[k]) porNome[k] = { nome: i.nome, sup: i.sup, dia: i.dia ?? null, hora: i.hora || '', bairro: i.bairro || '', lider: i.lider || '', feed: null, st: null };
  }
  const gcs = Object.values(porNome).map(({ _novo, ...g }) => g).sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
  return { atualizado: new Date().toISOString(), gcs };
}

async function catalogo(env, ctx, origem, forcar) {
  const info = await env.ASSETS.fetch(new Request(origem + '/data/gcs-info.json')).then((r) => r.json());
  const raiz = env.GC_PASTA_RAIZ || info.raiz;
  const cache = caches.default;
  const k = new Request(origem + '/__cache/' + CACHE_V + '/drive');
  const [dados, pastas] = await Promise.all([
    dadosDosGCs(env, origem, raiz),
    (async () => {
      if (!forcar) { const hit = await cache.match(k); if (hit) return hit.json(); }
      const v = await varrerDrive(env, raiz);
      ctx.waitUntil(cache.put(k, new Response(JSON.stringify(v), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=' + LISTA_TTL } })));
      return v;
    })(),
  ]);
  return juntar(dados, pastas);
}

// ---------- rotas ----------
export async function rotaBanners(request, env, ctx) {
  const url = new URL(request.url);
  if (request.method !== 'GET' && request.method !== 'HEAD') return json({ erro: 'método' }, 405);
  if (!env.GOOGLE_SA_KEY) {
    // mostra só os NOMES das variáveis que o site enxerga (nunca os valores), para achar o problema
    const nomes = Object.keys(env).filter((k) => k !== 'ASSETS');
    return json({ erro: 'config', mensagem: 'Falta configurar a conta de serviço do Google (segredo GOOGLE_SA_KEY).', variaveis_que_o_site_ve: nomes, tem_a_chave_com_valor_vazio: 'GOOGLE_SA_KEY' in env }, 503);
  }
  try {
    if (url.pathname === '/api/banners') {
      const cat = await catalogo(env, ctx, url.origin, false);
      return json(cat, 200, { 'Cache-Control': 'no-store' });
    }
    const m = url.pathname.match(/^\/api\/banner\/([\w-]{10,})$/);
    if (!m) return json({ erro: 'rota' }, 404);
    // só entrega arquivos que estão na lista dos GCs (nada fora das pastas das supervisões)
    let cat = await catalogo(env, ctx, url.origin, false);
    const achar = (c) => { for (const g of c.gcs) for (const t of ['feed', 'st']) if (g[t] && g[t].id === m[1]) return { g, f: g[t], t }; return null; };
    let a = achar(cat);
    if (!a) { cat = await catalogo(env, ctx, url.origin, true); a = achar(cat); }
    if (!a) return json({ erro: 'arquivo' }, 404);

    const cache = caches.default;
    const chave = new Request(url.origin + '/__cache/' + CACHE_V + '/img/' + a.f.id + '/' + encodeURIComponent(a.f.mod));
    let img = await cache.match(chave);
    if (!img) {
      const tk = await tokenGoogle(env);
      const r = await fetch((env.DRIVE_API || DRIVE) + '/files/' + a.f.id + '?alt=media&supportsAllDrives=true', { headers: { Authorization: 'Bearer ' + tk } });
      if (!r.ok) return json({ erro: 'google', mensagem: 'O Drive não entregou o arquivo (' + r.status + ').' }, 502);
      img = new Response(r.body, { headers: { 'Content-Type': r.headers.get('Content-Type') || 'image/png', 'Cache-Control': 'public, max-age=' + IMG_TTL } });
      ctx.waitUntil(cache.put(chave, img.clone()));
    }
    const h = new Headers(img.headers);
    h.set('Cache-Control', 'public, max-age=' + IMG_TTL);
    if (url.searchParams.get('dl')) {
      const ext = (a.f.nome.match(/\.\w+$/) || ['.png'])[0].toLowerCase();
      const arquivo = 'GC-' + a.g.nome.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + (a.t === 'feed' ? 'FEED' : 'STORIES') + ext;
      h.set('Content-Disposition', 'attachment; filename="' + arquivo + '"');
    }
    return new Response(img.body, { headers: h });
  } catch (e) {
    console.error(e);
    return json({ erro: e.code || 'erro', mensagem: e.message || 'Erro inesperado.' }, e.code === 'config' ? 503 : 502);
  }
}
