// Dati camera: i pezzi dell'interfaccia. Ogni funzione restituisce un elemento pronto, con le classi di stile.css.
// I luoghi (plancia, pannelli, Oggi, Giorno, Dati) si costruiscono con questi pezzi, senza classi nuove dove basta.
import { icona } from './icone.js';
import { SEZIONI, sezione as trovaSezione, uguale, AIUTI } from './sezioni.js';

const movimentoRidotto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const durata = () => (movimentoRidotto() ? 0 : 200);

// ---------- elementi ----------
/** el('div', { class, testo, value, on<evento>: fn, stile: { prop: valore }, dati: { k: v }, altri attributi }, ...figli).
 *  I figli: nodi, testi, array; null e false si saltano. Lo stile passa da style.setProperty (la CSP blocca l'attributo style). */
export function el(tag, props = {}, ...figli) {
  const e = /^(svg|path|circle|rect)$/.test(tag) ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.setAttribute('class', v);
    else if (k === 'testo') e.textContent = v;
    else if (k === 'value') e.value = v;
    else if (k === 'stile') for (const [p, x] of Object.entries(v)) e.style.setProperty(p, x);
    else if (k === 'dati') for (const [p, x] of Object.entries(v)) e.dataset[p] = x;
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  aggiungi(e, figli);
  return e;
}
function aggiungi(e, figli) {
  for (const f of figli.flat(Infinity)) {
    if (f == null || f === false) continue;
    e.append(f instanceof Node ? f : document.createTextNode(String(f)));
  }
}
const nascosto = testo => el('span', { class: 'solo-lettore', testo });

// ---------- tasti ----------
/** Un tasto che fa qualcosa. classe: 'piano' | 'azione' | 'due' | 'stretto' | 'pericolo' | 'leggero' (anche più d'una). Senza testo, `etichetta` è il nome letto e cercato. */
export function tasto({ testo, icona: ic, classe = '', sezione, onclick, etichetta, disabled, id, tipo } = {}) {
  return el('button', { type: 'button', class: ['tasto', classe, sezione && 's-' + sezione].filter(Boolean).join(' '), id, disabled, onclick, 'aria-label': testo ? etichetta : null, dati: tipo ? { k: tipo } : null },
    ic ? icona(ic) : null, testo != null ? testo : null, testo == null && etichetta ? nascosto(etichetta) : null);
}
/** Un tasto che si accende (aria-pressed). multipla: la spunta; prima: uguale al setup precedente ("=" e attenuato). */
export function scelta({ testo, icona: ic, scelto = false, multipla = false, prima = false, sezione, onclick, etichetta, disabled, valore } = {}) {
  return el('button', { type: 'button', class: ['scelta', multipla && 'multipla', prima && 'prima', sezione && 's-' + sezione].filter(Boolean).join(' '),
    'aria-pressed': String(!!scelto), disabled, onclick, dati: valore != null ? { valore } : null },
    ic ? icona(ic) : null, testo != null ? String(testo) : null, testo == null && etichetta ? nascosto(etichetta) : null);
}
/** Accende o spegne una scelta. */
export const accendi = (b, si) => b.setAttribute('aria-pressed', String(!!si));
/** Una griglia di scelte che va a capo da sola (mai sotto 44 px). Una sola accesa, o più con multipla.
 *  onscegli(valore, acceso, tutti) si chiama dopo aver acceso o spento. strette: celle da 44 (scene); larghe: da 96 (supporti, movimenti). */
export function scelte({ valori = [], scelto, multipla = false, prima = false, sezione, onscegli, strette = false, larghe = false, dopo = [] } = {}) {
  const accesi = new Set(multipla ? (scelto || []) : (scelto != null && scelto !== '' ? [scelto] : []));
  const g = el('div', { class: ['scelte', strette && 'strette', larghe && 'larghe', sezione && 's-' + sezione].filter(Boolean).join(' '), role: 'group' });
  for (const v of valori) {
    const val = typeof v === 'object' ? v.valore : v, txt = typeof v === 'object' ? v.testo : v;
    g.append(scelta({ testo: txt, valore: val, scelto: accesi.has(val), multipla, prima: prima && accesi.has(val), onclick: ev => {
      const b = ev.currentTarget, ora = b.getAttribute('aria-pressed') !== 'true';
      if (!multipla) for (const x of g.querySelectorAll('.scelta[data-valore]')) { accendi(x, false); x.classList.remove('prima'); }
      accendi(b, multipla ? ora : true); b.classList.remove('prima');
      onscegli && onscegli(val, multipla ? ora : true, [...g.querySelectorAll('.scelta[aria-pressed=true][data-valore]')].map(x => x.dataset.valore));
    } }));
  }
  aggiungi(g, [dopo]);
  return g;
}

// ---------- sezioni ----------
/** Il riquadro di sezione: l'icona della sezione nel suo colore. grande: 40 px (testate dei pannelli); pieno: fondo pieno. */
export function segno(chiave, { grande = false, pieno = false } = {}) {
  const x = trovaSezione(chiave);
  return el('span', { class: ['segno', 's-' + chiave, grande && 'grande', pieno && 'pieno'].filter(Boolean).join(' '), 'aria-hidden': 'true' }, icona(x ? x.icona : chiave));
}
/** Riquadro + nome della sezione (+ a destra un testo o un nodo). */
export function nomeSezione(chiave, { destra, grande = false, testo } = {}) {
  const x = trovaSezione(chiave);
  return el('div', { class: ['nome', 's-' + chiave, grande && 'grande'].filter(Boolean).join(' ') }, segno(chiave, { grande }), el('span', { testo: testo || (x ? x.nome : chiave) }),
    destra != null ? (destra instanceof Node ? destra : el('span', { class: 'a-destra', testo: destra })) : null);
}
/** Una riga diretta della plancia: ciò che cambia a ogni posizione, che si tocca senza aprire nulla.
 *  testata: true mette il nome sopra (con `destra`); false mette il riquadro in testa alla prima fila (il nome resta per chi legge lo schermo). */
export function rigaDiretta({ sezione, testata = true, destra, prima = false, figli = [] } = {}) {
  const x = trovaSezione(sezione);
  return el('section', { class: ['riga', 's-' + sezione, prima && 'prima'].filter(Boolean).join(' '), 'aria-label': x ? x.nome : sezione },
    testata ? nomeSezione(sezione, { destra }) : null, figli);
}
/** − valore +, per inquadratura e clip. */
export function passo({ etichetta, valore, meno, piu, sezione } = {}) {
  return el('div', { class: ['passo', sezione && 's-' + sezione].filter(Boolean).join(' ') },
    el('button', { type: 'button', class: 'passo-meno', onclick: meno }, icona('meno'), nascosto(etichetta + ' meno')),
    el('span', {}, el('span', { class: 't3', testo: etichetta }), ' ', el('b', { testo: valore == null || valore === '' ? '—' : String(valore) })),
    el('button', { type: 'button', class: 'passo-piu', onclick: piu }, icona('piu'), nascosto(etichetta + ' più')));
}
/** Un valore con etichetta, che si tocca (apre il tastierino). Vuoto: tratteggio e "da prendere"; prima: "=" e attenuato; errore: contorno rosso. */
export function valore({ etichetta, valore: v, unita, vuoto = 'da prendere', prima = false, errore = false, onclick, sezione } = {}) {
  const c = v != null && String(v).trim() !== '';
  return el('button', { type: 'button', class: ['valore', !c && 'vuoto', c && prima && 'prima', errore && 'errore', sezione && 's-' + sezione].filter(Boolean).join(' '), onclick },
    el('span', { class: 't3', testo: etichetta }), el('b', {}, c ? String(v) : vuoto, c && unita ? [' ', el('small', { testo: unita })] : null));
}
/** Una piastrella: la sezione riassunta in una riga; un tocco apre il pannello. extra: nodi in coda (miniature delle foto). */
export function piastrella({ sezione, riassunto = '', vuota = false, prima = false, errore = false, larga = false, extra = [], onclick } = {}) {
  const x = trovaSezione(sezione), nome = x ? x.nome : sezione, testo = vuota || !riassunto ? 'da prendere' : riassunto;
  return el('button', { type: 'button', class: ['piastrella', 's-' + sezione, vuota && 'vuota', !vuota && prima && 'prima', errore && 'errore', larga && 'larga'].filter(Boolean).join(' '),
    onclick, dati: { sezione } },
    segno(sezione), el('span', { class: 'testo' }, el('span', { class: 'etichetta', testo: nome }), el('b', { testo })), extra);
}
/** La piastrella di una sezione per un setup: riassunto, vuota e "come prima" vengono da sezioni.js. */
export function piastrellaDi(chiave, s, prec, onclick, opzioni = {}) {
  const x = trovaSezione(chiave);
  return piastrella({ sezione: chiave, riassunto: x.riassunto(s), vuota: x.vuota(s), prima: uguale(chiave, s, prec), onclick, ...opzioni });
}
/** "Altro": i campi rari, chiusi sotto un tasto nello stesso pannello. */
export function altro({ testo = 'Altro', aperto = false, figli = [] } = {}) {
  const corpo = el('div', { class: 'altro-corpo', hidden: !aperto }, figli);
  const b = el('button', { type: 'button', class: 'tasto altro-tasto', 'aria-expanded': String(aperto), onclick: () => {
    const ora = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', String(ora)); corpo.hidden = !ora;
  } }, el('span', { testo }), icona('giu'));
  return el('div', { class: 'altro' }, b, corpo);
}
/** Un campo di testo (la tastiera di iOS resta per i testi). area: più righe. oninput(valore). */
export function campo({ etichetta, valore: v = '', oninput, segnaposto, area = false, id, modo, errore } = {}) {
  const f = el(area ? 'textarea' : 'input', { id, value: v ?? '', placeholder: segnaposto, inputmode: modo, autocomplete: 'off', autocapitalize: area ? 'sentences' : 'off', spellcheck: area ? 'true' : 'false',
    type: area ? null : 'text', oninput: oninput ? e => oninput(e.target.value) : null });
  return el('label', { class: ['campo', errore && 'errore'].filter(Boolean).join(' ') }, el('span', { testo: etichetta }), f,
    errore ? el('span', { class: 'frase-errore' }, icona('errore'), errore) : null);
}
/** Una parola di set con la sua spiegazione: un tocco mostra o nasconde una riga (AIUTI in sezioni.js). */
export function parola(chiave, testo) {
  const b = el('button', { type: 'button', class: 'parola', 'aria-expanded': 'false', dati: { aiuto: chiave } }, testo || chiave);
  b.addEventListener('click', () => {
    const dove = b.closest('.nome, .campo, .gruppo, .foglio-testa') || b.parentElement;
    const c = dove.nextElementSibling;
    if (c && c.classList.contains('aiuto-riga') && c.dataset.aiuto === chiave) { c.remove(); b.setAttribute('aria-expanded', 'false'); return; }
    dove.after(el('p', { class: 'aiuto-riga', testo: AIUTI[chiave] || '', dati: { aiuto: chiave } })); b.setAttribute('aria-expanded', 'true');
  });
  return b;
}

// ---------- stati ----------
/** Una striscia che resta: tipo 'avviso' | 'errore' | 'ok' | 'info'; azione { nome, fai } (per esempio "Riprova"). */
export function striscia({ tipo = 'avviso', testo, azione, icona: ic } = {}) {
  const i = ic || { avviso: 'avviso', errore: 'errore', ok: 'spunta', info: 'info' }[tipo] || 'info';
  return el('div', { class: 'striscia ' + tipo, role: tipo === 'errore' ? 'alert' : 'status' }, icona(i), el('p', { testo }),
    azione ? tasto({ testo: azione.nome, classe: 'piano', onclick: azione.fai }) : null);
}
/** Lo stato del salvataggio in testata: 'ok' (spunta e ora), 'scrive' (tre puntini), 'errore' (rosso). */
export function salvato({ stato = 'ok', ora = '' } = {}) {
  if (stato === 'scrive') return el('span', { class: 'salvato scrive', role: 'status' }, el('span', { class: 'puntini', 'aria-hidden': 'true' }, el('i'), el('i'), el('i')), nascosto('salvo'));
  if (stato === 'errore') return el('span', { class: 'salvato errore', role: 'alert' }, icona('avviso'), 'Non salvato');
  return el('span', { class: 'salvato', role: 'status' }, icona('spunta'), ora ? ora : 'Salvato', ora ? nascosto(' salvato') : null);
}
/** Un avviso che passa, in basso. azione { nome, fai } (per esempio "Annulla"). Restituisce la funzione che lo chiude. */
export function tosta(testo, { azione, durata: ms = 4000 } = {}) {
  let t = document.querySelector('.tostapane');
  if (!t) { t = el('div', { class: 'tostapane', role: 'status', 'aria-live': 'polite' }); document.body.append(t); }
  const chiudi = () => { clearTimeout(timer); box.remove(); };
  const box = el('div', { class: 'tosta' }, el('span', { class: 'cresce', testo }), azione ? tasto({ testo: azione.nome, onclick: () => { chiudi(); azione.fai(); } }) : null);
  t.replaceChildren(box);
  const timer = setTimeout(chiudi, ms);
  return chiudi;
}

// ---------- barra dei luoghi ----------
/** La barra dei luoghi: luoghi [{ chiave, nome, icona }]; onvai(chiave). */
export function barraLuoghi(luoghi, attivo, onvai) {
  return el('nav', { class: 'luoghi', 'aria-label': 'Luoghi' }, luoghi.map(l =>
    el('button', { type: 'button', class: 'luogo', dati: { luogo: l.chiave }, 'aria-current': l.chiave === attivo ? 'page' : null, onclick: () => onvai(l.chiave) }, icona(l.icona), el('span', { testo: l.nome }))));
}
/** Il luogo acceso nella barra. */
export function luogoAttivo(barra, chiave) {
  for (const b of barra.querySelectorAll('.luogo')) { if (b.dataset.luogo === chiave) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
}
/** Il numero sul tasto di un luogo (0 o null lo toglie). */
export function pallino(barra, chiave, n) {
  const b = barra.querySelector(`.luogo[data-luogo="${chiave}"]`); if (!b) return;
  b.querySelector('.pallino')?.remove();
  if (n) b.append(el('span', { class: 'pallino', testo: String(n) }));
}

// ---------- pannello dal basso ----------
const strati = [];   // pannelli aperti, l'ultimo è in cima
function attivi(radice) { return [...radice.querySelectorAll('button, input, textarea, select, [tabindex]:not([tabindex="-1"])')].filter(e => !e.disabled && !e.closest('[hidden]') && e.getClientRects().length); }
document.addEventListener('keydown', ev => {
  const s = strati[strati.length - 1]; if (!s) return;
  if (s.tasti && s.tasti(ev) === true) { ev.preventDefault(); return; }
  if (ev.key === 'Escape') { ev.preventDefault(); s.chiudi('esc'); return; }
  if (ev.key === 'Tab') {   // il fuoco resta dentro il pannello
    const a = attivi(s.el); if (!a.length) return;
    const i = a.indexOf(document.activeElement);
    if (ev.shiftKey && i <= 0) { ev.preventDefault(); a[a.length - 1].focus(); }
    else if (!ev.shiftKey && (i === -1 || i === a.length - 1)) { ev.preventDefault(); a[0].focus(); }
  }
});
/** Le icone delle 8 sezioni in cima al pannello. */
function barraSezioni(attiva, onsezione) {
  return el('div', { class: 'sezioni', role: 'tablist', 'aria-label': 'Sezioni' }, SEZIONI.map(x =>
    el('button', { type: 'button', role: 'tab', class: 's-' + x.chiave, 'aria-selected': String(x.chiave === attiva), dati: { sezione: x.chiave },
      onclick: () => onsezione && onsezione(x.chiave) }, icona(x.icona), nascosto(x.nome))));
}
function contenuto(o, chiudi) {
  const x = o.sezione ? trovaSezione(o.sezione) : null;
  const corpo = el('div', { class: 'foglio-corpo' }, o.corpo, o.altro && o.altro.length ? altro({ figli: o.altro, aperto: !!o.altroAperto }) : null);
  return [
    el('div', { class: 'maniglia', 'aria-hidden': 'true' }),
    o.sezioni && o.sezione ? barraSezioni(o.sezione, o.onsezione) : null,
    el('div', { class: 'foglio-testa' }, o.sezione ? segno(o.sezione, { grande: true }) : null, el('h2', { tabindex: '-1', testo: o.titolo || (x ? x.nome : '') }), o.testa || null),
    corpo,
    o.fatto === false && !(o.piede && o.piede.length) ? null : el('div', { class: 'foglio-piede' }, o.piede || [], o.fatto === false ? null : tasto({ testo: o.fatto || 'Fatto', classe: 'azione', tipo: 'fatto', onclick: () => chiudi('fatto') })),
  ];
}
export const foglio = {
  /** Apre un pannello dal basso, sopra quelli già aperti.
   *  o: { sezione, titolo, corpo (nodi), altro (nodi rari, dietro "Altro"), altroAperto, sezioni (true: le 8 icone in cima), onsezione(chiave),
   *       fatto ('Fatto' | testo | false), piede (nodi accanto a Fatto), testa (nodi in testata), classe, tasti(ev) → true se gestito, onchiudi(motivo) }
   *  Si chiude con Fatto, tocco fuori, Esc, o .chiudi(); motivo: 'fatto' | 'fuori' | 'esc' | 'codice'. Il fuoco torna dov'era.
   *  Restituisce { el, corpo, chiudi(motivo), cambia(o) }: cambia rifà il contenuto senza chiudere (passare da una sezione all'altra). */
  apri(o = {}) {
    const prima = document.activeElement;
    const velo = el('div', { class: 'velo', 'aria-hidden': 'true' });
    const f = el('section', { class: ['foglio', o.sezione && 's-' + o.sezione, o.classe].filter(Boolean).join(' '), role: 'dialog', 'aria-modal': 'true' });
    const s = { el: f, velo, tasti: o.tasti, chiuso: false };
    s.chiudi = (motivo = 'codice') => {
      if (s.chiuso) return; s.chiuso = true;
      strati.splice(strati.indexOf(s), 1);
      velo.classList.remove('aperto'); f.classList.remove('aperto');
      setTimeout(() => { velo.remove(); f.remove(); }, durata());
      if (prima && prima.isConnected && typeof prima.focus === 'function') prima.focus({ preventScroll: true });
      o.onchiudi && o.onchiudi(motivo);
    };
    s.cambia = (n = {}) => {
      Object.assign(o, n);
      f.className = ['foglio', 'aperto', o.sezione && 's-' + o.sezione, o.classe].filter(Boolean).join(' ');
      f.replaceChildren(...contenuto(o, s.chiudi).filter(Boolean));
      s.corpo = f.querySelector('.foglio-corpo');
      f.setAttribute('aria-label', o.titolo || (o.sezione ? trovaSezione(o.sezione)?.nome : 'Pannello'));
      (f.querySelector('.sezioni [aria-selected=true]') || f.querySelector('h2')).focus({ preventScroll: true });
    };
    velo.addEventListener('click', () => s.chiudi('fuori'));
    document.body.append(velo, f);
    strati.push(s);
    s.cambia({});
    f.classList.remove('aperto');
    void f.offsetHeight;   // perché la salita si veda
    velo.classList.add('aperto'); f.classList.add('aperto');
    return s;
  },
  /** Chiude il pannello in cima. */
  chiudi(motivo = 'codice') { const s = strati[strati.length - 1]; if (s) s.chiudi(motivo); },
  /** Quanti pannelli sono aperti. */
  aperti: () => strati.length,
  /** Lo stesso pannello fermo dentro la pagina (per il campionario): stesse opzioni di apri. */
  costruisci(o = {}) { return el('section', { class: ['foglio', 'in-pagina', o.sezione && 's-' + o.sezione].filter(Boolean).join(' ') }, contenuto(o, () => {})); },
};

// ---------- tastierino ----------
/** Il corpo del tastierino, senza pannello (lo usa tastierino(); il campionario lo mostra fermo). conferma(valore) alla fine. */
export function costruisciTastierino(valore = '', o = {}, { conferma = () => {} } = {}) {
  const decimali = o.decimali !== false, max = o.cifre || 6;
  let t = String(valore ?? '').trim().replace('.', ',');
  // Il valore che c'era si mostra da sostituire: il primo tasto che scrive (cifra o virgola) lo sostituisce, come un campo
  // che si apre con tutto selezionato; Cancella o Svuota lo correggono. Una regola sola per tutti i numeri.
  let fresco = t !== '', segno = false;
  const schermo = el('div', { class: 'tastierino-schermo', role: 'status', 'aria-live': 'polite' });
  // filter(Boolean): replaceChildren scrive null come testo ("null" sullo schermo)
  const mostra = () => schermo.replaceChildren(...[t ? el('span', { class: fresco ? 'valore-scritto da-sostituire' : 'valore-scritto', testo: t }) : el('span', { class: 'vuoto', testo: 'vuoto' }), o.unita && t ? el('small', { testo: o.unita }) : null].filter(Boolean));
  const pulito = () => t.replace(/,$/, '').replace(/^-$/, '');
  const premi = k => {
    if (fresco && (/^\d$/.test(k) || (k === ',' && decimali))) { t = segno && t.startsWith('-') ? '-' : ''; fresco = false; }
    if (k === 'cancella') { t = t.slice(0, -1); fresco = false; }
    else if (k === 'svuota') { t = ''; fresco = false; }
    else if (k === 'meno') { t = t.startsWith('-') ? t.slice(1) : '-' + t; segno = true; }
    else if (k === ',') { if (!decimali || t.includes(',')) return false; t = (t === '' || t === '-' ? t + '0' : t) + ','; }
    else if (/^\d$/.test(k)) { if (t.replace(/\D/g, '').length >= max) return false; t = (t === '0' ? '' : t === '-0' ? '-' : t) + k; }
    else if (k === 'fatto') { conferma(pulito()); return true; }
    else return false;
    mostra(); return true;
  };
  const k = (testo, chiave, extra = {}) => tasto({ testo, tipo: chiave, onclick: () => premi(chiave), ...extra });
  const tasti = el('div', { class: 'tastierino-tasti' },
    ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(n => k(n, n)),
    k(',', ',', { disabled: !decimali }), k('0', '0'), tasto({ icona: 'cancella', etichetta: 'Cancella', tipo: 'cancella', onclick: () => premi('cancella') }));
  const rapidi = o.rapidi && o.rapidi.length ? el('div', { class: 'rapidi', role: 'group', 'aria-label': 'Valori di oggi' },
    o.rapidi.slice(0, 4).map(v => scelta({ testo: v, scelto: v === t, onclick: () => { t = String(v); mostra(); conferma(pulito()); } }))) : null;
  const giu = el('div', { class: 'fila' },
    o.meno ? k('±', 'meno', { classe: 'stretto segno-tasto', etichetta: 'Più o meno' }) : null,
    k('Svuota', 'svuota', { classe: 'piano stretto' }),
    tasto({ testo: o.avanti ? 'Avanti' : 'Fatto', classe: 'azione cresce', icona: o.avanti ? 'avanti' : 'spunta', tipo: 'fatto', onclick: () => premi('fatto') }));
  mostra();
  const corpo = el('div', { class: 'tastierino' }, o.sopra || null, schermo, rapidi, tasti, giu);
  corpo.premi = premi;   // per i tasti fisici
  return corpo;
}
/** Il tastierino nostro per i numeri, in un pannello dal basso. Restituisce una Promise: il testo scritto ("1,45", "12", "" se svuotato)
 *  con Fatto, Avanti o un valore rapido; null se si chiude senza confermare (tocco fuori, Esc).
 *  o: { titolo, sezione, unita, decimali (true), meno (false: il tasto ±), cifre (6), rapidi ['1,20', …] (al massimo 4), avanti (false), sopra (nodo sopra lo schermo) } */
export function tastierino(valore = '', o = {}) {
  return new Promise(risolvi => {
    let finito = false, strato;
    const fine = v => { if (finito) return; finito = true; risolvi(v); };
    const corpo = costruisciTastierino(valore, o, { conferma: v => { fine(v); strato.chiudi('fatto'); } });
    strato = foglio.apri({ sezione: o.sezione, titolo: o.titolo || 'Valore', corpo, fatto: false, classe: 'con-tastierino', onchiudi: () => fine(null),
      tasti: ev => {
        if (ev.metaKey || ev.ctrlKey || ev.altKey) return false;
        const m = { Backspace: 'cancella', Delete: 'svuota', Enter: 'fatto', '.': ',', ',': ',', '-': o.meno ? 'meno' : null }[ev.key] ?? (/^\d$/.test(ev.key) ? ev.key : null);
        return m ? (corpo.premi(m), true) : false;
      } });
  });
}
