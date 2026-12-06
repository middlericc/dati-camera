// Dati camera: l'interfaccia. Tre luoghi: Oggi (i setup del giorno), Setup (la scheda), Giorno e dati (preparare, esportare, stato).
// Ogni tocco salva subito sul telefono; i testi si salvano mentre si scrive (al più 0,4 s dopo l'ultima lettera).
import { CONFIG } from './config.js';
import * as D from './dati.js';
import { pdfGiorno } from './pdf.js';

// L'aiuto di ogni campo: un tocco sull'etichetta, una riga. Viene dalla legenda della scheda di carta.
const AIUTI = {
  setup: 'Un setup è una posizione di camera: lente, posizione, altezza o impostazioni nuove vogliono un setup nuovo. I ciak dello stesso setup stanno insieme.',
  scena: 'Le scene del giorno, caricate la mattina in Giorno e dati. Sono etichette: 17a, 82b.',
  inquadratura: 'Il numero o la lettera dell\'inquadratura, come sul ciak. + e − la fanno avanzare.',
  ciak: 'Ogni ripresa dello stesso setup. Il prossimo lo segni con + Ciak, in basso; tocca un ciak per segnarlo buono.',
  rullo: 'Il nome che la macchina dà a ogni carico di card (per esempio A001). Resta quello finché non lo cambi.',
  clip: 'Il nome sul display o sul ciak (per esempio C012): il nome intero è rullo più clip, A001C012. Avanza da solo a ogni ciak.',
  lente: 'Focale (mm) e, se serve, numero di serie; per uno zoom la focale letta sulla ghiera, inizio e fine se cambia nel ciak.',
  filtri: 'ND, diffusione, polarizzatore: la diffusione cambia il compositing.',
  altezza: 'Da terra al centro della lente, con il metro laser o la rotella.',
  inclinazione: 'Inclinometro appoggiato a una superficie piana della camera, parallela alla lente. Su è verso l\'alto.',
  distanza: 'Dal segno del piano sensore (il cerchietto tagliato da una linea sul fianco della camera) al soggetto o al punto dell\'effetto.',
  supporto: 'Su cosa sta la camera.',
  movimento: 'Cosa fa la camera nel ciak; anche più di uno.',
  inPiu: 'Ciò che giri per gli effetti oltre al ciak: clean plate (il set vuoto, stessa inquadratura), sfere e checker, HDRI con il suo numero, misure o schizzo, foto.',
  note: 'L\'effetto previsto; cosa è andato storto (marker coperto, luce cambiata, riflesso).',
  resto: 'fps, otturatore, ISO e bianco stanno già nei metadati della clip: qui partono dai valori del giorno, cambiali solo se sono diversi. Diaframma e fuoco li dice il 1° assistente.',
  witness: 'Una seconda camera che riprende la scena da un altro punto, come riferimento per gli effetti.',
};
const NOMI_RESTO = [['fps', 'fps', 'decimal'], ['otturatore', 'Otturatore', 'text'], ['iso', 'ISO', 'numeric'], ['bianco', 'Bianco (K)', 'numeric'], ['diaframma', 'Diaframma', 'text'], ['fuoco', 'Fuoco (m)', 'decimal']];
const NOMI_INTESTAZIONE = [['camera', 'Camera e modello'], ['sensore', 'Sensore e risoluzione'], ['codec', 'Codec'], ['serieLenti', 'Serie di lenti'], ['lut', 'LUT o look']];

// ---------- dove stanno i dati ----------
function memoriaFinta() { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; }
const locale = (() => { try { const s = window.localStorage; s.setItem('datiCamera.prova', '1'); s.removeItem('datiCamera.prova'); return s; } catch { return null; } })();
const deposito = locale || memoriaFinta();
let esempio = deposito.getItem(D.CHIAVI.modo) === 'esempio';
let archivio, dati, avvisoCarica = null;
let esitoSalvataggio = { ok: true, quando: null, errore: null };
function apri() {
  archivio = new D.Archivio(deposito, esempio);
  const r = archivio.carica();
  dati = r.dati; avvisoCarica = r.avviso;
  if (!locale) avvisoCarica = 'Questo browser non lascia salvare sul telefono: i dati restano solo finché la pagina è aperta. Esporta una copia completa prima di chiuderla.';
}
apri();

let timerTesto = null;
function salva() {
  clearTimeout(timerTesto); timerTesto = null;
  const r = archivio.salva(dati);
  esitoSalvataggio = r.ok ? { ok: true, quando: new Date(), errore: null } : { ok: false, quando: esitoSalvataggio.quando, errore: r.errore };
  mostraAvviso(); aggiornaSalvato();
  if (r.ok) chiediPersistenza();
  return r.ok;
}
const salvaPresto = () => { clearTimeout(timerTesto); timerTesto = setTimeout(salva, 400); };
const salvaSeInAttesa = () => { if (timerTesto) salva(); };
addEventListener('pagehide', salvaSeInAttesa);
document.addEventListener('visibilitychange', () => { if (document.hidden) salvaSeInAttesa(); });

let persistenzaChiesta = false;
function chiediPersistenza() {
  if (persistenzaChiesta) return; persistenzaChiesta = true;
  try {
    if (navigator.storage && navigator.storage.persist && deposito.getItem('datiCamera.persistenza') !== 'chiesta')
      navigator.storage.persist().then(() => { try { deposito.setItem('datiCamera.persistenza', 'chiesta'); } catch {} }).catch(() => {});
  } catch {}
}

// ---------- attrezzi della pagina ----------
const $ = s => document.querySelector(s);
function el(tag, props = {}, ...figli) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'testo') e.textContent = v;
    else if (k === 'value') e.value = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && typeof v !== 'string') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const f of figli.flat()) if (f != null && f !== false) e.append(f instanceof Node ? f : String(f));
  return e;
}
const oraLunga = d => `${D.pad(d.getHours())}:${D.pad(d.getMinutes())}:${D.pad(d.getSeconds())}`;
function dataLunga(iso) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(iso || '');
  if (!m) return 'senza data';
  try { return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }); } catch { return D.dataBreve(iso); }
}
const clipTesto = s => (s.clipDa == null ? '' : D.nomeClip(s.rullo, s.clipDa) + (s.clipA != null && s.clipA !== s.clipDa ? '–C' + D.pad(s.clipA, 3) : ''));
function ciakTesto(s) {
  const l = D.elencoCiak(s);
  if (!l.length) return 'nessun ciak';
  const r = l.length > 1 ? `ciak ${l[0]}–${l[l.length - 1]}` : `ciak ${l[0]}`;
  return s.buoni.length ? `${r} (buoni ${[...s.buoni].sort((a, b) => a - b).join(', ')})` : r;
}
const restoTesto = r => [r.fps && r.fps + ' fps', r.otturatore, r.iso && 'ISO ' + r.iso, r.bianco && r.bianco + ' K', r.diaframma, r.fuoco && 'fuoco ' + r.fuoco + ' m'].filter(Boolean).join(', ');
function trovaSetup(id) { for (const g of dati.giorni) { const s = g.setup.find(x => x.id === id); if (s) return { g, s }; } return null; }

// stato dell'interfaccia che non è un dato: aiuti aperti, blocchi aperti
const ui = { aiuto: new Set(), aperti: new Set(), altra: null };

// ---------- luoghi ----------
function luogo() { const h = decodeURIComponent(location.hash.slice(1)); if (h.startsWith('setup/')) return { nome: 'setup', id: h.slice(6) }; if (h === 'giorno') return { nome: 'giorno' }; return { nome: 'oggi' }; }
function vai(h) { ui.altra = null; if (location.hash === '#' + h) { disegna(); scrollTo(0, 0); } else location.hash = h; }
addEventListener('hashchange', () => { salvaSeInAttesa(); ui.altra = null; disegna(); scrollTo(0, 0); });
function disegna() {
  const l = luogo();
  const r = l.nome === 'setup' ? luogoSetup(l.id) : l.nome === 'giorno' ? luogoGiorno() : luogoOggi();
  $('#schermo').replaceChildren(...r.contenuto.filter(Boolean));
  $('#barra').replaceChildren(...(r.barra || []));
  document.body.dataset.luogo = l.nome;
  mostraAvviso(); aggiornaSalvato();
  if (l.nome === 'giorno') aggiornaStato();
}
function ridisegna() { const y = scrollY; disegna(); scrollTo(0, y); }
function cambia(f) { f(); salva(); ridisegna(); }

function strisciaEsempio() {
  if (!esempio) return null;
  return el('div', { class: 'striscia' }, el('p', { testo: 'Dati di esempio: i tuoi dati restano dove sono.' }), el('button', { class: 'tasto', onclick: esciEsempio, testo: 'Togli' }));
}

// ---------- Oggi ----------
function luogoOggi() {
  const g = D.giornoAttivo(dati);
  if (!g) {
    return {
      contenuto: [
        el('header', { class: 'testa' }, el('div', { class: 'riempi' }, el('h1', { testo: 'Dati camera' }), el('p', { class: 'sotto', testo: 'Un setup alla volta, anche senza rete.' }))),
        strisciaEsempio(),
        el('div', { class: 'vuoto-grande' },
          el('h2', { testo: 'Prepara il giorno' }),
          el('p', { testo: 'Una volta, la mattina: numero del giorno, scene, lenti e valori. Poi i setup si prendono a tocchi.' }),
          el('button', { class: 'tasto largo piano', onclick: entraEsempio, testo: 'Prova con dati di esempio' })),
      ],
      barra: [el('button', { class: 'tasto primo', onclick: primoGiorno, testo: 'Prepara il giorno' })],
    };
  }
  const ultimo = dati.giorni[dati.giorni.length - 1];
  const setup = [...g.setup].sort((a, b) => b.n - a.n);
  return {
    contenuto: [
      el('header', { class: 'testa' },
        el('div', { class: 'riempi' }, el('h1', { testo: D.nomeGiorno(g.numero) }), el('p', { class: 'sotto', testo: dataLunga(g.data) })),
        el('button', { class: 'tasto', onclick: () => vai('giorno'), testo: 'Giorno e dati' })),
      strisciaEsempio(),
      g !== ultimo ? el('div', { class: 'striscia' }, el('p', { testo: 'Stai guardando un giorno passato.' }), el('button', { class: 'tasto', onclick: () => cambia(() => { dati.giornoAttivo = ultimo.id; }), testo: 'Vai a ' + D.nomeGiorno(ultimo.numero) })) : null,
      setup.length
        ? el('div', { class: 'lista' }, setup.map(rigaSetup))
        : el('div', { class: 'vuoto-grande' }, el('h2', { testo: 'Nessun setup ancora' }), el('p', { testo: 'Il primo lo prendi con Nuovo setup, qui sotto. L\'ora la prende da solo.' })),
    ],
    barra: [
      el('button', { class: 'tasto', id: 'come', disabled: !g.setup.length, onclick: () => nuovo(true), testo: 'Come il precedente' }),
      el('button', { class: 'tasto primo', id: 'nuovo', onclick: () => nuovo(false), testo: 'Nuovo setup' }),
    ],
  };
}
function rigaSetup(s) {
  const titolo = s.scena ? `Scena ${s.scena}` + (s.inquadratura ? `, inq. ${s.inquadratura}` : '') : 'Scena da scegliere';
  return el('button', { class: 'riga-setup', 'data-setup': s.id, onclick: () => vai('setup/' + s.id) },
    el('span', { class: 'n', testo: String(s.n) }),
    el('span', {},
      el('div', { testo: titolo }),
      clipTesto(s) ? el('div', { class: 'clip', testo: clipTesto(s) }) : null,
      el('div', { class: 'dett', testo: [s.lente && s.lente + ' mm', ciakTesto(s)].filter(Boolean).join(', ') })),
    el('span', { class: 'ora', testo: D.oraBreve(s.ora) }));
}
function primoGiorno() { D.creaGiorno(dati); salva(); vai('giorno'); }
function nuovo(come) {
  salvaSeInAttesa();
  const s = D.nuovoSetup(dati, new Date(), come);
  salva(); ui.aiuto.clear(); ui.aperti.clear();
  vai('setup/' + s.id);
}

// ---------- Setup ----------
function sezione(chiave, nome, ...corpo) {
  const aperto = ui.aiuto.has(chiave);
  return el('section', { class: 'sezione', 'data-campo': chiave },
    el('button', { class: 'etichetta', 'aria-expanded': String(aperto), onclick: () => { aperto ? ui.aiuto.delete(chiave) : ui.aiuto.add(chiave); ridisegna(); } },
      nome, el('span', { class: 'q', 'aria-hidden': 'true', testo: '?' })),
    aperto ? el('p', { class: 'aiuto', testo: AIUTI[chiave] }) : null,
    ...corpo);
}
const scelta = (contenuto, premuto, fai, cls = '', extra = {}) => el('button', { class: 'scelta ' + cls, 'aria-pressed': String(!!premuto), onclick: fai, ...extra }, contenuto);
/** Un campo già compilato si riscrive con un tocco e il nuovo valore: al fuoco tiene il testo selezionato (altrimenti si scriverebbe in coda). */
const selezionaTutto = e => { const i = e.target; setTimeout(() => { try { i.setSelectionRange(0, i.value.length); } catch {} }, 0); };
function campo(valore, scrivi, { tipo = 'text', modo = 'text', cls = '', segnaposto = '', id = null, dopo = null } = {}) {
  return el('input', {
    class: 'campo ' + cls, type: tipo, inputmode: modo, value: valore ?? '', placeholder: segnaposto, id,
    autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done',
    oninput: e => { scrivi(e.target.value); salvaPresto(); if (dopo) dopo(); },
    onchange: () => salva(),
    onfocus: selezionaTutto,
    onkeydown: e => { if (e.key === 'Enter') e.target.blur(); },
  });
}
/** "+ Altra": un campo per un valore che non è tra i tasti; finisce anche nell'elenco del giorno. */
function altra(chiave, segnaposto, usa) {
  if (ui.altra !== chiave) return scelta('+ Altra', false, () => { ui.altra = chiave; ridisegna(); setTimeout(() => $('#altra')?.focus(), 30); }, 'nuova');
  let v = '';
  const ok = () => { const t = v.trim(); ui.altra = null; if (t) cambia(() => usa(t)); else ridisegna(); };
  return el('div', { class: 'fila' },
    el('input', { class: 'campo cresce', id: 'altra', placeholder: segnaposto, autocomplete: 'off', enterkeyhint: 'done', oninput: e => { v = e.target.value; }, onkeydown: e => { if (e.key === 'Enter') ok(); } }),
    el('button', { class: 'tasto primo', onclick: ok, testo: 'Usa' }));
}
function display(s) {
  return s.clipDa == null
    ? [el('div', { class: 'vuoto', testo: (s.rullo || '····') + 'C···' }), el('div', { class: 'chi', testo: 'Rullo e clip qui sotto, per legare i dati al girato.' })]
    : [el('div', { class: 'nome' }, D.nomeClip(s.rullo, s.clipDa), s.clipA != null && s.clipA !== s.clipDa ? el('span', { class: 'fino', testo: '–C' + D.pad(s.clipA, 3) }) : null),
       el('div', { class: 'chi', testo: ciakTesto(s) })];
}
const aggiornaDisplay = s => { const d = $('#display'); if (d) d.replaceChildren(...display(s)); };

function luogoSetup(id) {
  const t = trovaSetup(id);
  if (!t) { setTimeout(() => vai('oggi'), 0); return { contenuto: [el('p', { class: 'attesa', testo: 'Questo setup non c\'è più: forse è nel cestino.' })] }; }
  const { g, s } = t;
  const scenaScelta = g.scene.find(x => x.etichetta === s.scena);
  const sceneTasti = [...g.scene];
  if (s.scena && !scenaScelta) sceneTasti.unshift({ etichetta: s.scena, descrizione: s.scenaDescrizione, nota: '' });
  const lenti = [...g.lenti]; if (s.lente && !lenti.includes(s.lente)) lenti.push(s.lente);
  const filtri = [...g.filtri]; for (const f of s.filtri) if (!filtri.includes(f)) filtri.push(f);
  const ciak = D.elencoCiak(s);
  const prossimo = s.ciakA == null ? s.ciakDa : s.ciakA + 1;
  const piuVerso = (v, e) => ({ verso: v, gradi: e.gradi });

  const contenuto = [
    el('header', { class: 'testa ferma' },
      el('div', { class: 'riempi' },
        el('h1', { testo: 'Setup ' + s.n }),
        el('p', { class: 'sotto', testo: `ore ${D.oraBreve(s.ora)}` + (g.id !== dati.giornoAttivo ? `, ${D.nomeGiorno(g.numero)}` : '') })),
      el('span', { class: 'salvato', id: 'salvato' })),
    strisciaEsempio(),
    el('div', { class: 'display', id: 'display' }, display(s)),

    sezione('scena', 'Scena',
      sceneTasti.length ? el('div', { class: 'scelte scene' },
        sceneTasti.map(sc => scelta([el('span', { class: 'grande', testo: sc.etichetta }), sc.descrizione ? el('span', { class: 'piccolo', testo: sc.descrizione }) : null],
          s.scena === sc.etichetta, () => cambia(() => { if (s.scena === sc.etichetta) { s.scena = ''; s.scenaDescrizione = ''; } else { s.scena = sc.etichetta; s.scenaDescrizione = sc.descrizione || ''; } })))) :
        el('p', { class: 'spiega', testo: 'Nessuna scena nel giorno: caricale in Giorno e dati, o scrivila qui.' }),
      el('div', { class: 'scelte' }, altra('scena', 'Etichetta, per esempio 17a', v => { if (!g.scene.some(x => x.etichetta === v)) g.scene.push({ etichetta: v, descrizione: '', nota: '' }); s.scena = v; s.scenaDescrizione = ''; })),
      scenaScelta && scenaScelta.nota ? el('p', { class: 'nota-scena', testo: scenaScelta.nota }) : null),

    sezione('inquadratura', 'Inquadratura',
      el('div', { class: 'fila' },
        el('button', { class: 'tasto passo', 'aria-label': 'Inquadratura prima', onclick: () => cambia(() => { s.inquadratura = D.decrementa(s.inquadratura); }), testo: '−' }),
        el('div', { class: 'cresce' }, campo(s.inquadratura, v => { s.inquadratura = v.trim(); }, { cls: 'numero', segnaposto: '1' })),
        el('button', { class: 'tasto passo', 'aria-label': 'Inquadratura dopo', onclick: () => cambia(() => { s.inquadratura = D.incrementa(s.inquadratura); }), testo: '+' }))),

    sezione('ciak', 'Ciak',
      ciak.length ? el('div', { class: 'scelte', id: 'ciak' }, ciak.map(n => scelta(String(n), s.buoni.includes(n), () => cambia(() => { s.buoni = s.buoni.includes(n) ? s.buoni.filter(b => b !== n) : [...s.buoni, n]; }), 'ciak'))) : null,
      el('p', { class: 'spiega', testo: ciak.length ? 'Tocca un ciak per segnarlo buono.' : 'Nessun ciak ancora: il primo lo segni con + Ciak, in basso.' }),
      el('div', { class: 'fila' },
        el('span', { class: 'piccola', testo: 'Parte dal' }),
        el('div', { class: 'cresce' }, el('input', { class: 'campo numero', inputmode: 'numeric', value: String(s.ciakDa), enterkeyhint: 'done', 'aria-label': 'Primo ciak', onfocus: selezionaTutto,
          onkeydown: e => { if (e.key === 'Enter') e.target.blur(); },
          onchange: e => { const v = parseInt(e.target.value, 10); if (v >= 1 && v !== s.ciakDa) cambia(() => { const d = v - s.ciakDa; s.ciakDa = v; if (s.ciakA != null) s.ciakA += d; s.buoni = s.buoni.map(b => b + d); }); else e.target.value = String(s.ciakDa); } })),
        el('button', { class: 'tasto', disabled: !ciak.length, onclick: () => cambia(() => D.togliCiak(s)), testo: 'Togli l\'ultimo' }))),

    sezione('rullo', 'Rullo',
      el('div', { class: 'fila' },
        el('div', { class: 'cresce' }, campo(s.rullo, v => { s.rullo = v.trim().toUpperCase(); }, { cls: 'codice', segnaposto: 'A001', dopo: () => aggiornaDisplay(s) })),
        el('button', { class: 'tasto', onclick: () => cambia(() => { s.rullo = D.incrementa(s.rullo || 'A000'); s.clipDa = 1; s.clipA = s.ciakA == null ? null : 1 + s.ciakA - s.ciakDa; }), testo: 'Card nuova' })),
      el('p', { class: 'spiega', testo: 'Card nuova: il rullo avanza di uno e la clip riparte da C001.' })),

    sezione('clip', 'Clip',
      rigaClip('primo ciak', s.clipDa,
        v => { const d = v - (s.clipDa ?? v); s.clipDa = v; if (s.clipA != null) s.clipA += d; },
        () => cambia(() => { if (s.clipDa != null && s.clipDa > 1) { s.clipDa--; if (s.clipA != null) s.clipA--; } }),
        () => cambia(() => { if (s.clipDa == null) { s.clipDa = 1; if (s.ciakA != null) s.clipA = 1 + s.ciakA - s.ciakDa; } else { s.clipDa++; if (s.clipA != null) s.clipA++; } }), s),
      s.ciakA != null && s.ciakA > s.ciakDa && s.clipDa != null ? rigaClip('ultimo ciak', s.clipA ?? s.clipDa,
        v => { s.clipA = Math.max(v, s.clipDa); },
        () => cambia(() => { if ((s.clipA ?? s.clipDa) > s.clipDa) s.clipA = (s.clipA ?? s.clipDa) - 1; }),
        () => cambia(() => { s.clipA = (s.clipA ?? s.clipDa) + 1; }), s) : null),

    sezione('lente', 'Lente (mm)',
      el('div', { class: 'scelte', id: 'lenti' }, lenti.map(l => scelta(l, s.lente === l, () => cambia(() => { s.lente = s.lente === l ? '' : l; }))),
        altra('lente', 'Focale, per esempio 40', v => { if (!g.lenti.includes(v)) g.lenti.push(v); s.lente = v; }))),

    sezione('filtri', 'Filtri',
      el('div', { class: 'scelte' }, filtri.map(f => scelta(f, s.filtri.includes(f), () => cambia(() => { s.filtri = s.filtri.includes(f) ? s.filtri.filter(x => x !== f) : [...s.filtri, f]; }))),
        altra('filtri', 'Filtro, per esempio ND 1.5', v => { if (!g.filtri.includes(v)) g.filtri.push(v); if (!s.filtri.includes(v)) s.filtri.push(v); }))),

    sezione('altezza', 'Altezza',
      el('div', { class: 'fila' }, el('div', { class: 'cresce' }, campo(s.altezza, v => { s.altezza = v.trim(); }, { modo: 'decimal', cls: 'numero', segnaposto: '1,50', id: 'altezza' })), el('span', { class: 'unita', testo: 'm' }))),

    sezione('inclinazione', 'Inclinazione',
      el('div', { class: 'scelte' },
        scelta('Su', s.inclinazione.verso === 'su', () => cambia(() => { s.inclinazione = piuVerso(s.inclinazione.verso === 'su' ? '' : 'su', s.inclinazione); })),
        scelta('In bolla', s.inclinazione.verso === 'bolla', () => cambia(() => { s.inclinazione = s.inclinazione.verso === 'bolla' ? { verso: '', gradi: '' } : { verso: 'bolla', gradi: '0' }; })),
        scelta('Giù', s.inclinazione.verso === 'giu', () => cambia(() => { s.inclinazione = piuVerso(s.inclinazione.verso === 'giu' ? '' : 'giu', s.inclinazione); }))),
      s.inclinazione.verso === 'bolla' ? null : el('div', { class: 'fila' },
        el('div', { class: 'cresce' }, campo(s.inclinazione.gradi, v => { s.inclinazione.gradi = v.trim().replace(/^[-+]/, ''); }, { modo: 'decimal', cls: 'numero', segnaposto: 'gradi' })), el('span', { class: 'unita', testo: '°' }))),

    sezione('distanza', 'Distanza',
      el('div', { class: 'fila' }, el('div', { class: 'cresce' }, campo(s.distanza, v => { s.distanza = v.trim(); }, { modo: 'decimal', cls: 'numero', segnaposto: '3,00' })), el('span', { class: 'unita', testo: 'm' }))),

    sezione('supporto', 'Supporto',
      el('div', { class: 'scelte' }, CONFIG.supporti.map(v => scelta(v, s.supporto === v, () => cambia(() => { s.supporto = s.supporto === v ? '' : v; }))))),

    sezione('movimento', 'Movimento',
      el('div', { class: 'scelte' }, CONFIG.movimenti.map(v => scelta(v, s.movimenti.includes(v), () => cambia(() => { s.movimenti = s.movimenti.includes(v) ? s.movimenti.filter(x => x !== v) : [...s.movimenti, v]; }))))),

    sezione('inPiu', 'Materiale in più',
      el('div', { class: 'scelte' }, CONFIG.inPiu.map(v => scelta(v.nome, s.inPiu[v.chiave], () => cambia(() => {
        s.inPiu[v.chiave] = !s.inPiu[v.chiave];
        if (v.chiave === 'hdri' && s.inPiu.hdri && !s.inPiu.hdriN) s.inPiu.hdriN = D.prossimoHdri(dati);
      })))),
      s.inPiu.hdri ? el('div', { class: 'fila' }, el('span', { class: 'piccola', testo: 'HDRI n°' }), el('div', { class: 'cresce' }, campo(s.inPiu.hdriN, v => { s.inPiu.hdriN = v.trim(); }, { modo: 'numeric', cls: 'numero' }))) : null),

    sezione('note', 'Note',
      el('textarea', { class: 'campo', rows: 3, placeholder: 'Effetto previsto, cosa è andato storto…', value: s.note, oninput: e => { s.note = e.target.value; salvaPresto(); }, onchange: () => salva() }),
      el('p', { class: 'spiega', testo: 'Per dettare, il microfono della tastiera.' })),

    blocco('resto', 'Il resto', restoTesto(s.resto) || 'da scrivere',
      el('p', { class: 'spiega', testo: AIUTI.resto }),
      el('div', { class: 'griglia' }, NOMI_RESTO.map(([k, nome, modo]) => el('label', {}, nome, campo(s.resto[k], v => { s.resto[k] = v; }, { modo })))),
      el('div', { class: 'fila' }, el('button', { class: 'tasto largo', onclick: () => cambia(() => { s.resto = { ...g.valori }; }), testo: 'Torna ai valori del giorno' }))),

    blocco('witness', 'Witness camera', s.witness.accesa ? 'accesa' : 'spenta',
      el('p', { class: 'spiega', testo: AIUTI.witness }),
      el('div', { class: 'scelte' },
        scelta('Spenta', !s.witness.accesa, () => cambia(() => { s.witness.accesa = false; })),
        scelta('Accesa', s.witness.accesa, () => cambia(() => { s.witness.accesa = true; }))),
      s.witness.accesa ? el('div', { class: 'pila' },
        el('label', { class: 'piccola' }, 'Posizione', campo(s.witness.posizione, v => { s.witness.posizione = v; }, { segnaposto: 'dove sta, rispetto alla camera' })),
        el('label', { class: 'piccola' }, 'Lente', campo(s.witness.lente, v => { s.witness.lente = v; }, { modo: 'decimal', segnaposto: 'mm' })),
        el('label', { class: 'piccola' }, 'Nome del file', campo(s.witness.file, v => { s.witness.file = v.trim(); }, { cls: 'codice', segnaposto: 'W001' }))) : null),

    el('div', { class: 'blocco' }, el('button', { class: 'tasto rischio largo', onclick: () => cestina(g, s), testo: 'Sposta nel cestino' })),
  ];
  return {
    contenuto,
    barra: [
      el('button', { class: 'tasto', onclick: () => vai('oggi'), testo: '‹ Oggi' }),
      el('button', { class: 'tasto primo', id: 'piu-ciak', onclick: () => cambia(() => D.aggiungiCiak(s)), testo: '+ Ciak ' + prossimo }),
    ],
  };
}
function rigaClip(nome, valore, scrivi, meno, piu, s) {
  return el('div', { class: 'fila' },
    el('span', { class: 'piccola', testo: nome }),
    el('button', { class: 'tasto passo', 'aria-label': nome + ': clip prima', onclick: meno, testo: '−' }),
    el('div', { class: 'cresce fila' }, el('span', { class: 'unita', testo: 'C' }),
      el('input', { class: 'campo codice', inputmode: 'numeric', value: valore == null ? '' : D.pad(valore, 3), placeholder: '001', enterkeyhint: 'done', 'aria-label': nome + ': numero della clip', onfocus: selezionaTutto,
        oninput: e => { const v = parseInt(e.target.value, 10); if (v >= 1) { scrivi(v); salvaPresto(); aggiornaDisplay(s); } },
        onchange: () => { salva(); ridisegna(); }, onkeydown: e => { if (e.key === 'Enter') e.target.blur(); } })),
    el('button', { class: 'tasto passo', 'aria-label': nome + ': clip dopo', onclick: piu, testo: '+' }));
}
function blocco(chiave, titolo, riassunto, ...dentro) {
  return el('details', { class: 'chiuso', 'data-campo': chiave, open: ui.aperti.has(chiave), ontoggle: e => { e.target.open ? ui.aperti.add(chiave) : ui.aperti.delete(chiave); } },
    el('summary', {}, el('span', { class: 'titolo', testo: titolo }), el('span', { class: 'riassunto', testo: riassunto })),
    el('div', { class: 'dentro' }, ...dentro));
}
function cestina(g, s) {
  D.eliminaSetup(dati, g.id, s.id); salva();
  vai('oggi');
  tosta(`Setup ${s.n} nel cestino.`, { nome: 'Riprendi', fai: () => { D.riprendiSetup(dati, s.id); salva(); ridisegna(); } });
}

// ---------- Giorno e dati ----------
function luogoGiorno() {
  const g = D.giornoAttivo(dati);
  const barra = [el('button', { class: 'tasto', onclick: () => vai('oggi'), testo: '‹ Oggi' })];
  const testa = el('header', { class: 'testa' }, el('div', { class: 'riempi' }, el('h1', { testo: 'Giorno e dati' }), g ? el('p', { class: 'sotto', testo: `${D.nomeGiorno(g.numero)}, ${dataLunga(g.data)}` }) : null));
  if (!g) return { contenuto: [testa, strisciaEsempio(), el('div', { class: 'blocco' }, el('button', { class: 'tasto primo largo', onclick: primoGiorno, testo: 'Comincia il primo giorno' })), bloccoProva(), bloccoStato()], barra };
  const lista = (chiave, nome, segnaposto) => {
    let v = '';
    const aggiungi = () => { const t = v.trim(); if (t && !g[chiave].includes(t)) cambia(() => g[chiave].push(t)); };
    return el('div', { class: 'blocco', 'data-blocco': chiave },
      el('h2', { testo: nome }),
      el('div', { class: 'scelte' }, g[chiave].map(x => el('button', { class: 'scelta', 'aria-label': `Togli ${x}`, onclick: () => cambia(() => { g[chiave] = g[chiave].filter(y => y !== x); }) }, x, el('span', { class: 'piccolo', testo: 'togli' })))),
      el('div', { class: 'fila' },
        el('input', { class: 'campo cresce', placeholder: segnaposto, autocomplete: 'off', enterkeyhint: 'done', oninput: e => { v = e.target.value; }, onkeydown: e => { if (e.key === 'Enter') aggiungi(); } }),
        el('button', { class: 'tasto', onclick: aggiungi, testo: 'Aggiungi' })));
  };
  let nuovaScena = { etichetta: '' };
  const aggiungiScena = () => { const t = nuovaScena.etichetta.trim(); if (t && !g.scene.some(x => x.etichetta === t)) cambia(() => g.scene.push({ etichetta: t, descrizione: '', nota: '' })); };
  const ultimo = dati.giorni[dati.giorni.length - 1];
  const vecchiaCopia = deposito.getItem(D.CHIAVI.primaDelRipristino);
  return {
    contenuto: [
      testa, strisciaEsempio(),
      el('div', { class: 'blocco', 'data-blocco': 'giorno' },
        el('h2', { testo: 'Il giorno' }),
        el('div', { class: 'griglia' },
          el('label', {}, 'Giorno n°', campo(String(g.numero), v => { const n = parseInt(v, 10); if (n >= 0) g.numero = n; }, { modo: 'numeric', cls: 'numero', id: 'giorno-n' })),
          el('label', {}, 'Data', el('input', { class: 'campo', type: 'date', value: g.data, onchange: e => cambia(() => { g.data = e.target.value; }) }))),
        dati.giorni.length > 1 ? el('div', { class: 'scelte' }, el('p', { class: 'spiega', testo: 'Giorni salvati: tocca per aprirne uno.' }), dati.giorni.map(x => scelta([D.nomeGiorno(x.numero), el('span', { class: 'piccolo', testo: `${D.dataBreve(x.data)}, ${x.setup.length} setup` })], x.id === g.id, () => cambia(() => { dati.giornoAttivo = x.id; })))) : null,
        el('div', { class: 'pila' },
          el('p', { class: 'spiega', testo: g === ultimo ? '' : 'Stai guardando un giorno passato: i setup nuovi finiscono qui.' }),
          el('button', { class: 'tasto largo', onclick: foglioNuovoGiorno, testo: 'Comincia un giorno nuovo' }),
          !g.setup.length && dati.giorni.length > 1 ? el('button', { class: 'tasto rischio largo', onclick: () => cambia(() => { dati.giorni = dati.giorni.filter(x => x !== g); dati.giornoAttivo = dati.giorni[dati.giorni.length - 1].id; }), testo: 'Togli questo giorno (è vuoto)' }) : null)),
      el('div', { class: 'blocco', 'data-blocco': 'scene' },
        el('h2', { testo: 'Scene del giorno' }),
        el('button', { class: 'tasto largo', id: 'carica-scene', onclick: foglioScene, testo: 'Carica le scene del giorno' }),
        el('div', { class: 'elenco-scene' },
          g.scene.length ? null : el('p', { class: 'spiega', testo: 'Nessuna scena: caricale dall\'ordine del giorno o scrivile qui sotto. Sono etichette: 17a, 82b.' }),
          g.scene.map(sc => el('div', { class: 'voce' },
            el('div', { class: 'testo' }, el('div', { class: 'forte', testo: sc.etichetta }), sc.descrizione ? el('div', { class: 'tenue', testo: sc.descrizione }) : null, sc.nota ? el('div', { testo: sc.nota }) : null),
            el('button', { class: 'togli', 'aria-label': 'Togli la scena ' + sc.etichetta, onclick: () => cambia(() => { g.scene = g.scene.filter(x => x !== sc); }), testo: 'Togli' })))),
        el('div', { class: 'fila' },
          el('input', { class: 'campo cresce', placeholder: 'Scena, per esempio 17a', autocomplete: 'off', enterkeyhint: 'done', oninput: e => { nuovaScena.etichetta = e.target.value; }, onkeydown: e => { if (e.key === 'Enter') aggiungiScena(); } }),
          el('button', { class: 'tasto', onclick: aggiungiScena, testo: 'Aggiungi' }))),
      lista('lenti', 'Lenti del corredo (mm)', 'Focale, per esempio 40'),
      lista('filtri', 'Filtri del corredo', 'Filtro, per esempio ND 1.5'),
      el('div', { class: 'blocco', 'data-blocco': 'valori' },
        el('h2', { testo: 'Valori del giorno' }),
        el('p', { class: 'spiega', testo: 'Ogni setup nuovo parte da questi; il giorno dopo li eredita.' }),
        el('div', { class: 'griglia' }, NOMI_RESTO.map(([k, nome, modo]) => el('label', {}, nome, campo(g.valori[k], v => { g.valori[k] = v; }, { modo }))))),
      blocco('intestazione', 'Intestazione', 'camera, codec, LUT',
        el('div', { class: 'pila' }, NOMI_INTESTAZIONE.map(([k, nome]) => el('label', { class: 'piccola' }, nome, campo(g.intestazione[k], v => { g.intestazione[k] = v; }))))),
      el('div', { class: 'blocco', 'data-blocco': 'esporta' },
        el('h2', { testo: 'Esporta' }),
        el('div', { class: 'pila' },
          el('button', { class: 'tasto largo', id: 'esporta-csv', onclick: () => consegna({ nome: D.nomeCsv(g), tipo: 'text/csv', contenuto: D.csvGiorno(g), testo: true, sotto: `${g.setup.length} setup, una riga per setup. Per la cartella del giorno.` }), testo: 'CSV del giorno' }),
          el('button', { class: 'tasto largo', id: 'esporta-pdf', onclick: () => consegna({ nome: D.nomePdf(g), tipo: 'application/pdf', contenuto: pdfGiorno(g), testo: false, sotto: `${g.setup.length} setup in una tabella A4, da leggere o stampare.` }), testo: 'PDF del giorno' }),
          el('button', { class: 'tasto largo', id: 'esporta-vuota', onclick: () => consegna({ nome: D.nomePdf(g, true), tipo: 'application/pdf', contenuto: pdfGiorno(g, { vuota: true }), testo: false, sotto: 'La stessa tabella senza setup, da stampare: la scheda di carta di riserva.' }), testo: 'Scheda vuota da stampare' }),
          el('button', { class: 'tasto largo', id: 'esporta-copia', onclick: () => { const n = dati.giorni.reduce((a, x) => a + x.setup.length, 0); consegna({ nome: D.nomeCopia(), tipo: 'application/json', contenuto: D.copiaCompleta(dati), testo: true, sotto: `Tutto: ${dati.giorni.length} ${dati.giorni.length === 1 ? 'giorno' : 'giorni'}, ${n} setup. Da qui si ripristina.` }); }, testo: 'Copia completa' }))),
      el('div', { class: 'blocco', 'data-blocco': 'ripristina' },
        el('h2', { testo: 'Ripristina' }),
        el('div', { class: 'pila' },
          el('button', { class: 'tasto largo', id: 'ripristina', disabled: esempio, onclick: foglioRipristino, testo: 'Ripristina da una copia' }),
          esempio ? el('p', { class: 'spiega', testo: 'Prima togli i dati di esempio.' }) : null,
          vecchiaCopia && !esempio ? el('button', { class: 'tasto largo', onclick: tornaPrima, testo: 'Torna a prima dell\'ultimo ripristino' }) : null)),
      el('div', { class: 'blocco', 'data-blocco': 'cestino' },
        el('h2', { testo: `Cestino (${dati.cestino.length})` }),
        dati.cestino.length ? el('div', { class: 'elenco-scene' }, [...dati.cestino].reverse().map(c => {
          const gg = dati.giorni.find(x => x.id === c.giornoId);
          return el('div', { class: 'voce' },
            el('div', { class: 'testo' }, el('div', { class: 'forte', testo: `Setup ${c.setup.n}` }), el('div', { class: 'tenue', testo: [gg && D.nomeGiorno(gg.numero), c.setup.scena && 'scena ' + c.setup.scena, clipTesto(c.setup)].filter(Boolean).join(', ') })),
            el('button', { class: 'tasto', onclick: () => cambia(() => D.riprendiSetup(dati, c.setup.id)), testo: 'Riprendi' }));
        })) : el('p', { class: 'spiega', testo: 'Vuoto. Un setup tolto finisce qui, e da qui si riprende.' })),
      bloccoProva(),
      bloccoStato(),
    ],
    barra,
  };
}
function bloccoProva() {
  return el('div', { class: 'blocco', 'data-blocco': 'prova' },
    el('h2', { testo: 'Prova' }),
    esempio
      ? el('button', { class: 'tasto largo', id: 'togli-esempio', onclick: esciEsempio, testo: 'Togli i dati di esempio' })
      : el('button', { class: 'tasto largo', id: 'prova-esempio', onclick: entraEsempio, testo: 'Prova con dati di esempio' }),
    el('p', { class: 'spiega', testo: 'Un giorno inventato, per provare. I tuoi dati restano dove sono.' }));
}
function bloccoStato() {
  return el('div', { class: 'blocco', 'data-blocco': 'stato' },
    el('h2', { testo: 'Stato' }),
    el('p', { class: 'stato-riga', id: 'stato-riga', testo: 'Versione ' + D.VERSIONE }),
    el('p', { class: 'stato-dett', id: 'stato-dett' }));
}

// ---------- fogli: esportazione, scene, ripristino, giorno nuovo ----------
let allaChiusura = null;
function apriFoglio(figli, chiusura = null) {
  const f = $('#foglio');
  f.replaceChildren(...figli.filter(Boolean), el('div', { class: 'pila' }, el('button', { class: 'tasto largo piano', id: 'chiudi-foglio', onclick: chiudiFoglio, testo: 'Chiudi' })));
  f.hidden = false; $('#velo').hidden = false; f.scrollTop = 0;
  allaChiusura = chiusura;
}
function chiudiFoglio() { $('#foglio').hidden = true; $('#velo').hidden = true; $('#foglio').replaceChildren(); if (allaChiusura) { const a = allaChiusura; allaChiusura = null; a(); } }

/** Consegna di un file: foglio di condivisione di iOS, poi collegamento da scaricare, poi il testo da copiare. */
function consegna({ nome, tipo, contenuto, testo, sotto }) {
  salvaSeInAttesa();
  const blob = new Blob([contenuto], { type: tipo });
  let file = null; try { file = new File([blob], nome, { type: tipo }); } catch {}
  let condivisibile = false;
  try { condivisibile = !!(file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })); } catch {}
  const url = URL.createObjectURL(blob);
  const esito = el('p', { class: 'spiega', id: 'esito-consegna' });
  const pila = el('div', { class: 'pila' });
  if (condivisibile) pila.append(el('button', { class: 'tasto primo largo', id: 'condividi', onclick: async () => {
    try { await navigator.share({ files: [file], title: nome }); esito.textContent = 'Fatto.'; }
    catch (e) { esito.textContent = e && e.name === 'AbortError' ? 'Condivisione annullata.' : 'Condivisione non riuscita: usa Scarica il file, o il testo.'; }
  }, testo: 'Condividi o salva in File' }));
  pila.append(el('a', { class: 'tasto largo' + (condivisibile ? '' : ' primo'), id: 'scarica', href: url, download: nome, testo: 'Scarica il file' }));
  if (testo) {
    const testoChiaro = typeof contenuto === 'string' ? contenuto.replace(/^﻿/, '') : '';
    const area = el('textarea', { class: 'campo', id: 'testo-consegna', readOnly: true, rows: 8, value: testoChiaro, hidden: true });
    const copia = el('button', { class: 'tasto largo', hidden: true, onclick: async () => {
      try { await navigator.clipboard.writeText(testoChiaro); esito.textContent = 'Testo copiato.'; }
      catch { area.focus(); area.select(); esito.textContent = 'Testo selezionato: tieni premuto e scegli Copia.'; }
    }, testo: 'Copia il testo' });
    pila.append(el('button', { class: 'tasto largo', id: 'mostra-testo', onclick: e => { area.hidden = false; copia.hidden = false; e.target.hidden = true; }, testo: 'Mostra il testo da copiare' }), area, copia);
  } else {
    pila.append(el('a', { class: 'tasto largo', href: url, target: '_blank', rel: 'noopener', testo: 'Apri il PDF' }));
  }
  apriFoglio([el('h2', { testo: nome }), el('p', { class: 'sotto', testo: sotto }), pila, esito], () => setTimeout(() => URL.revokeObjectURL(url), 60000));
}

function sceltaFile(accetta, id, nome, leggi) {
  const input = el('input', { type: 'file', accept: accetta, class: 'file-nascosto', id, onchange: async e => { const f = e.target.files && e.target.files[0]; if (f) leggi(await f.text()); } });
  return [el('label', { class: 'tasto cresce', for: id, testo: nome }), input];
}
function foglioScene() {
  const area = el('textarea', { class: 'campo', id: 'testo-scene', rows: 7, spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off', placeholder: 'giorno: 1\ndata: 2026-12-07\n10 | interno, cucina · giorno | nota' });
  const anteprima = el('div', { id: 'anteprima-scene' });
  const aggiorna = () => anteprima.replaceChildren(...anteprimaScene(area.value));
  area.addEventListener('input', aggiorna);
  const metti = t => { area.value = t; aggiorna(); };
  const tasti = el('div', { class: 'fila' });
  if (navigator.clipboard && navigator.clipboard.readText) tasti.append(el('button', { class: 'tasto cresce', onclick: async () => {
    try { metti(await navigator.clipboard.readText()); } catch { anteprima.replaceChildren(el('p', { class: 'avvisi', testo: 'Il telefono non ha dato il testo copiato: incollalo a mano nel riquadro.' })); }
  }, testo: 'Incolla' }));
  tasti.append(...sceltaFile('.txt,text/plain', 'file-scene', 'File .txt', metti));
  apriFoglio([
    el('h2', { testo: 'Carica le scene del giorno' }),
    el('p', { class: 'sotto', testo: 'Una scena per riga: etichetta | descrizione | nota. In testa, se ci sono, giorno: e data:.' }),
    tasti, el('div', {}, area), anteprima,
  ]);
}
function anteprimaScene(testo) {
  if (!testo.trim()) return [];
  const letto = D.leggiScene(testo);
  const piano = D.pianoCaricamento(dati, letto);
  const g = D.giornoAttivo(dati);
  const titolo = [`${letto.scene.length} ${letto.scene.length === 1 ? 'scena' : 'scene'}`, letto.giorno != null ? 'giorno ' + letto.giorno : null, letto.data ? D.dataBreve(letto.data) : null].filter(Boolean).join(' · ');
  const box = el('div', { class: 'anteprima' },
    el('strong', { id: 'titolo-anteprima', testo: titolo }),
    letto.scene.length ? el('ol', {}, letto.scene.map(sc => el('li', {}, el('strong', { testo: sc.etichetta }), sc.descrizione ? ' ' + sc.descrizione : '', sc.nota ? el('div', { class: 'tenue', testo: sc.nota }) : null))) : null,
    letto.avvisi.length ? el('p', { class: 'avvisi', testo: letto.avvisi.join('; ') }) : null);
  const out = [box];
  if (!letto.scene.length) { out.push(el('p', { class: 'spiega', testo: 'Nessuna scena letta: una per riga, l\'etichetta prima della prima barra |.' })); return out; }
  const pila = el('div', { class: 'pila' });
  if (piano.azione === 'nuovoGiorno') {
    const n = letto.giorno ?? ((dati.giorni[dati.giorni.length - 1]?.numero || 0) + 1);
    pila.append(el('button', { class: 'tasto primo largo', id: 'carica-conferma', onclick: () => caricaScene(letto, 'sostituisci'), testo: `Comincia ${D.nomeGiorno(n)} e carica` }));
  } else if (piano.haScene) {
    pila.append(el('button', { class: 'tasto primo largo', id: 'carica-conferma', onclick: () => caricaScene(letto, 'sostituisci'), testo: `Sostituisci le ${g.scene.length} scene di adesso` }),
      el('button', { class: 'tasto largo', id: 'carica-aggiungi', onclick: () => caricaScene(letto, 'aggiungi'), testo: 'Aggiungi a quelle di adesso' }));
  } else pila.append(el('button', { class: 'tasto primo largo', id: 'carica-conferma', onclick: () => caricaScene(letto, 'sostituisci'), testo: 'Carica' }));
  out.push(pila, el('p', { class: 'spiega', testo: 'I setup già presi non cambiano.' }));
  return out;
}
function caricaScene(letto, modo) {
  const g = D.applicaScene(dati, letto, modo);
  salva(); chiudiFoglio(); ridisegna();
  tosta(`${letto.scene.length} scene in ${D.nomeGiorno(g.numero)}.`);
}
function foglioNuovoGiorno() {
  const prima = dati.giorni[dati.giorni.length - 1];
  const n = (prima?.numero || 0) + 1;
  apriFoglio([
    el('h2', { testo: `Comincia ${D.nomeGiorno(n)}` }),
    el('p', { class: 'sotto', testo: `Con la data di oggi, ${dataLunga(D.dataIso(new Date()))}. Lenti, filtri e valori come ${prima ? D.nomeGiorno(prima.numero) : 'la configurazione'}; le scene si caricano dopo.` }),
    el('button', { class: 'tasto primo largo', id: 'conferma-giorno', onclick: () => { D.creaGiorno(dati); salva(); chiudiFoglio(); ridisegna(); scrollTo(0, 0); }, testo: `Comincia ${D.nomeGiorno(n)}` }),
  ]);
}
function foglioRipristino() {
  const area = el('textarea', { class: 'campo', id: 'testo-copia', rows: 6, spellcheck: 'false', autocapitalize: 'off', placeholder: 'Incolla qui il testo di una copia completa' });
  const anteprima = el('div');
  const aggiorna = () => {
    if (!area.value.trim()) { anteprima.replaceChildren(); return; }
    const r = D.leggiCopia(area.value);
    if (r.errore) { anteprima.replaceChildren(el('p', { class: 'avvisi', testo: r.errore })); return; }
    const n = r.dati.giorni.reduce((a, x) => a + x.setup.length, 0);
    const quando = r.esportatoIl ? new Date(r.esportatoIl) : null;
    const conferma = el('div', { class: 'pila', hidden: true },
      el('p', { testo: 'I dati di adesso li metto da parte prima di ripristinare: potrai tornare indietro.' }),
      el('button', { class: 'tasto primo largo', id: 'ripristina-si', onclick: () => ripristina(r.dati), testo: 'Sì, ripristina' }));
    anteprima.replaceChildren(el('div', { class: 'anteprima' }, el('strong', { testo: `Copia${quando ? ' del ' + D.dataBreve(D.dataIso(quando)) + ' alle ' + D.oraBreve(r.esportatoIl) : ''}` }), el('div', { class: 'tenue', testo: `${r.dati.giorni.length} giorni, ${n} setup` })),
      el('button', { class: 'tasto largo', id: 'ripristina-copia', onclick: e => { e.target.hidden = true; conferma.hidden = false; }, testo: 'Ripristina questa copia' }), conferma);
  };
  area.addEventListener('input', aggiorna);
  apriFoglio([
    el('h2', { testo: 'Ripristina da una copia' }),
    el('p', { class: 'sotto', testo: 'Scegli il file della copia completa, o incollane il testo.' }),
    el('div', { class: 'fila' }, ...sceltaFile('.json,application/json', 'file-copia', 'Scegli la copia', t => { area.value = t; aggiorna(); })),
    el('div', {}, area), anteprima,
  ]);
}
function ripristina(nuovi) {
  salvaSeInAttesa();
  if (!archivio.mettiDaParte(dati)) { tosta('Non riesco a mettere da parte i dati di adesso: esporta prima una copia completa.'); return; }
  dati = nuovi; salva(); chiudiFoglio(); ridisegna();
  tosta('Copia ripristinata. I dati di prima sono da parte.');
}
function tornaPrima() {
  const r = D.leggiCopia(deposito.getItem(D.CHIAVI.primaDelRipristino));
  if (r.errore) { tosta('La copia di prima non si legge.'); return; }
  archivio.mettiDaParte(dati);
  dati = r.dati; salva(); ridisegna();
  tosta('Tornato a prima del ripristino.');
}

// ---------- dati di esempio: in una chiave a parte, i dati veri non si toccano ----------
function entraEsempio() {
  salvaSeInAttesa();
  try { deposito.setItem(D.CHIAVI.modo, 'esempio'); } catch {}
  esempio = true; archivio = new D.Archivio(deposito, true);
  dati = D.datiEsempio(new Date()); salva();
  vai('oggi');
  tosta('Dati di esempio caricati. I tuoi dati restano dove sono.');
}
function esciEsempio() {
  for (const k of [D.CHIAVI.esempio, D.CHIAVI.esempioPrec, D.CHIAVI.modo]) { try { deposito.removeItem(k); } catch {} }
  esempio = false; apri();
  vai('oggi');
  tosta('Dati di esempio tolti.');
}

// ---------- avvisi, salvato, stato ----------
function mostraAvviso() {
  const a = $('#avviso');
  if (!esitoSalvataggio.ok) {
    a.replaceChildren(el('div', { testo: `Non salvato sul telefono (${esitoSalvataggio.errore}). Ciò che vedi è ancora qui: non chiudere la pagina ed esporta una copia completa da Giorno e dati.` }),
      el('button', { class: 'tasto', onclick: salva, testo: 'Riprova a salvare' }));
    a.hidden = false;
  } else if (avvisoCarica) {
    a.replaceChildren(el('div', { testo: avvisoCarica }), el('button', { class: 'tasto', onclick: () => { avvisoCarica = null; mostraAvviso(); }, testo: 'Ho capito' }));
    a.hidden = false;
  } else a.hidden = true;
}
function aggiornaSalvato() {
  const s = $('#salvato'); if (!s) return;
  if (!esitoSalvataggio.ok) { s.className = 'salvato no'; s.textContent = 'non salvato'; return; }
  s.className = 'salvato';
  s.textContent = dati.salvatoIl ? 'salvato ' + D.oraBreve(dati.salvatoIl) : '';
}
function statoSw() {
  if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller) return Promise.resolve(null);
  return new Promise(ok => {
    const ch = new MessageChannel();
    const t = setTimeout(() => ok(null), 1500);
    ch.port1.onmessage = e => { clearTimeout(t); ok(e.data); };
    try { navigator.serviceWorker.controller.postMessage({ tipo: 'stato' }, [ch.port2]); } catch { clearTimeout(t); ok(null); }
  });
}
/** Lo stato in testo e numeri, dalla stessa fonte per chi guarda e per le prove. */
async function stato() {
  const sw = await statoSw();
  let caratteri = 0;
  for (const k of Object.values(D.CHIAVI)) { try { caratteri += (deposito.getItem(k) || '').length; } catch {} }
  let protetti = null;
  try { if (navigator.storage && navigator.storage.persisted) protetti = await navigator.storage.persisted(); } catch {}
  return {
    versione: D.VERSIONE, versioneFile: sw ? sw.versione : null,
    setup: dati.giorni.reduce((a, g) => a + g.setup.length, 0), giorni: dati.giorni.length, cestino: dati.cestino.length,
    salvatoAlle: dati.salvatoIl ? oraLunga(new Date(dati.salvatoIl)) : null, salvataggioOk: esitoSalvataggio.ok, errore: esitoSalvataggio.errore,
    prontaSenzaRete: !!(sw && sw.pronti === sw.totali), fileInMemoria: sw ? `${sw.pronti} su ${sw.totali}` : 'nessuno',
    spazioMB: Math.round(caratteri / 1e4) / 100, protetti, esempio, salvaSulTelefono: !!locale,
  };
}
function rigaStato(o) {
  return `Versione ${o.versione} · ${o.setup} setup · salvato alle ${o.salvatoAlle || '—'} · pronta senza rete: ${o.prontaSenzaRete ? 'sì' : 'no'}`;
}
async function aggiornaStato() {
  const o = await stato();
  const r = $('#stato-riga'), d = $('#stato-dett'); if (!r) return;
  r.textContent = rigaStato(o);
  r.className = 'stato-riga' + (o.salvataggioOk && o.prontaSenzaRete ? '' : ' no');
  d.textContent = [
    o.versioneFile && o.versioneFile !== o.versione ? `Versione nuova ${o.versioneFile} pronta: si vede alla prossima apertura.` : null,
    `File in memoria per lavorare senza rete: ${o.fileInMemoria}.`,
    `Spazio usato: ${String(o.spazioMB).replace('.', ',')} MB, il telefono ne dà circa 5.`,
    `Dati protetti dalla pulizia del telefono: ${o.protetti === true ? 'sì' : o.protetti === false ? 'no' : 'non si sa'}.`,
    o.salvataggioOk ? null : `Ultimo salvataggio non riuscito: ${o.errore}.`,
    o.esempio ? 'Stai usando i dati di esempio.' : null,
  ].filter(Boolean).join(' ');
}

function tosta(testo, azione = null) {
  const t = $('#tostapane');
  t.replaceChildren(el('p', { testo }), azione ? el('button', { class: 'tasto', id: 'tosta-azione', onclick: () => { t.hidden = true; azione.fai(); }, testo: azione.nome }) : null);
  t.hidden = false;
  clearTimeout(tosta.timer); tosta.timer = setTimeout(() => { t.hidden = true; }, azione ? 8000 : 3500);
}

// ---------- avvio ----------
$('#velo').addEventListener('click', chiudiFoglio);
document.addEventListener('focusin', e => { if (e.target.matches('input:not([type=file]):not([type=date]), textarea')) document.body.classList.add('scrive'); });
document.addEventListener('focusout', () => setTimeout(() => { const a = document.activeElement; if (!a || !a.matches('input, textarea')) document.body.classList.remove('scrive'); }, 60));
disegna();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').then(reg => { reg.update().catch(() => {}); }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (luogo().nome === 'giorno') aggiornaStato(); });
}
window.datiCamera = { stato, rigaStato, dati: () => D.copia(dati), versione: D.VERSIONE };
window.datiCameraPronta = true;
