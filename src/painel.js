// POST /api/painel/subir — o painel manda os banners (PNG em base64) e o servidor grava no Drive.
//
// Quem grava no Drive é um Apps Script publicado na conta Google dona da pasta GC (ver google/drive-banners.gs):
// assim dá para criar pasta, renomear e arquivar banners antigos, coisa que a conta de serviço não pode.
// Segredos na Cloudflare: DRIVE_SCRIPT_URL (URL do app da Web do Apps Script) e DRIVE_SCRIPT_SEGREDO.
//
// Segurança: o pedido precisa do token de login do Supabase; o banco confere se a pessoa está na equipe
// e se pode mexer naquela supervisão (mesmas regras do painel).
import { limparCache } from './banners.js';

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}
const b64ok = (s) => typeof s === 'string' && s.length > 1000 && s.length < 12_000_000 && /^[A-Za-z0-9+/=]+$/.test(s.slice(0, 200));

export async function rotaPainel(request, env, ctx) {
  const url = new URL(request.url);
  if (request.method !== 'POST') return json({ erro: 'método' }, 405);
  if (url.pathname === '/api/painel/drive') return rotaDrive(request, env, ctx, url);
  if (url.pathname !== '/api/painel/subir') return json({ erro: 'rota' }, 404);
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return json({ erro: 'config', mensagem: 'Falta configurar o Supabase no servidor.' }, 503);
  if (!env.DRIVE_SCRIPT_URL || !env.DRIVE_SCRIPT_SEGREDO) return json({ erro: 'config', mensagem: 'O envio para o Drive ainda não foi ligado (falta o Apps Script). Use "Baixar" por enquanto.' }, 503);

  const token = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return json({ erro: 'login', mensagem: 'Entre de novo no painel.' }, 401);
  let corpo;
  try { corpo = await request.json(); } catch (e) { return json({ erro: 'pedido', mensagem: 'Pedido inválido.' }, 400); }
  if (!/^[0-9a-f-]{36}$/i.test(corpo.id || '') || !b64ok(corpo.feed) || !b64ok(corpo.st)) return json({ erro: 'pedido', mensagem: 'Banners inválidos.' }, 400);

  const sb = (path, init = {}) => fetch(env.SUPABASE_URL + path, {
    ...init, headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  // o GC (com as regras do banco: só quem está na equipe enxerga)
  const rg = await sb('/rest/v1/gc_grupos?id=eq.' + corpo.id + '&select=id,nome,supervisao,pasta_drive');
  if (rg.status === 401) return json({ erro: 'login', mensagem: 'Seu login venceu. Saia e entre de novo.' }, 401);
  const gc = (await rg.json().catch(() => []))[0];
  if (!gc) return json({ erro: 'gc', mensagem: 'GC não encontrado (ou você não tem acesso).' }, 404);
  const rp = await sb('/rest/v1/rpc/gc_pode', { method: 'POST', body: JSON.stringify({ sup: gc.supervisao }) });
  if (!(await rp.json().catch(() => false))) return json({ erro: 'permissao', mensagem: 'Você só pode subir banners da sua supervisão.' }, 403);
  const eu = await sb('/auth/v1/user').then((r) => r.json()).catch(() => ({}));

  // grava no Drive pelo Apps Script
  let d;
  try {
    const r = await fetch(env.DRIVE_SCRIPT_URL, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, redirect: 'follow',
      body: JSON.stringify({ segredo: env.DRIVE_SCRIPT_SEGREDO, acao: 'subir', nome: gc.nome, supervisao: gc.supervisao, pasta: gc.pasta_drive || '', feed: corpo.feed, st: corpo.st, por: eu.email || '' }),
    });
    d = await r.json();
  } catch (e) {
    console.error('apps script', e);
    return json({ erro: 'drive', mensagem: 'O Drive não respondeu. Tente de novo em instantes.' }, 502);
  }
  if (!d || !d.ok) return json({ erro: 'drive', mensagem: (d && d.erro) || 'O Drive recusou o envio.' }, 502);

  // guarda a pasta no cadastro e limpa a lista em cache do site público
  if (d.pasta && d.pasta !== gc.pasta_drive) await sb('/rest/v1/gc_grupos?id=eq.' + gc.id, { method: 'PATCH', body: JSON.stringify({ pasta_drive: d.pasta }) });
  ctx.waitUntil(limparCache(url.origin));
  return json({ ok: true, pasta: d.pasta, arquivados: d.arquivados || 0 });
}

// POST /api/painel/drive — mantém o Drive igual ao painel.
//   {acao:'sincronizar', id, nomeAntigo}  depois de salvar: renomeia/move a pasta do GC
//   {acao:'arquivar', id}                 ANTES de apagar (só admin): a pasta vai para ARQUIVADOS
async function rotaDrive(request, env, ctx, url) {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return json({ erro: 'config', mensagem: 'Falta configurar o Supabase no servidor.' }, 503);
  if (!env.DRIVE_SCRIPT_URL || !env.DRIVE_SCRIPT_SEGREDO) return json({ erro: 'config', mensagem: 'O Drive ainda não foi ligado (falta o Apps Script).' }, 503);
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return json({ erro: 'login', mensagem: 'Entre de novo no painel.' }, 401);
  let corpo;
  try { corpo = await request.json(); } catch (e) { return json({ erro: 'pedido', mensagem: 'Pedido inválido.' }, 400); }
  if (!/^[0-9a-f-]{36}$/i.test(corpo.id || '') || !['sincronizar', 'arquivar'].includes(corpo.acao)) return json({ erro: 'pedido', mensagem: 'Pedido inválido.' }, 400);
  const sb = (path, init = {}) => fetch(env.SUPABASE_URL + path, {
    ...init, headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  const rg = await sb('/rest/v1/gc_grupos?id=eq.' + corpo.id + '&select=id,nome,supervisao,pasta_drive');
  if (rg.status === 401) return json({ erro: 'login', mensagem: 'Seu login venceu. Saia e entre de novo.' }, 401);
  const gc = (await rg.json().catch(() => []))[0];
  if (!gc) return json({ erro: 'gc', mensagem: 'GC não encontrado (ou você não tem acesso).' }, 404);
  const pode = corpo.acao === 'arquivar'
    ? await sb('/rest/v1/rpc/gc_admin', { method: 'POST', body: '{}' }).then((r) => r.json()).catch(() => false)
    : await sb('/rest/v1/rpc/gc_pode', { method: 'POST', body: JSON.stringify({ sup: gc.supervisao }) }).then((r) => r.json()).catch(() => false);
  if (pode !== true) return json({ erro: 'permissao', mensagem: corpo.acao === 'arquivar' ? 'Só o administrador pode apagar GC.' : 'Você não pode mexer nesse GC.' }, 403);
  let d;
  try {
    const r = await fetch(env.DRIVE_SCRIPT_URL, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, redirect: 'follow',
      body: JSON.stringify({ segredo: env.DRIVE_SCRIPT_SEGREDO, acao: corpo.acao, nome: gc.nome, nomeAntigo: String(corpo.nomeAntigo || ''), supervisao: gc.supervisao, pasta: gc.pasta_drive || '' }),
    });
    d = await r.json();
  } catch (e) {
    console.error('apps script', e);
    return json({ erro: 'drive', mensagem: 'O Drive não respondeu.' }, 502);
  }
  if (!d || !d.ok) return json({ erro: 'drive', mensagem: (d && d.erro) || 'O Drive recusou.' }, 502);
  if (corpo.acao === 'sincronizar' && d.pasta && d.pasta !== gc.pasta_drive) await sb('/rest/v1/gc_grupos?id=eq.' + gc.id, { method: 'PATCH', body: JSON.stringify({ pasta_drive: d.pasta }) });
  ctx.waitUntil(limparCache(url.origin));
  return json(Object.assign({ ok: true }, d));
}
