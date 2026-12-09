/**
 * Banners dos GCs → Google Drive (Apps Script).
 *
 * Roda na conta Google dona da pasta "GC" e recebe os banners que o painel
 * (gc.missaoangelim.app/painel) manda. Faz o que a conta de serviço não pode:
 * criar a pasta do GC, renomear, mudar de supervisão e levar os banners
 * antigos para "GC's ARQUIVADOS". Também acompanha o painel: renomear ou trocar
 * a supervisão de um GC move a pasta, e apagar um GC leva a pasta inteira para
 * ARQUIVADOS. Nada é apagado de verdade.
 *
 * Como publicar (uma vez):
 *  1. script.google.com → Novo projeto → cole este arquivo inteiro.
 *  2. Configurações do projeto (engrenagem) → Propriedades do script →
 *     adicionar SEGREDO = (o mesmo texto do segredo DRIVE_SCRIPT_SEGREDO na Cloudflare).
 *  3. Implantar → Nova implantação → tipo "App da Web" →
 *     Executar como: Eu · Quem pode acessar: Qualquer pessoa → Implantar → autorizar.
 *  4. Copie a URL do app da Web (termina em /exec) para o segredo DRIVE_SCRIPT_URL na Cloudflare.
 *
 * Para ATUALIZAR o código depois (mantendo a mesma URL):
 *  cole o arquivo novo → salvar → Implantar → Gerenciar implantações → lápis (editar) →
 *  Versão: "Nova versão" → Implantar.
 */
var RAIZ = '13zqFwjIBycsq4aaNnoVXeOOEHQcsdeC_'; // pasta "GC"
var CORES = ['BLUE', 'GREEN', 'RED', 'YELLOW'];

function doPost(e) {
  var b;
  try { b = JSON.parse(e.postData.contents); } catch (err) { return saida({ erro: 'pedido inválido' }); }
  var segredo = PropertiesService.getScriptProperties().getProperty('SEGREDO');
  if (!segredo || b.segredo !== segredo) return saida({ erro: 'segredo não confere' });
  var trava = LockService.getScriptLock();
  try {
    trava.waitLock(30000);
    if (b.acao === 'subir') return saida(subir(b));
    if (b.acao === 'sincronizar') return saida(sincronizar(b));
    if (b.acao === 'arquivar') return saida(arquivar(b));
    return saida({ erro: 'ação desconhecida' });
  } catch (err) {
    return saida({ erro: String((err && err.message) || err) });
  } finally {
    try { trava.releaseLock(); } catch (e2) {}
  }
}
function doGet() { return saida({ ok: true, servico: 'banners dos GCs' }); }

function subir(b) {
  if (CORES.indexOf(b.supervisao) < 0) throw new Error('supervisão inválida');
  var nome = String(b.nome || '').trim();
  if (nome.length < 2) throw new Error('nome do GC vazio');
  var raiz = DriveApp.getFolderById(RAIZ);
  var sup = pastaSupervisao(raiz, b.supervisao);
  var arq = pastaArquivados(raiz);
  var titulo = 'GC ' + nome;

  // acha a pasta do GC: pelo id guardado no painel, senão pelo nome (em qualquer supervisão)
  var pasta = null;
  if (b.pasta) { try { pasta = DriveApp.getFolderById(b.pasta); if (pasta.isTrashed()) pasta = null; } catch (e) { pasta = null; } }
  if (!pasta) pasta = acharPorNome(raiz, nome);
  if (!pasta) pasta = sup.createFolder(titulo);
  if (pasta.getName() !== titulo) pasta.setName(titulo);
  if (!dentroDe(pasta, sup)) pasta.moveTo(sup);

  // banners antigos → ARQUIVADOS (renomeados "ANTIGO dd-mm ...")
  var tag = Utilities.formatDate(new Date(), 'America/Fortaleza', 'dd-MM');
  var arquivados = 0, it = pasta.getFiles();
  while (it.hasNext()) {
    var f = it.next();
    if (/^image\//.test(f.getMimeType())) { f.setName('ANTIGO ' + tag + ' ' + f.getName()); f.moveTo(arq); arquivados++; }
  }

  var base = 'GC-' + slug(nome);
  var feed = pasta.createFile(Utilities.newBlob(Utilities.base64Decode(b.feed), 'image/png', base + '-FEED.png'));
  var st = pasta.createFile(Utilities.newBlob(Utilities.base64Decode(b.st), 'image/png', base + '-STORIES.png'));
  if (b.por) { feed.setDescription('Enviado pelo painel por ' + b.por); st.setDescription('Enviado pelo painel por ' + b.por); }
  return { ok: true, pasta: pasta.getId(), feed: feed.getId(), st: st.getId(), arquivados: arquivados };
}

// acha a pasta do GC: pelo id guardado no painel, senão pelo nome antigo/novo (em qualquer supervisão)
function acharPasta(raiz, b) {
  var pasta = null;
  if (b.pasta) { try { pasta = DriveApp.getFolderById(b.pasta); if (pasta.isTrashed()) pasta = null; } catch (e) { pasta = null; } }
  if (!pasta && b.nomeAntigo) pasta = acharPorNome(raiz, b.nomeAntigo);
  if (!pasta && b.nome) pasta = acharPorNome(raiz, b.nome);
  return pasta;
}

// salvar no painel: deixa a pasta com o nome e na supervisão certos (sem mexer nos banners)
function sincronizar(b) {
  if (CORES.indexOf(b.supervisao) < 0) throw new Error('supervisão inválida');
  var nome = String(b.nome || '').trim();
  if (nome.length < 2) throw new Error('nome do GC vazio');
  var raiz = DriveApp.getFolderById(RAIZ);
  var pasta = acharPasta(raiz, b);
  if (!pasta) return { ok: true, pasta: null, mudou: false };
  var mudou = false, titulo = 'GC ' + nome, sup = pastaSupervisao(raiz, b.supervisao);
  if (pasta.getName() !== titulo) { pasta.setName(titulo); mudou = true; }
  if (!dentroDe(pasta, sup)) { pasta.moveTo(sup); mudou = true; }
  return { ok: true, pasta: pasta.getId(), mudou: mudou };
}

// apagar no painel: a pasta inteira vai para ARQUIVADOS ("GC X (arquivado dd-MM-aaaa)")
function arquivar(b) {
  var raiz = DriveApp.getFolderById(RAIZ);
  var pasta = acharPasta(raiz, b);
  if (!pasta) return { ok: true, arquivou: false };
  var arq = pastaArquivados(raiz);
  if (dentroDe(pasta, arq)) return { ok: true, arquivou: false };
  var tag = Utilities.formatDate(new Date(), 'America/Fortaleza', 'dd-MM-yyyy');
  pasta.setName(pasta.getName() + ' (arquivado ' + tag + ')');
  pasta.moveTo(arq);
  return { ok: true, arquivou: true, pasta: pasta.getId() };
}

function pastaSupervisao(raiz, cor) {
  var it = raiz.getFolders();
  while (it.hasNext()) {
    var p = it.next(), n = p.getName();
    if (/ARQUIV/i.test(n)) continue;
    if (n.trim().split(/\s+/).pop().toUpperCase() === cor) return p;
  }
  return raiz.createFolder('GC’s ' + cor);
}
function pastaArquivados(raiz) {
  var it = raiz.getFolders();
  while (it.hasNext()) { var p = it.next(); if (/ARQUIV/i.test(p.getName())) return p; }
  return raiz.createFolder('GC’s ARQUIVADOS');
}
function acharPorNome(raiz, nome) {
  var alvo = chave(nome), sups = raiz.getFolders();
  while (sups.hasNext()) {
    var s = sups.next();
    if (/ARQUIV/i.test(s.getName())) continue;
    var gcs = s.getFolders();
    while (gcs.hasNext()) { var g = gcs.next(); if (chave(g.getName()) === alvo) return g; }
  }
  return null;
}
function dentroDe(pasta, mae) {
  var pais = pasta.getParents();
  while (pais.hasNext()) if (pais.next().getId() === mae.getId()) return true;
  return false;
}
// ignora acento, "GC", ordem das palavras e o "I" final (Planalto = Planalto I)
function chave(s) {
  var r = { '1': 'i', '2': 'ii', '3': 'iii', '4': 'iv' };
  return String(s || '').replace(/^\s*GC\s+/i, '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/\b([1-4])\b/g, function (d) { return r[d]; })
    .split(/[^a-z0-9]+/).filter(function (w) { return w && w !== 'i'; }).sort().join(' ');
}
function slug(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
function saida(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
