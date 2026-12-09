// Desenho dos banners de GC (Feed 1080x1080 e Stories 1080x1920), igual ao gerador.
// Uso: GCBanner.draw(canvas, 'feed' | 'st', { sup, nome, dia, hora, bairro, local, lider, tel, extra })
(function () {
  'use strict';
  var INK = '#232323', CREAM = '#FFFDF4', ARCH = '#BBBBBA';
  var SUP = {
    BLUE: { nome: 'Blue', panel: '#CBE0E8', ui: 'var(--sup-blue)' },
    YELLOW: { nome: 'Yellow', panel: '#F8F1C3', ui: 'var(--sup-yellow)' },
    GREEN: { nome: 'Green', panel: '#C2F8CA', ui: 'var(--sup-green)' },
    RED: { nome: 'Red', panel: '#CCA3A4', ui: 'var(--sup-red)' }
  };
  var ORD = ['BLUE', 'RED', 'YELLOW', 'GREEN'];
  var DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  var DIA_BANNER = ['DOMINGO', 'SEGUNDA', 'TERÇA', 'QUARTA', 'QUINTA', 'SEXTA', 'SÁBADO'];



  // ---------- desenho ----------
  var SPEC = {
    feed: { W: 1080, H: 1080, B: 847, PB: 876, AT: 664, logo: [124, 167], gc: [204, 895, 288, 662], name: [730, 50], pill: [66, 38, 54], star: 23,
      first: 932, gaps: { local: 35, leader: 43, leaderB: 44, extra: 40 }, bold: 33, reg: 31, lgap: '\u2002\u2006',
      side: { L: [[240, 194, 'GRUPO DE CRESCIMENTO'], [594, 92, 'FAÇA PARTE']], R: [[655, 147, 'IGREJA NOS LARES'], [1033, 92, 'FAÇA PARTE']] } },
    st: { W: 1080, H: 1920, B: 1444, PB: 1480, AT: 1267, logo: [228, 232], gc: [179, 922, 601, 1003], name: [1075, 54], pill: [74, 51, 66], star: 28,
      first: 1550, gaps: { local: 44, leader: 49, leaderB: 44, extra: 47 }, bold: 36, reg: 34, lgap: '\u2006',
      side: { L: [[175, 194, 'GRUPO DE CRESCIMENTO'], [529, 92, 'FAÇA PARTE'], [1189, 194, 'GRUPO DE CRESCIMENTO'], [1543, 92, 'FAÇA PARTE']],
        R: [[590, 147, 'IGREJA NOS LARES'], [968, 92, 'FAÇA PARTE'], [1604, 147, 'IGREJA NOS LARES'], [1982, 92, 'FAÇA PARTE']] } }
  };
  var RX = 320, RY = 227, X0 = 80, X1 = 1000, R = 202;
  var F_BOLD = '"Inter Tight", "Inter", Arial, sans-serif', F_LIGHT = '"NHaas", "Inter Tight", Arial, sans-serif';

  function panelPath(c, B) {
    c.beginPath(); c.moveTo(X0, -2); c.lineTo(X1, -2); c.lineTo(X1, B - R);
    c.arc(X1 - R, B - R, R, 0, Math.PI / 2); c.lineTo(X0 + R, B);
    c.arc(X0 + R, B - R, R, Math.PI / 2, Math.PI); c.closePath();
  }
  function archPath(c, T, H) {
    var a = 80, b = 998;
    c.beginPath(); c.moveTo(a, H + 5); c.lineTo(a, T + RY);
    c.ellipse(a + RX, T + RY, RX, RY, 0, Math.PI, Math.PI * 1.5); c.lineTo(b - RX, T);
    c.ellipse(b - RX, T + RY, RX, RY, 0, Math.PI * 1.5, Math.PI * 2); c.lineTo(b, H + 5);
  }
  function star(c, x, y, r) {
    c.beginPath();
    for (var k = 0; k < 16; k++) {
      var rr = k % 2 ? r * 0.42 : r, a = -Math.PI / 2 + k * Math.PI / 8;
      c[k ? 'lineTo' : 'moveTo'](x + rr * Math.cos(a), y + rr * Math.sin(a));
    }
    c.closePath(); c.fill();
  }
  function setLS(c, em, size) { if ('letterSpacing' in c) c.letterSpacing = (em * size).toFixed(2) + 'px'; }
  function runsWidth(c, runs) { return runs.reduce(function (w, r) { c.font = r.font; setLS(c, r.ls, r.size); return w + c.measureText(r.t).width; }, 0); }
  function drawRuns(c, runs, cx, y, maxW) {
    var w = runsWidth(c, runs), k = w > maxW ? maxW / w : 1;
    c.save(); c.translate(cx, y); c.scale(k, 1);
    var x = -w / 2; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    runs.forEach(function (r) { c.font = r.font; setLS(c, r.ls, r.size); c.fillText(r.t, x, 0); x += c.measureText(r.t).width; });
    c.restore();
  }
  function run(t, weight, size, light, ls) { return { t: t, size: size, ls: ls == null ? -0.035 : ls, font: weight + ' ' + size + 'px ' + (light ? F_LIGHT : F_BOLD) }; }
  function bold(t, size) { return run(String(t).replace(/ /g, '\u2006'), 700, size, false, -0.045); }
  function hora(h) { var p = String(h || '').split(':'); if (!p[0]) return ''; var m = p[1] && p[1] !== '00' ? p[1] : ''; return parseInt(p[0], 10) + 'H' + m; }

  function draw(cv, fmt, g) {
    var S = SPEC[fmt], c = cv.getContext('2d'), sup = SUP[g.sup] || SUP.BLUE;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, S.W, S.H);
    c.fillStyle = CREAM; c.fillRect(0, 0, S.W, S.H);
    // arco atrás do painel
    c.strokeStyle = ARCH; c.lineWidth = 3; archPath(c, S.AT, S.H); c.stroke();
    // painel colorido
    c.fillStyle = sup.panel; panelPath(c, S.B); c.fill();
    c.fillStyle = INK;
    // textos laterais (de baixo para cima)
    [['L', 38], ['R', 1040]].forEach(function (sd) {
      S.side[sd[0]].forEach(function (s) {
        c.save(); c.translate(sd[1], s[0]); c.rotate(-Math.PI / 2);
        c.font = '500 17px ' + F_BOLD; setLS(c, -0.02, 17); c.textBaseline = 'middle'; c.textAlign = 'left';
        var w = c.measureText(s[2]).width; c.scale(s[1] / w, 1); c.fillText(s[2], 0, 1); c.restore();
      });
    });
    // logo
    if (LOGO.complete && LOGO.naturalWidth) { var lw = S.logo[1], lh = lw * LOGO.naturalHeight / LOGO.naturalWidth; c.drawImage(LOGO, 540 - lw / 2, S.logo[0], lw, lh); }
    // "GC" grande, encaixado na mesma caixa do banner original
    c.save(); var sz = 520; c.font = '800 ' + sz + 'px ' + F_BOLD; setLS(c, 0, sz); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    var mG = c.measureText('G'), mC = c.measureText('C'), ov = sz * 0.1;
    var left = -mG.actualBoundingBoxLeft, right = mG.width - ov + mC.actualBoundingBoxRight;
    var top = Math.max(mG.actualBoundingBoxAscent, mC.actualBoundingBoxAscent), bot = Math.max(mG.actualBoundingBoxDescent, mC.actualBoundingBoxDescent);
    var bx = S.gc, sx = (bx[1] - bx[0]) / (right - left), sy = (bx[3] - bx[2]) / (top + bot);
    c.translate(bx[0], bx[2]); c.scale(sx, sy); c.translate(-left, top);
    c.fillText('G', 0, 0); c.fillText('C', mG.width - ov, 0); c.restore();
    // nome do GC
    drawRuns(c, [run(String(g.nome || '').toUpperCase(), 300, S.name[1], true, -0.012)], 540, S.name[0], 840);
    // pílula com dia e horário
    var txt = (DIA_BANNER[g.dia] || '') + (g.hora ? ', ' + hora(g.hora) : '');
    var pr = [run(txt.replace(/ /g, '\u2006'), 800, S.pill[1], false, -0.04)], tw = Math.min(runsWidth(c, pr), 700);
    var ph = S.pill[0], pw = tw + S.pill[2] * 2, px = 540 - pw / 2, py = S.PB - ph;
    c.beginPath(); c.roundRect(px, py, pw, ph, ph / 2); c.fillStyle = CREAM; c.fill(); c.strokeStyle = sup.panel; c.lineWidth = 3.5; c.stroke();
    c.fillStyle = INK; drawRuns(c, pr, 540, py + ph / 2 + S.pill[1] * 0.36, 700);
    star(c, px + pw - 10, py + 10, S.star);
    // bloco de informações
    var y = S.first, prev = 'bairro', mw = 900;
    if (g.bairro) drawRuns(c, [bold(g.bairro, S.bold)], 540, y, mw); else y -= S.gaps.local;
    if (g.local) { y += S.gaps.local; drawRuns(c, [bold('Local:', S.reg), run(S.lgap, 400, S.reg), run(g.local, 400, S.reg)], 540, y, mw); prev = 'local'; }
    if (g.lider || g.tel) {
      y += prev === 'bairro' ? S.gaps.leaderB : S.gaps.leader;
      var rr = []; if (g.lider) rr.push(run(g.lider, 400, S.reg)); if (g.lider && g.tel) rr.push(run(' • ', 700, S.reg)); if (g.tel) rr.push(bold(g.tel, S.reg));
      drawRuns(c, rr, 540, y, mw); prev = 'leader';
    }
    if (g.extra) { y += S.gaps.extra; drawRuns(c, [run(g.extra, 400, S.reg)], 540, y, mw); }
  }

  var LOGO = new Image(); LOGO.src = '/painel/angelim.png';
  var pronto = Promise.all([
    document.fonts ? document.fonts.load('800 40px "Inter Tight"') : null,
    document.fonts ? document.fonts.load('700 40px "Inter Tight"') : null,
    document.fonts ? document.fonts.load('400 40px "Inter Tight"') : null,
    document.fonts ? document.fonts.load('300 40px "NHaas"') : null,
    new Promise(function (ok) { if (LOGO.complete) ok(); else { LOGO.onload = ok; LOGO.onerror = ok; } })
  ]).catch(function () {});
  window.GCBanner = { draw: draw, pronto: pronto, SUP: SUP, ORD: ORD, DIAS: DIAS };
})();
