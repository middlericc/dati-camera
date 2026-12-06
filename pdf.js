// Dati camera: un PDF vero, scritto qui senza librerie. A4 orizzontale, Helvetica (font di base di ogni lettore PDF),
// una tabella del giorno; o la stessa tabella vuota, da stampare come scheda di carta di riserva.
import { CONFIG } from './config.js';
import { nomeGiorno, dataBreve, oraBreve, nomeClip, numero, inclinazioneTesto } from './dati.js';

const PAG = { w: 842, h: 595, m: 28 };          // punti tipografici; A4 orizzontale
const CORPO = 7.5, INTERLINEA = 9, SPAZIO = 3;    // testo delle celle

// Larghezze di Helvetica (millesimi di corpo) per i codici 32-126 di WinAnsi; per le lettere accentate quelle della lettera base.
const ASCII = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,
  1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,
  333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const ALTRI = { 0x80: 556, 0x85: 1000, 0x91: 222, 0x92: 222, 0x93: 333, 0x94: 333, 0x95: 350, 0x96: 556, 0x97: 1000, 0xB0: 400, 0xB7: 278, 0xD7: 584 };
const UNI_WIN = { '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '™': 0x99 };

/** Il testo nei codici di WinAnsi (un carattere per byte); ciò che non c'è diventa "?". */
function winAnsi(t) {
  let o = '';
  for (const ch of String(t ?? '').normalize('NFC')) {
    const c = ch.codePointAt(0);
    if (UNI_WIN[ch]) o += String.fromCharCode(UNI_WIN[ch]);
    else if (c === 10 || (c >= 32 && c < 127) || (c >= 0xA0 && c <= 0xFF)) o += ch;   // l'a capo passa: serve alle celle su più righe
    else o += '?';
  }
  return o;
}
function larghezzaCodice(c) {
  if (c >= 32 && c < 127) return ASCII[c - 32];
  if (ALTRI[c]) return ALTRI[c];
  if (c >= 0xC0 && c <= 0xFF) { const base = 'AAAAAAACEEEEIIIIDNOOOOOxOUUUUYTsaaaaaaaceeeeiiiidnooooo/ouuuuyty'[c - 0xC0]; return ASCII[base.charCodeAt(0) - 32]; }
  return 556;
}
/** Larghezza in punti di un testo già in WinAnsi; il grassetto è un po' più largo. */
const larghezza = (w, corpo, grassetto = false) => [...w].reduce((a, ch) => a + larghezzaCodice(ch.charCodeAt(0)), 0) * corpo / 1000 * (grassetto ? 1.08 : 1);
const esc = w => w.replace(/[\\()]/g, m => '\\' + m);

/** Va a capo dentro una cella: righe di testo in WinAnsi, nessuna più larga di max. */
function aCapo(testo, max, corpo, grassetto = false) {
  const righe = [];
  for (const par of winAnsi(testo).split('\n')) {
    let riga = '';
    for (const parola of par.split(' ')) {
      const prova = riga ? riga + ' ' + parola : parola;
      if (larghezza(prova, corpo, grassetto) <= max) { riga = prova; continue; }
      if (riga) righe.push(riga);
      riga = parola;
      while (larghezza(riga, corpo, grassetto) > max && riga.length > 1) {   // parola più lunga della cella
        let k = riga.length - 1;
        while (k > 1 && larghezza(riga.slice(0, k), corpo, grassetto) > max) k--;
        righe.push(riga.slice(0, k)); riga = riga.slice(k);
      }
    }
    righe.push(riga);
  }
  return righe;
}

const unisci = (...v) => v.filter(x => x != null && String(x).trim() !== '').join('\n');
const COLONNE = [
  { t: 'N°', w: 22, f: s => String(s.n) },
  { t: 'Ora', w: 28, f: s => oraBreve(s.ora) },
  { t: 'Scena / inq.', w: 60, f: s => unisci([s.scena, s.inquadratura].filter(Boolean).join(' / '), s.scenaDescrizione) },
  { t: 'Ciak', w: 46, f: s => unisci(s.ciakA == null ? '' : (s.ciakA > s.ciakDa ? `${s.ciakDa}–${s.ciakA}` : String(s.ciakDa)), s.buoni.length ? 'buoni ' + [...s.buoni].sort((a, b) => a - b).join(', ') : '') },
  { t: 'Clip', w: 62, f: s => unisci(nomeClip(s.rullo, s.clipDa), s.clipA != null && s.clipA !== s.clipDa ? '–' + nomeClip(s.rullo, s.clipA) : '') },
  { t: 'Lente', w: 36, f: s => (s.lente ? s.lente + (/^\d+([.,]\d+)?$/.test(s.lente.trim()) ? ' mm' : '') : '') },
  { t: 'Filtri', w: 48, f: s => s.filtri.join(', ') },
  { t: 'Alt. / incl. / dist.', w: 56, f: s => unisci(s.altezza && `h ${numero(s.altezza)} m`, inclinazioneTesto(s.inclinazione) && `incl. ${inclinazioneTesto(s.inclinazione)}°`, s.distanza && `d ${numero(s.distanza)} m`) },
  { t: 'Supporto, movimento', w: 72, f: s => unisci(s.supporto, s.movimenti.join(', ')) },
  { t: 'Camera', w: 74, f: s => { const r = s.resto; return unisci([r.fps && numero(r.fps) + ' fps', r.otturatore].filter(Boolean).join(', '), [r.iso && 'ISO ' + r.iso, r.bianco && r.bianco + ' K'].filter(Boolean).join(', '), [r.diaframma, r.fuoco && 'fuoco ' + numero(r.fuoco) + ' m'].filter(Boolean).join(', ')); } },
  { t: 'In più', w: 58, f: s => CONFIG.inPiu.filter(v => s.inPiu[v.chiave]).map(v => v.chiave === 'hdri' && s.inPiu.hdriN ? `${v.nome} ${s.inPiu.hdriN}` : v.nome).join('\n') },
  { t: 'Witness', w: 74, f: s => (s.witness.accesa ? unisci(s.witness.posizione, s.witness.lente && 'lente ' + s.witness.lente, s.witness.file && 'file ' + s.witness.file) || 'accesa' : '') },
  { t: 'Note', w: 150, f: s => s.note },
];

/** I byte del PDF del giorno; con vuota = true la stessa scheda senza setup, righe da riempire a mano. */
export function pdfGiorno(g, { vuota = false, adesso = new Date() } = {}) {
  const x0 = PAG.m, larg = PAG.w - 2 * PAG.m;
  const pagine = [];   // ogni pagina: elenco di operazioni del flusso di contenuto
  let ops, y;
  const testo = (x, yy, t, corpo = CORPO, grassetto = false) => ops.push(`BT /${grassetto ? 'F2' : 'F1'} ${corpo} Tf ${x.toFixed(2)} ${yy.toFixed(2)} Td (${esc(t)}) Tj ET`);
  const linea = (xa, ya, xb, yb) => ops.push(`${xa.toFixed(2)} ${ya.toFixed(2)} m ${xb.toFixed(2)} ${yb.toFixed(2)} l S`);

  const titolo = winAnsi(`Dati camera   ${nomeGiorno(g.numero)}   ${dataBreve(g.data)} ${(g.data || '').slice(0, 4)}${vuota ? '   scheda da compilare' : ''}`);
  const i = g.intestazione || {};
  const r = g.valori || {};
  const riga1 = [i.camera && 'Camera: ' + i.camera, i.sensore && 'Sensore: ' + i.sensore, i.codec && 'Codec: ' + i.codec, i.serieLenti && 'Lenti: ' + i.serieLenti, i.lut && 'LUT: ' + i.lut].filter(Boolean).join('    ');
  const riga2 = 'Valori del giorno: ' + [r.fps && r.fps + ' fps', r.otturatore, r.iso && 'ISO ' + r.iso, r.bianco && r.bianco + ' K', r.diaframma, r.fuoco && 'fuoco ' + r.fuoco + ' m'].filter(Boolean).join(', ');
  const riga3 = g.scene.length ? 'Scene: ' + g.scene.map(s => s.etichetta + (s.descrizione ? ' (' + s.descrizione + ')' : '')).join('   ') : '';

  function nuovaPagina() {
    ops = ['0.4 w 0 G 0 g']; pagine.push(ops);
    y = PAG.h - PAG.m - 12;
    testo(x0, y, titolo, 13, true);
    y -= 15;
    for (const t of [riga1, riga2, riga3].filter(Boolean)) for (const rr of aCapo(t, larg, 8)) { testo(x0, y, rr, 8); y -= 10; }
    y -= 4;
    // riga d'intestazione della tabella, su fondo grigio
    const alt = Math.max(...COLONNE.map(c => aCapo(c.t, c.w - 2 * SPAZIO, CORPO, true).length)) * INTERLINEA + 2 * SPAZIO;
    ops.push(`0.88 g ${x0} ${(y - alt).toFixed(2)} ${larg} ${alt.toFixed(2)} re f 0 g`);
    let x = x0;
    for (const c of COLONNE) { aCapo(c.t, c.w - 2 * SPAZIO, CORPO, true).forEach((rr, k) => testo(x + SPAZIO, y - SPAZIO - CORPO - k * INTERLINEA + 1, rr, CORPO, true)); x += c.w; }
    riga(y, alt);
    y -= alt;
  }
  function riga(yTop, alt) {   // bordi di una riga della tabella
    linea(x0, yTop, x0 + larg, yTop); linea(x0, yTop - alt, x0 + larg, yTop - alt);
    let x = x0; for (const c of COLONNE) { linea(x, yTop, x, yTop - alt); x += c.w; } linea(x, yTop, x, yTop - alt);
  }
  const fondo = PAG.m + 14;
  nuovaPagina();
  if (vuota) {
    const alt = 30;
    while (y - alt >= fondo) { riga(y, alt); y -= alt; }
  } else {
    for (const s of [...g.setup].sort((a, b) => a.n - b.n)) {
      const celle = COLONNE.map(c => aCapo(c.f(s), c.w - 2 * SPAZIO, CORPO));
      const alt = Math.max(1, ...celle.map(c => c.length)) * INTERLINEA + 2 * SPAZIO;
      if (y - alt < fondo) nuovaPagina();
      let x = x0;
      celle.forEach((cella, k) => { cella.forEach((rr, j) => testo(x + SPAZIO, y - SPAZIO - CORPO - j * INTERLINEA + 1, rr)); x += COLONNE[k].w; });
      riga(y, alt);
      y -= alt;
    }
    if (!g.setup.length) testo(x0, y - 14, winAnsi('Nessun setup in questo giorno.'), 9);
  }
  const quando = winAnsi(`Esportato il ${adesso.getDate()} ${['gen','feb','mar','apr','mag','giu','lug','ago','set','ott','nov','dic'][adesso.getMonth()]} alle ${String(adesso.getHours()).padStart(2, '0')}:${String(adesso.getMinutes()).padStart(2, '0')}`);
  pagine.forEach((p, k) => {
    ops = p;
    testo(x0, PAG.m, quando, 7);
    const n = winAnsi(`pagina ${k + 1} di ${pagine.length}`);
    testo(PAG.w - PAG.m - larghezza(n, 7), PAG.m, n, 7);
  });
  return scriviPdf(pagine.map(p => p.join('\n')));
}

/** Oggetti, tabella xref e trailer: un PDF 1.4 minimo, leggibile da ogni lettore. */
function scriviPdf(flussi) {
  const ogg = [];   // testo di ogni oggetto, numerati da 1
  const nPagine = flussi.length;
  // 1 catalogo, 2 albero delle pagine, 3 e 4 font; poi per ogni pagina: pagina e contenuto
  const idPag = flussi.map((_, k) => 5 + 2 * k);
  ogg[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  ogg[2] = `<< /Type /Pages /Count ${nPagine} /Kids [${idPag.map(n => n + ' 0 R').join(' ')}] >>`;
  ogg[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  ogg[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  flussi.forEach((f, k) => {
    ogg[idPag[k]] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAG.w} ${PAG.h}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${idPag[k] + 1} 0 R >>`;
    ogg[idPag[k] + 1] = `<< /Length ${f.length} >>\nstream\n${f}\nendstream`;
  });
  let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  const pos = [];
  for (let n = 1; n < ogg.length; n++) { pos[n] = out.length; out += `${n} 0 obj\n${ogg[n]}\nendobj\n`; }
  const xref = out.length;
  out += `xref\n0 ${ogg.length}\n0000000000 65535 f \n` + pos.slice(1).map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('');
  out += `trailer\n<< /Size ${ogg.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const byte = new Uint8Array(out.length);
  for (let k = 0; k < out.length; k++) byte[k] = out.charCodeAt(k) & 0xFF;
  return byte;
}
