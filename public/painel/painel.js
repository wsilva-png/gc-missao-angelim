// Painel dos GCs: login (igual ao da escala), cadastro dos GCs no Supabase e banners no Drive.
{
'use strict';
const SUPABASE_URL = 'https://elrzonszsrvhsvxffwen.supabase.co';
const SUPABASE_KEY = 'sb_publishable_qzVi8xeJPK6fDLOyoXDGzA_S1OQQsdo';
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, storageKey: 'gc-painel' } });

const SUP = { BLUE: ['Blue', 'var(--sup-blue)'], GREEN: ['Green', 'var(--sup-green)'], RED: ['Red', 'var(--sup-red)'], YELLOW: ['Yellow', 'var(--sup-yellow)'] };
const ORDEM = ['BLUE', 'GREEN', 'RED', 'YELLOW'];
const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const toast = t => { const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 3000); };
const hora = h => { const [a, b] = String(h || '').split(':'); return a ? parseInt(a, 10) + 'h' + (b && b !== '00' ? b : '') : ''; };
const iniciais = n => String(n || '').replace(/\b(de|da|do|dos|das|e)\b/gi, '').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const slug = s => String(s || 'GC').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
function fmtTel(v) {
  const d = String(v || '').replace(/\D/g, '').replace(/^55(?=\d{11})/, '').slice(0, 11);
  if (d.length < 3) return d;
  let s = '(' + d.slice(0, 2) + ') ' + d.slice(2, 3);
  if (d.length > 3) s += ' ' + d.slice(3, 7);
  if (d.length > 7) s += '-' + d.slice(7);
  return s;
}

const st = { eu: null, gcs: [], filtro: null, q: '', aba: 'gcs', atual: null, equipe: [] };

// =================== login ===================
const L = { passo: 'email', email: '', msg: '', tipo: 'err', ocupado: false };
function renderLogin() {
  const m = L.msg ? '<div class="msg ' + L.tipo + '">' + esc(L.msg) + '</div>' : '';
  let h = '';
  if (L.passo === 'email') h = '<p>Entre com o e-mail cadastrado na equipe dos GCs.</p>'
    + '<div class="field"><label for="lgEmail">E-mail</label><input id="lgEmail" type="email" autocomplete="email" inputmode="email" value="' + esc(L.email) + '" required></div>'
    + m + '<button class="btn press" type="submit"' + (L.ocupado ? ' disabled' : '') + '>Continuar</button>';
  else if (L.passo === 'senha') h = '<p>' + esc(L.email) + ' · <button type="button" class="link" data-ir="email">trocar</button></p>'
    + '<div class="field"><label for="lgSenha">Senha</label><input id="lgSenha" type="password" autocomplete="current-password" required></div>'
    + m + '<button class="btn press" type="submit"' + (L.ocupado ? ' disabled' : '') + '>Entrar</button>'
    + '<button type="button" class="link" data-ir="codigo">Primeiro acesso ou esqueceu a senha? Receber código por e-mail</button>';
  else if (L.passo === 'codigo') h = '<p>Mandamos um código para <b>' + esc(L.email) + '</b>. Olhe também o spam.</p>'
    + '<div class="field"><label for="lgCod">Código</label><input id="lgCod" class="code" inputmode="numeric" autocomplete="one-time-code" maxlength="10" required></div>'
    + m + '<button class="btn press" type="submit"' + (L.ocupado ? ' disabled' : '') + '>Confirmar</button>'
    + '<div class="row"><button type="button" class="link" data-ir="reenviar">Mandar de novo</button><button type="button" class="link" data-ir="senha">Voltar</button></div>';
  else if (L.passo === 'nova') h = '<p>Crie uma senha para os próximos acessos.</p>'
    + '<div class="field"><label for="lgN1">Nova senha (mínimo 8)</label><input id="lgN1" type="password" autocomplete="new-password" minlength="8" required></div>'
    + '<div class="field"><label for="lgN2">Repita a senha</label><input id="lgN2" type="password" autocomplete="new-password" minlength="8" required></div>'
    + m + '<button class="btn press" type="submit"' + (L.ocupado ? ' disabled' : '') + '>Salvar senha e entrar</button>';
  else if (L.passo === 'carregando') h = '<div class="msg">Entrando…</div>';
  $('lgBody').innerHTML = h;
  const f = $('lgBody').querySelector('input'); if (f) setTimeout(() => f.focus(), 30);
}
function erroAuth(e) {
  const t = String(e && (e.message || e.msg) || '');
  if (/invalid login|invalid credentials/i.test(t)) return 'Senha errada. Se for o primeiro acesso, receba um código por e-mail.';
  if (/expired|invalid.*otp|token/i.test(t)) return 'Código errado ou vencido. Peça outro.';
  if (/rate|seconds|too many/i.test(t)) return 'Muitas tentativas. Espere um minuto e tente de novo.';
  if (/password.*(short|least|weak)/i.test(t)) return 'Senha muito curta ou fraca. Use pelo menos 8 caracteres.';
  return 'Não deu certo agora (' + (t || 'erro') + ').';
}
async function enviarCodigo() {
  L.ocupado = true; L.msg = ''; renderLogin();
  const { error } = await sb.auth.signInWithOtp({ email: L.email, options: { shouldCreateUser: true } });
  L.ocupado = false;
  if (error) { L.msg = erroAuth(error); L.tipo = 'err'; } else { L.passo = 'codigo'; L.msg = ''; }
  renderLogin();
}
$('lgForm').addEventListener('click', e => {
  const b = e.target.closest('[data-ir]'); if (!b) return;
  e.preventDefault(); const ir = b.dataset.ir; L.msg = '';
  if (ir === 'codigo' || ir === 'reenviar') return enviarCodigo();
  L.passo = ir; renderLogin();
});
$('lgForm').addEventListener('submit', async e => {
  e.preventDefault(); if (L.ocupado) return;
  L.ocupado = true; L.msg = '';
  try {
    if (L.passo === 'email') {
      L.email = $('lgEmail').value.trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(L.email)) { L.msg = 'Digite um e-mail válido.'; L.tipo = 'err'; return; }
      const { data, error } = await sb.rpc('gc_pode_entrar', { p_email: L.email });
      if (error) throw error;
      if (!data) { L.msg = 'Este e-mail não está na equipe do painel. Peça para o administrador cadastrar você.'; L.tipo = 'err'; return; }
      L.passo = 'senha';
    } else if (L.passo === 'senha') {
      const { error } = await sb.auth.signInWithPassword({ email: L.email, password: $('lgSenha').value });
      if (error) { L.msg = erroAuth(error); L.tipo = 'err'; return; }
      L.passo = 'carregando'; L.ocupado = false; renderLogin(); return entrar();
    } else if (L.passo === 'codigo') {
      const token = $('lgCod').value.replace(/\D/g, '');
      const { data, error } = await sb.auth.verifyOtp({ email: L.email, token, type: 'email' });
      if (error) { L.msg = erroAuth(error); L.tipo = 'err'; return; }
      const meta = (data.user && data.user.user_metadata) || {};
      L.passo = meta.has_password ? 'carregando' : 'nova';
      if (L.passo === 'carregando') { L.ocupado = false; return entrar(); }
    } else if (L.passo === 'nova') {
      const p1 = $('lgN1').value, p2 = $('lgN2').value;
      if (p1.length < 8) { L.msg = 'Use pelo menos 8 caracteres.'; L.tipo = 'err'; return; }
      if (p1 !== p2) { L.msg = 'As duas senhas não são iguais.'; L.tipo = 'err'; return; }
      let { error } = await sb.auth.updateUser({ password: p1, data: { has_password: true } });
      if (error && /same|different from the old/i.test(error.message || '')) ({ error } = await sb.auth.updateUser({ data: { has_password: true } }));
      if (error) { L.msg = erroAuth(error); L.tipo = 'err'; return; }
      L.passo = 'carregando'; L.ocupado = false; return entrar();
    }
  } catch (err) { console.error(err); L.msg = erroAuth(err); L.tipo = 'err'; }
  finally { L.ocupado = false; renderLogin(); }
});

async function entrar() {
  const { data: sess } = await sb.auth.getSession();
  if (!sess.session) { mostrarLogin(); return; }
  const { data: eu, error } = await sb.rpc('gc_eu');
  if (error || !eu || !eu.email) {
    await sb.auth.signOut();
    L.passo = 'email'; L.msg = 'Este login não está na equipe do painel dos GCs.'; L.tipo = 'err'; mostrarLogin(); return;
  }
  st.eu = eu;
  st.filtro = eu.papel === 'supervisor' ? eu.supervisao : null;
  $('login').hidden = true; $('app').hidden = false;
  $('who').innerHTML = esc(eu.nome || eu.email) + '<br>' + (eu.papel === 'admin' ? 'Administrador' : 'Supervisão ' + esc((SUP[eu.supervisao] || ['?'])[0]));
  $('tEq').hidden = eu.papel !== 'admin';
  await carregar();
}
function mostrarLogin() { $('app').hidden = true; $('login').hidden = false; if (L.passo === 'carregando') L.passo = 'email'; renderLogin(); }

// =================== GCs ===================
const podeEditar = sup => st.eu && (st.eu.papel === 'admin' || st.eu.supervisao === sup);
async function carregar() {
  const { data, error } = await sb.from('gc_grupos').select('*').order('nome');
  if (error) { $('lista').innerHTML = '<div class="msg err">Não deu para carregar os GCs: ' + esc(error.message) + '</div>'; return; }
  st.gcs = data || [];
  render();
}
const falta = g => { const f = []; if (!g.bairro) f.push('bairro'); if (!g.local && norm(g.bairro) !== 'google meet') f.push('local'); if (!g.telefone) f.push('telefone'); if (g.dia == null) f.push('dia'); if (!g.horario) f.push('horário'); return f; };
function render() {
  $('chips').innerHTML = '<button class="chip press" type="button" data-f="" aria-pressed="' + !st.filtro + '" style="--c:var(--mut)"><i></i>Todas</button>'
    + ORDEM.map(k => '<button class="chip press" type="button" data-f="' + k + '" aria-pressed="' + (st.filtro === k) + '" style="--c:' + SUP[k][1] + '"><i></i>' + SUP[k][0] + '</button>').join('');
  const q = norm(st.q).trim();
  const lista = st.gcs.filter(g => (!st.filtro || g.supervisao === st.filtro) && (!q || [g.nome, g.lider, g.bairro].some(v => norm(v).includes(q))));
  if (!lista.length) { $('lista').innerHTML = '<div class="msg" style="margin-top:14px">Nenhum GC encontrado.</div>'; return; }
  $('lista').innerHTML = ORDEM.filter(k => lista.some(g => g.supervisao === k)).map(k => {
    const l = lista.filter(g => g.supervisao === k);
    return '<div class="sec" style="--c:' + SUP[k][1] + '"><i></i>Supervisão ' + SUP[k][0] + '<span>' + l.length + '</span></div><div class="grid">'
      + l.map(g => {
        const f = falta(g);
        return '<button class="gc press' + (g.ativo ? '' : ' off') + '" type="button" data-id="' + esc(g.id) + '" style="--c:' + SUP[k][1] + '"><span class="tag">' + esc(iniciais(g.nome)) + '</span><span><b>GC ' + esc(g.nome) + '</b>'
          + '<small>' + esc([g.lider, g.dia != null ? DIAS[g.dia] + (g.horario ? ' ' + hora(g.horario) : '') : ''].filter(Boolean).join(' · ')) + '</small>'
          + (!g.ativo ? '<span class="st off">Inativo</span>' : f.length ? '<span class="st miss">Falta ' + esc(f.join(', ')) + '</span>' : '') + '</span></button>';
      }).join('') + '</div>';
  }).join('');
}
$('chips').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; st.filtro = b.dataset.f || null; render(); });
$('q').addEventListener('input', e => { st.q = e.target.value; render(); });
$('lista').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) abrir(st.gcs.find(g => g.id === b.dataset.id)); });
$('novo').addEventListener('click', () => abrir(null));

// =================== editor ===================
$('fDia').innerHTML = '<option value="">—</option>' + DIAS.map((d, i) => '<option value="' + i + '">' + d + '</option>').join('');
function abrir(g) {
  const novo = !g;
  st.atual = g ? Object.assign({}, g) : { id: null, nome: '', supervisao: st.eu.papel === 'supervisor' ? st.eu.supervisao : (st.filtro || 'BLUE'), dia: null, horario: '19:30', bairro: '', local: '', lider: '', telefone: '', extra: '', ativo: true, pasta_drive: null };
  const a = st.atual, pode = podeEditar(a.supervisao);
  $('edT').textContent = novo ? 'Novo GC' : 'GC ' + a.nome;
  $('fNome').value = a.nome || ''; $('fDia').value = a.dia == null ? '' : a.dia; $('fHora').value = a.horario ? String(a.horario).slice(0, 5) : '';
  $('fBairro').value = a.bairro || ''; $('fLocal').value = a.local || ''; $('fLider').value = a.lider || ''; $('fTel').value = a.telefone || ''; $('fExtra').value = a.extra || ''; $('fAtivo').checked = a.ativo !== false;
  renderSup();
  $('f').querySelectorAll('input,select').forEach(el => { el.disabled = !pode; });
  ['fSubir', 'fSalvar'].forEach(id => { $(id).disabled = !pode; });
  $('fApagar').hidden = novo || st.eu.papel !== 'admin';
  $('fMsg').innerHTML = pode ? '' : '<div class="msg warn">Você só pode editar os GCs da sua supervisão.</div>';
  $('fMeta').textContent = a.atualizado_em ? 'Última alteração: ' + new Date(a.atualizado_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) + (a.atualizado_por ? ' · ' + a.atualizado_por : '') : '';
  $('edBg').hidden = false; document.body.style.overflow = 'hidden';
  desenhar();
  if (novo) setTimeout(() => $('fNome').focus(), 60);
}
function fechar() { $('edBg').hidden = true; document.body.style.overflow = ''; st.atual = null; }
function renderSup() {
  const a = st.atual, admin = st.eu.papel === 'admin';
  $('fSup').innerHTML = ORDEM.map(k => '<button type="button" data-sup="' + k + '" style="--c:' + SUP[k][1] + '" aria-pressed="' + (a.supervisao === k) + '"' + (admin ? '' : ' disabled') + '><i></i>' + SUP[k][0] + '</button>').join('');
}
function lerForm() {
  const a = st.atual;
  a.nome = $('fNome').value.replace(/^\s*GC\s+/i, '').trim();
  a.dia = $('fDia').value === '' ? null : +$('fDia').value;
  a.horario = $('fHora').value || null;
  a.bairro = $('fBairro').value.trim(); a.local = $('fLocal').value.trim(); a.lider = $('fLider').value.trim();
  a.telefone = fmtTel($('fTel').value); a.extra = $('fExtra').value.trim(); a.ativo = $('fAtivo').checked;
  return a;
}
const paraBanner = a => ({ sup: a.supervisao, nome: a.nome, dia: a.dia, hora: a.horario ? String(a.horario).slice(0, 5) : '', bairro: a.bairro, local: a.local, lider: a.lider, tel: a.telefone, extra: a.extra });
let raf = 0;
function desenhar() {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(() => { if (!st.atual) return; const b = paraBanner(lerForm()); GCBanner.draw($('cvF'), 'feed', b); GCBanner.draw($('cvS'), 'st', b); });
}
GCBanner.pronto.then(() => { if (st.atual) desenhar(); });
$('f').addEventListener('input', e => { if (e.target.id === 'fTel') { const p = e.target.selectionStart === e.target.value.length; e.target.value = fmtTel(e.target.value); if (p) e.target.selectionStart = e.target.value.length; } desenhar(); });
$('fSup').addEventListener('click', e => { const b = e.target.closest('[data-sup]'); if (!b || b.disabled) return; st.atual.supervisao = b.dataset.sup; renderSup(); desenhar(); });
$('fechar').addEventListener('click', fechar);
$('edBg').addEventListener('click', e => { if (e.target === $('edBg')) fechar(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && st.atual) fechar(); });
function baixar(cv, tipo, a) {
  const l = document.createElement('a');
  l.download = 'GC-' + slug(a.nome) + '-' + tipo + '.png'; l.href = cv.toDataURL('image/png'); document.body.appendChild(l); l.click(); l.remove();
}
$('dlF').addEventListener('click', e => { e.preventDefault(); baixar($('cvF'), 'FEED', lerForm()); });
$('dlS').addEventListener('click', e => { e.preventDefault(); baixar($('cvS'), 'STORIES', lerForm()); });

function msgF(t, tipo) { $('fMsg').innerHTML = t ? '<div class="msg ' + (tipo || '') + '">' + t + '</div>' : ''; }
async function drive(acao, id, extra) {
  const { data: s } = await sb.auth.getSession();
  const res = await fetch('/api/painel/drive', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.session.access_token },
    body: JSON.stringify(Object.assign({ acao, id }, extra || {}))
  });
  const d = await res.json().catch(() => ({}));
  return res.ok ? d : Object.assign({ falhou: true, status: res.status }, d);
}
async function salvar() {
  const a = lerForm();
  const antes = a.id ? st.gcs.find(g => g.id === a.id) : null;
  if (a.nome.length < 2) { msgF('Digite o nome do GC.', 'err'); $('fNome').focus(); return null; }
  const row = { nome: a.nome, supervisao: a.supervisao, dia: a.dia, horario: a.horario, bairro: a.bairro || null, local: a.local || null, lider: a.lider || null, telefone: a.telefone || null, extra: a.extra || null, ativo: a.ativo };
  const r = a.id ? await sb.from('gc_grupos').update(row).eq('id', a.id).select().single() : await sb.from('gc_grupos').insert(row).select().single();
  if (r.error) {
    msgF(/duplicate|unique/i.test(r.error.message) ? 'Já existe um GC com esse nome.' : /row-level|permission/i.test(r.error.message) ? 'Você não tem permissão para salvar GC nessa supervisão.' : 'Não deu para salvar: ' + esc(r.error.message), 'err');
    return null;
  }
  Object.assign(st.atual, r.data);
  const i = st.gcs.findIndex(g => g.id === r.data.id); if (i >= 0) st.gcs[i] = r.data; else st.gcs.push(r.data);
  st.gcs.sort((x, y) => x.nome.localeCompare(y.nome, 'pt'));
  $('edT').textContent = 'GC ' + r.data.nome; $('fApagar').hidden = st.eu.papel !== 'admin';
  render();
  // mudou nome ou supervisão: a pasta no Drive acompanha
  if (antes && (antes.nome !== r.data.nome || antes.supervisao !== r.data.supervisao)) {
    const d = await drive('sincronizar', r.data.id, { nomeAntigo: antes.nome });
    if (d.falhou) r.data._avisoDrive = 'Salvo, mas a pasta no Drive não foi renomeada/movida: ' + (d.mensagem || d.status);
    else if (d.pasta) { r.data.pasta_drive = d.pasta; st.atual.pasta_drive = d.pasta; }
  }
  return r.data;
}
const png = cv => cv.toDataURL('image/png').split(',')[1];
$('fSalvar').addEventListener('click', async () => {
  $('fSalvar').disabled = true; msgF('Salvando…');
  const ok = await salvar(); $('fSalvar').disabled = false;
  if (ok && ok._avisoDrive) msgF(esc(ok._avisoDrive), 'err');
  else if (ok) { msgF('Salvo. A busca de banners já mostra os dados novos. Os banners em si só mudam com "Salvar e subir banners".', 'ok'); toast('GC salvo'); }
});
$('f').addEventListener('submit', async e => {
  e.preventDefault();
  const a = lerForm(), f = falta(a);
  if (f.length && !confirmar('O banner vai sem: ' + f.join(', ') + '. Subir mesmo assim?')) return;
  $('fSubir').disabled = true; msgF('Salvando…');
  try {
    const g = await salvar(); if (!g) return;
    desenhar(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    msgF('Subindo banners no Drive…');
    const { data: s } = await sb.auth.getSession();
    const res = await fetch('/api/painel/subir', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.session.access_token },
      body: JSON.stringify({ id: g.id, feed: png($('cvF')), st: png($('cvS')) })
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { msgF('Salvo no painel, mas o Drive recusou: ' + esc(d.mensagem || res.status), 'err'); return; }
    if (d.pasta) { st.atual.pasta_drive = d.pasta; const i = st.gcs.findIndex(x => x.id === g.id); if (i >= 0) st.gcs[i].pasta_drive = d.pasta; }
    msgF('Pronto! Banners no Drive' + (d.arquivados ? ' (' + d.arquivados + ' antigo(s) foram para ARQUIVADOS)' : '') + '. A busca de banners já mostra o novo.', 'ok');
    toast('Banners enviados');
  } catch (err) { console.error(err); msgF('Não deu para falar com o servidor. Confira a internet.', 'err'); }
  finally { $('fSubir').disabled = false; }
});
// confirmação dentro da página (o navegador às vezes bloqueia window.confirm)
function confirmar(t) { return window.confirm ? window.confirm(t) : true; }
$('fApagar').addEventListener('click', async () => {
  const a = st.atual; if (!a.id) return;
  if (!confirmar('Apagar o GC ' + a.nome + '? A pasta dele no Drive vai para ARQUIVADOS (nada se perde). Para só esconder da busca, desmarque "GC ativo".')) return;
  msgF('Arquivando a pasta no Drive…');
  const d = await drive('arquivar', a.id);
  if (d.falhou && !confirmar('O Drive não arquivou a pasta (' + (d.mensagem || d.status) + '). Apagar do painel mesmo assim?')) { msgF(''); return; }
  const { error } = await sb.from('gc_grupos').delete().eq('id', a.id);
  if (error) { msgF('Não deu para apagar: ' + esc(error.message), 'err'); return; }
  st.gcs = st.gcs.filter(g => g.id !== a.id); fechar(); render(); toast(d.arquivou ? 'GC apagado e pasta arquivada' : 'GC apagado');
});

// =================== equipe (admin) ===================
function aba(n) {
  st.aba = n; $('tGcs').setAttribute('aria-selected', n === 'gcs'); $('tEq').setAttribute('aria-selected', n === 'eq');
  $('vGcs').hidden = n !== 'gcs'; $('vEq').hidden = n !== 'eq';
  if (n === 'eq') carregarEquipe();
}
$('tGcs').addEventListener('click', () => aba('gcs'));
$('tEq').addEventListener('click', () => aba('eq'));
async function carregarEquipe() {
  const { data, error } = await sb.from('gc_equipe').select('*').order('papel').order('nome');
  if (error) { $('vEq').innerHTML = '<div class="msg err">' + esc(error.message) + '</div>'; return; }
  st.equipe = data || []; renderEquipe();
}
function renderEquipe() {
  $('vEq').innerHTML = '<p style="color:var(--mut);margin:4px 0 14px">Quem está aqui entra no painel com o próprio e-mail. Supervisor cria e edita só os GCs da supervisão dele.</p>'
    + '<div class="grid">' + st.equipe.map(p => '<div class="gc" style="--c:' + (p.supervisao ? SUP[p.supervisao][1] : 'var(--tint)') + '"><span class="tag">' + esc(iniciais(p.nome || p.email)) + '</span><span><b>' + esc(p.nome || p.email) + '</b><small>' + esc(p.email) + '</small><small>'
      + (p.papel === 'admin' ? 'Administrador' : 'Supervisão ' + esc((SUP[p.supervisao] || ['—'])[0])) + '</small>'
      + (p.email !== st.eu.email ? '<button class="link" type="button" data-rm="' + esc(p.email) + '" style="color:var(--err);font-size:13px;margin-top:4px">Remover</button>' : '') + '</span></div>').join('') + '</div>'
    + '<form id="eqF" class="form" style="max-width:520px;margin-top:22px" novalidate><h3 style="margin:0;font-weight:600">Adicionar pessoa</h3>'
    + '<div class="field"><label for="eqEmail">E-mail</label><input id="eqEmail" type="email" required></div>'
    + '<div class="field"><label for="eqNome">Nome</label><input id="eqNome" maxlength="60"></div>'
    + '<div class="two"><div class="field"><label for="eqPapel">Papel</label><select id="eqPapel"><option value="supervisor">Supervisor</option><option value="admin">Administrador</option></select></div>'
    + '<div class="field"><label for="eqSup">Supervisão</label><select id="eqSup">' + ORDEM.map(k => '<option value="' + k + '">' + SUP[k][0] + '</option>').join('') + '</select></div></div>'
    + '<div id="eqMsg"></div><button class="btn press" type="submit">Adicionar</button></form>';
}
$('vEq').addEventListener('submit', async e => {
  e.preventDefault();
  const email = $('eqEmail').value.trim().toLowerCase(), papel = $('eqPapel').value;
  if (!/^\S+@\S+\.\S+$/.test(email)) { $('eqMsg').innerHTML = '<div class="msg err">Digite um e-mail válido.</div>'; return; }
  const { error } = await sb.from('gc_equipe').upsert({ email, nome: $('eqNome').value.trim() || null, papel, supervisao: papel === 'admin' ? null : $('eqSup').value });
  if (error) { $('eqMsg').innerHTML = '<div class="msg err">' + esc(error.message) + '</div>'; return; }
  toast('Adicionado. A pessoa entra em gc.missaoangelim.app/painel com esse e-mail.'); carregarEquipe();
});
$('vEq').addEventListener('click', async e => {
  const b = e.target.closest('[data-rm]'); if (!b) return;
  if (!confirmar('Tirar ' + b.dataset.rm + ' do painel?')) return;
  const { error } = await sb.from('gc_equipe').delete().eq('email', b.dataset.rm);
  if (error) { toast('Não deu: ' + error.message); return; } carregarEquipe();
});

$('sair').addEventListener('click', async () => { await sb.auth.signOut(); st.eu = null; L.passo = 'email'; L.msg = ''; mostrarLogin(); });
sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT' && st.eu) { st.eu = null; L.passo = 'email'; mostrarLogin(); } });

// início
renderLogin();
sb.auth.getSession().then(({ data }) => { if (data.session) { L.passo = 'carregando'; renderLogin(); $('login').hidden = false; entrar(); } else mostrarLogin(); });
}
