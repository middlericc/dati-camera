// Dati camera: Giorno, dove si prepara la giornata. Il giorno di ripresa (numero, data, i giorni salvati), le scene in
// programma (caricate dal foglio del giorno o scritte a mano), lenti e filtri del corredo, i valori da cui parte ogni
// setup nuovo e la scheda della macchina. Scrive nei dati solo con stato.cambia, trovando il giorno per id ogni volta.
// Il caricamento delle scene è quello della prima versione (lettore, anteprima, tre casi del tasto), dentro un foglio.
import * as D from './dati.js';
import { el, tasto, scelta, tosta, nomeSezione, valore, campo, altro, foglio, tastierino } from './ui.js';
import { icona } from './icone.js';

// I campi del giorno, portati dalla prima versione: [chiave, nome, inputmode]
const NOMI_RESTO = [['fps', 'fps', 'decimal'], ['otturatore', 'Otturatore', 'text'], ['iso', 'ISO', 'numeric'], ['bianco', 'Bianco (K)', 'numeric'], ['diaframma', 'Diaframma', 'text'], ['fuoco', 'Fuoco (m)', 'decimal']];
const NOMI_INTESTAZIONE = [['camera', 'Camera e modello'], ['sensore', 'Sensore e risoluzione'], ['codec', 'Codec'], ['serieLenti', 'Serie di lenti'], ['lut', 'LUT o look']];
const MAX_BYTE = 200 * 1024;     // un foglio delle scene è di poche righe: oltre, è un altro file
const ETICHETTA_LUNGA = 12;      // segnale, non regola: le etichette di solito sono brevi (17a, 82b)

function stile(nome) {
  if (document.querySelector(`link[data-stile="${nome}"]`)) return;
  document.head.append(el('link', { rel: 'stylesheet', href: new URL(nome, import.meta.url).href, dati: { stile: nome } }));
}
function dataLunga(iso) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(iso || '');
  if (!m) return 'senza data';
  try { return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }); } catch { return D.dataBreve(iso); }
}
const focale = l => parseFloat(String(l).replace(',', '.')) || 0;
const prossimo = dati => ((dati.giorni[dati.giorni.length - 1] || {}).numero || 0) + 1;

// ---------- il file sbagliato: i casi certi si fermano prima del riquadro, con una frase in chiaro ----------
const inizia = (b, ...firma) => firma.every((x, i) => b[i] === x);
function testoSbagliato(t) {
  const s = t.replace(/^﻿/, '').trimStart();
  if (s.startsWith('{\\rtf')) return 'È un file RTF (TextEdit, Word): salvalo come testo semplice, o copia le righe e incollale nel riquadro.';
  if (/^[{[]/.test(s)) { try { JSON.parse(s); return 'È una copia dei dati, non un foglio delle scene: una copia si ripristina da Dati.'; } catch {} }
  return null;
}
function decodifica(b) {
  if (inizia(b, 0xFF, 0xFE)) return new TextDecoder('utf-16le').decode(b);
  if (inizia(b, 0xFE, 0xFF)) return new TextDecoder('utf-16be').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); }
}
/** byte (Uint8Array) → { testo } se si può leggere, { errore } se è certamente il file sbagliato. */
function controllaFile(b) {
  const testo = 'Le scene si leggono da un testo semplice (.txt) o incollate nel riquadro.';
  if (!b.length) return { errore: 'Il file è vuoto: nessuna scena da leggere.' };
  if (b.length > MAX_BYTE) return { errore: `Il file pesa ${Math.round(b.length / 1024)} KB: un foglio delle scene è di poche righe, questo è un altro file. ${testo}` };
  if (inizia(b, 0x25, 0x50, 0x44, 0x46)) return { errore: 'È un PDF: qui si legge solo testo semplice. Apri il PDF, copia le righe delle scene e incollale nel riquadro.' };
  if (inizia(b, 0x50, 0x4B, 0x03, 0x04) || inizia(b, 0xD0, 0xCF, 0x11, 0xE0)) return { errore: `È un documento Word o Excel, o un file compresso. ${testo}` };
  if (inizia(b, 0x89, 0x50, 0x4E, 0x47) || inizia(b, 0xFF, 0xD8, 0xFF) || inizia(b, 0x47, 0x49, 0x46) || (b.length > 12 && String.fromCharCode(...b.subarray(4, 8)) === 'ftyp'))
    return { errore: `È un'immagine o un video, non un testo. ${testo}` };
  const utf16 = inizia(b, 0xFF, 0xFE) || inizia(b, 0xFE, 0xFF);
  if (!utf16) {
    let strani = 0;
    for (const x of b) { if (x === 0) return { errore: `Non è un testo leggibile. ${testo}` }; if (x < 9 || (x > 13 && x < 32 && x !== 27)) strani++; }
    if (strani > b.length * 0.01) return { errore: `Non è un testo leggibile. ${testo}` };
  }
  const t = decodifica(b);
  const s = testoSbagliato(t);
  return s ? { errore: s } : { testo: t };
}

/** Disegna Giorno in radice (#schermo, già vuoto). Restituisce la funzione che smonta. */
export function disegna(radice, stato) {
  stile('luogo-giorno.css');
  const box = el('div', { class: 'giorno-luogo' });
  radice.append(box);

  /** Scrive nel giorno con quell'id, trovato dentro cambia: dopo un ricaricamento un oggetto preso prima sarebbe vecchio. */
  const nelGiorno = (id, fn, opz) => {
    if (stato.solaLettura) { tosta('Questi dati si possono solo guardare.'); return null; }
    return stato.cambia(d => { const g = d.giorni.find(x => x.id === id); return g ? fn(g, d) : null; }, opz);
  };

  function rifai() {
    const y = radice.scrollTop, a = document.activeElement;
    const fuoco = a && box.contains(a) && a.id ? a.id : null;
    const aperto = box.querySelector('.giorno-scheda .altro-tasto')?.getAttribute('aria-expanded') === 'true';
    box.replaceChildren(...contenuto(aperto).filter(Boolean));
    radice.scrollTop = y;
    if (fuoco) document.getElementById(fuoco)?.focus({ preventScroll: true });
  }

  function contenuto(apertoAltro) {
    const dati = stato.dati, g = D.giornoAttivo(dati);
    if (!g) return nessunGiorno(dati);
    return [
      el('header', { class: 'giorno-testa' },
        el('h1', {}, D.nomeGiorno(g.numero), el('span', { class: 'giorno-data', testo: dataLunga(g.data) })),
        el('p', { class: 't3', id: 'giorno-sotto', testo: [g.setup.length ? `${g.setup.length} setup` : 'nessun setup', `${g.scene.length} ${g.scene.length === 1 ? 'scena' : 'scene'}`, `${g.lenti.length} ${g.lenti.length === 1 ? 'lente' : 'lenti'}`].join(' · ') })),
      ilGiorno(dati, g),
      scene(g),
      lenti(g),
      valori(g),
      scheda(g, apertoAltro),
      togli(g),
    ];
  }

  // ---------- nessun giorno ----------
  function nessunGiorno(dati) {
    return [el('section', { class: 'vuoto-luogo', id: 'giorno-vuoto' },
      el('span', { class: 'segno', 'aria-hidden': 'true' }, icona('giorno')),
      el('h1', { testo: 'Nessun giorno' }),
      el('p', { class: 't3', testo: 'Comincia il giorno con la data di oggi, o caricalo dal foglio del giorno: numero, data e scene arrivano da lì.' }),
      el('div', { class: 'giorno-pila' },
        tasto({ testo: `Comincia ${D.nomeGiorno(prossimo(dati))}`, icona: 'piu', classe: 'azione', id: 'giorno-primo', disabled: stato.solaLettura, onclick: () => cominciaGiorno(false) }),
        tasto({ testo: 'Carica le scene del giorno', icona: 'giorno', classe: 'piano', id: 'carica-scene', disabled: stato.solaLettura, onclick: foglioScene })))];
  }

  // ---------- il giorno: numero, data, giorni salvati, giorno nuovo ----------
  function ilGiorno(dati, g) {
    const oggiIso = D.dataIso(new Date()), diOggi = dati.giorni.some(x => x.data === oggiIso);
    return el('section', { class: 'riga s-giorno', 'aria-label': 'Il giorno', dati: { blocco: 'giorno' } },
      nomeSezione('giorno', { testo: 'Il giorno' }),
      el('div', { class: 'fila' },
        valore({ etichetta: 'Giorno n°', valore: g.numero, onclick: async () => {
          const v = await tastierino(String(g.numero ?? ''), { titolo: 'Giorno n°', decimali: false, cifre: 3 });
          const n = parseInt(v, 10);
          if (v != null && n > 0) nelGiorno(g.id, x => { x.numero = n; }, { motivo: 'giorno-numero' });
        } }),
        el('label', { class: 'campo giorno-data-campo' }, el('span', { testo: 'Data' }),
          el('input', { type: 'date', id: 'giorno-data', value: g.data || '', onchange: e => { const v = e.target.value; if (/^\d{4}-\d\d-\d\d$/.test(v)) nelGiorno(g.id, x => { x.data = v; }, { motivo: 'giorno-data' }); } }))),
      dati.giorni.length > 1 ? el('div', { class: 'gettoni', role: 'group', 'aria-label': 'Giorni salvati' },
        dati.giorni.map(x => scelta({ testo: `${D.nomeGiorno(x.numero)} · ${D.dataBreve(x.data) || 'senza data'}`, scelto: x.id === g.id, valore: x.id,
          onclick: () => { if (x.id !== stato.dati.giornoAttivo) stato.cambia(d => { if (d.giorni.some(y => y.id === x.id)) d.giornoAttivo = x.id; }, { motivo: 'giorno-attivo' }); } }))) : null,
      tasto({ testo: `Comincia ${D.nomeGiorno(prossimo(dati))}`, icona: 'piu', classe: diOggi ? 'piano' : 'azione', id: 'giorno-nuovo', disabled: stato.solaLettura, onclick: foglioNuovoGiorno }));
  }
  function foglioNuovoGiorno() {
    const prima = stato.dati.giorni[stato.dati.giorni.length - 1], n = prossimo(stato.dati);
    const strato = foglio.apri({ titolo: `Comincia ${D.nomeGiorno(n)}`, fatto: false,
      corpo: [el('p', { class: 't3', testo: `Con la data di oggi, ${dataLunga(D.dataIso(new Date()))}. Lenti, filtri e valori come ${prima ? D.nomeGiorno(prima.numero) : 'la configurazione'}; le scene si caricano dopo.` })],
      piede: [tasto({ testo: 'Chiudi', classe: 'piano', onclick: () => strato.chiudi('fatto') }),
        tasto({ testo: `Comincia ${D.nomeGiorno(n)}`, classe: 'azione cresce', id: 'conferma-giorno', onclick: () => { strato.chiudi('codice'); cominciaGiorno(true); } })] });
  }
  function cominciaGiorno(conAnnulla) {
    if (stato.solaLettura) return;
    const primaAttivo = stato.dati.giornoAttivo;
    const g = stato.cambia(d => D.creaGiorno(d, new Date()), { motivo: 'giorno-nuovo' });
    if (!g || !stato.dati.giorni.some(x => x.id === g.id)) { tosta('Giorno non cominciato: sul telefono c\'erano dati più nuovi, li ho ricaricati. Riprova.'); return; }
    radice.scrollTop = 0;
    if (conAnnulla) tosta(`${D.nomeGiorno(g.numero)} cominciato, con la data di oggi.`, { durata: 6000, azione: { nome: 'Annulla', fai: () => stato.cambia(d => {
      const k = d.giorni.findIndex(x => x.id === g.id);
      if (k >= 0 && !d.giorni[k].setup.length) d.giorni.splice(k, 1);
      d.giornoAttivo = d.giorni.some(x => x.id === primaAttivo) ? primaAttivo : (d.giorni.length ? d.giorni[d.giorni.length - 1].id : null);
    }, { motivo: 'giorno-annullato' }) } });
  }

  // ---------- scene del giorno ----------
  function scene(g) {
    const vuote = !g.scene.length;
    const nuova = campo({ etichetta: 'Scena nuova', id: 'nuova-scena', segnaposto: '17a' });
    const input = nuova.querySelector('input');
    const aggiungi = () => {
      const t = input.value.replace(/\s+/g, ' ').trim();
      if (!t) return;
      if (g.scene.some(s => s.etichetta.toLowerCase() === t.toLowerCase())) { tosta(`La scena ${t} c'è già.`); return; }
      nelGiorno(g.id, x => { if (!x.scene.some(s => s.etichetta.toLowerCase() === t.toLowerCase())) x.scene.push({ etichetta: t, descrizione: '', nota: '' }); }, { motivo: 'scena-aggiunta' });
    };
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); aggiungi(); } });
    return el('section', { class: 'riga s-scena', 'aria-label': 'Scene del giorno' },
      nomeSezione('scena', { testo: 'Scene del giorno', destra: vuote ? null : String(g.scene.length) }),
      tasto({ testo: vuote ? 'Carica le scene' : 'Carica di nuovo dal foglio', icona: 'giorno', classe: vuote ? 'azione' : 'piano', id: 'carica-scene', disabled: stato.solaLettura, onclick: foglioScene }),
      vuote ? el('p', { class: 't3', testo: 'Nessuna scena: caricale dal foglio del giorno o scrivile qui sotto. Sono etichette: 17a, 82b.' })
        : el('ol', { class: 'giorno-scene' }, g.scene.map((s, i) => el('li', {},
          el('span', { class: 'cresce' }, el('b', { testo: s.etichetta }), s.descrizione ? el('span', { testo: ' ' + s.descrizione }) : null, s.nota ? el('span', { class: 't3 giorno-nota', testo: s.nota }) : null),
          tasto({ icona: 'cancella', etichetta: `Togli la scena ${s.etichetta}`, classe: 'leggero stretto', onclick: () => togliScena(g, s, i) })))),
      el('div', { class: 'fila giorno-aggiungi' }, nuova, tasto({ testo: 'Aggiungi', classe: 'piano stretto', id: 'aggiungi-scena', onclick: aggiungi })));
  }
  function togliScena(g, s, i) {
    const tolta = nelGiorno(g.id, x => { const k = x.scene.findIndex(y => y.etichetta === s.etichetta); return k >= 0 ? { k, scena: x.scene.splice(k, 1)[0] } : null; }, { motivo: 'scena-tolta' });
    if (!tolta) return;
    tosta(`Scena ${s.etichetta} tolta.`, { azione: { nome: 'Annulla', fai: () => nelGiorno(g.id, x => {
      if (!x.scene.some(y => y.etichetta.toLowerCase() === s.etichetta.toLowerCase())) x.scene.splice(Math.min(tolta.k, x.scene.length), 0, tolta.scena);
    }, { motivo: 'scena-rimessa' }) } });
  }

  // ---------- lenti e filtri del corredo ----------
  function lenti(g) {
    const nuovo = campo({ etichetta: 'Filtro nuovo', id: 'nuovo-filtro', segnaposto: 'ND .3' });
    const input = nuovo.querySelector('input');
    const aggiungiFiltro = () => {
      const t = input.value.replace(/\s+/g, ' ').trim();
      if (!t) return;
      if (g.filtri.some(f => f.toLowerCase() === t.toLowerCase())) { tosta(`Il filtro ${t} c'è già.`); return; }
      nelGiorno(g.id, x => { x.filtri.push(t); }, { motivo: 'filtro-aggiunto' });
    };
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); aggiungiFiltro(); } });
    const gettone = (lista, v, nome, testo) => tasto({ testo, classe: 'piano gettone', etichetta: `Togli ${nome}`, onclick: () => togliDa(g, lista, v, nome) });
    return el('section', { class: 'riga s-lente', 'aria-label': 'Lenti e filtri del corredo' },
      nomeSezione('lente', { testo: 'Lenti del corredo', destra: String(g.lenti.length) }),
      el('div', { class: 'gettoni' },
        g.lenti.map(l => gettone('lenti', l, `la lente ${l} mm`, `${l} ×`)),
        tasto({ testo: 'Lente', icona: 'piu', classe: 'piano gettone', id: 'aggiungi-lente', disabled: stato.solaLettura, onclick: async () => {
          const v = await tastierino('', { titolo: 'Lente nuova', sezione: 'lente', unita: 'mm', decimali: false, cifre: 3 });
          if (!v) return;
          if (g.lenti.some(l => focale(l) === focale(v))) { tosta(`La lente ${v} mm c'è già.`); return; }
          nelGiorno(g.id, x => { x.lenti.push(v); x.lenti.sort((a, b) => focale(a) - focale(b)); }, { motivo: 'lente-aggiunta' });
        } })),
      el('div', { class: 'nome s-lente' }, el('span', { class: 'segno s-lente', 'aria-hidden': 'true' }, icona('filtro')), el('span', { testo: 'Filtri' })),
      g.filtri.length ? el('div', { class: 'gettoni' }, g.filtri.map(f => gettone('filtri', f, `il filtro ${f}`, `${f} ×`))) : el('p', { class: 't3', testo: 'Nessun filtro.' }),
      el('div', { class: 'fila giorno-aggiungi' }, nuovo, tasto({ testo: 'Aggiungi', classe: 'piano stretto', id: 'aggiungi-filtro', onclick: aggiungiFiltro })));
  }
  function togliDa(g, lista, v, nome) {
    const k = nelGiorno(g.id, x => { const i = x[lista].indexOf(v); if (i >= 0) x[lista].splice(i, 1); return i; }, { motivo: lista + '-tolto' });
    if (k == null || k < 0) return;
    tosta(`Tolto ${nome}.`, { azione: { nome: 'Annulla', fai: () => nelGiorno(g.id, x => { if (!x[lista].includes(v)) x[lista].splice(Math.min(k, x[lista].length), 0, v); }, { motivo: lista + '-rimesso' }) } });
  }

  // ---------- valori del giorno e scheda della macchina: testi che salvano mentre si scrive ----------
  const testoNel = (g, parte, k) => v => nelGiorno(g.id, x => { x[parte][k] = v; }, { presto: true, motivo: 'testo' });
  function valori(g) {
    return el('section', { class: 'riga s-macchina', 'aria-label': 'Valori del giorno' },
      nomeSezione('macchina', { testo: 'Valori del giorno' }),
      el('p', { class: 't3', testo: 'Ogni setup nuovo parte da questi; il giorno dopo li eredita.' }),
      el('div', { class: 'giorno-griglia' }, NOMI_RESTO.map(([k, nome, modo]) => campo({ etichetta: nome, valore: g.valori[k], id: 'valore-' + k, modo, oninput: testoNel(g, 'valori', k) }))));
  }
  function scheda(g, aperto) {
    return el('section', { class: 'riga s-macchina giorno-scheda', 'aria-label': 'Scheda della macchina' },
      altro({ testo: 'Scheda: camera, codec, lenti, LUT', aperto, figli: NOMI_INTESTAZIONE.map(([k, nome]) => campo({ etichetta: nome, valore: g.intestazione[k], id: 'scheda-' + k, oninput: testoNel(g, 'intestazione', k) })) }));
  }

  // ---------- togliere il giorno: solo se non ha setup, e con Annulla ----------
  function togli(g) {
    if (g.setup.length) return el('p', { class: 't3 giorno-piede', testo: 'Un setup si toglie dalla sua plancia e finisce nel cestino, in Dati. Il giorno si toglie quando non ha più setup.' });
    return el('div', { class: 'giorno-piede' }, tasto({ testo: `Togli ${D.nomeGiorno(g.numero)}`, icona: 'cestino', classe: 'piano', id: 'togli-giorno', disabled: stato.solaLettura, onclick: () => {
      const tolto = stato.solaLettura ? null : stato.cambia(d => {
        const k = d.giorni.findIndex(x => x.id === g.id);
        if (k < 0 || d.giorni[k].setup.length) return null;
        const [x] = d.giorni.splice(k, 1);
        d.giornoAttivo = d.giorni.length ? d.giorni[Math.max(0, k - 1)].id : null;   // si apre il giorno prima
        return { k, giorno: x };
      }, { motivo: 'giorno-tolto' });
      if (!tolto) return;
      tosta(`${D.nomeGiorno(g.numero)} tolto.`, { durata: 6000, azione: { nome: 'Annulla', fai: () => stato.cambia(d => {
        if (!d.giorni.some(x => x.id === tolto.giorno.id)) d.giorni.splice(Math.min(tolto.k, d.giorni.length), 0, tolto.giorno);
        d.giornoAttivo = tolto.giorno.id;
      }, { motivo: 'giorno-rimesso' }) } });
    } }));
  }

  // ---------- caricare le scene dal foglio del giorno (dalla prima versione: foglioScene, anteprimaScene, caricaScene) ----------
  function foglioScene() {
    if (stato.solaLettura) return;
    const c = campo({ etichetta: 'Il testo del foglio del giorno', area: true, id: 'testo-scene', segnaposto: 'giorno: 1\ndata: 2026-12-07\n10 | interno, cucina · giorno | nota' });
    const area = c.querySelector('textarea');
    Object.assign(area, { rows: 7, spellcheck: false }); area.setAttribute('autocapitalize', 'off'); area.setAttribute('autocorrect', 'off');
    const errore = el('p', { class: 'giorno-errore', id: 'errore-scene', role: 'alert', hidden: true });
    const anteprima = el('div', { id: 'anteprima-scene', class: 'giorno-anteprima' });
    const conferma = tasto({ testo: 'Carica', classe: 'azione cresce', id: 'carica-conferma', disabled: true, onclick: () => letto && carica(letto, 'sostituisci') });
    let letto = null;
    const sbaglio = t => { errore.replaceChildren(icona('errore'), el('span', { testo: t + ' I dati non sono cambiati.' })); errore.hidden = false; };
    const aggiorna = () => {
      errore.hidden = true; letto = null; conferma.disabled = true; conferma.textContent = 'Carica';
      const testo = area.value;
      if (!testo.trim()) { anteprima.replaceChildren(); return; }
      const no = testoSbagliato(testo);
      if (no) { anteprima.replaceChildren(); sbaglio(no); return; }
      const l = D.leggiScene(testo), dati = stato.dati, piano = D.pianoCaricamento(dati, l), g = D.giornoAttivo(dati);
      const titolo = [`${l.scene.length} ${l.scene.length === 1 ? 'scena' : 'scene'}`, l.giorno != null ? 'giorno ' + l.giorno : null, l.data ? D.dataBreve(l.data) : null].filter(Boolean).join(' · ');
      const lunghe = l.scene.filter(s => s.etichetta.length > ETICHETTA_LUNGA).length;
      const nodi = [el('div', { class: 'giorno-anteprima-box' },
        el('b', { id: 'titolo-anteprima', testo: titolo }),
        l.scene.length ? el('ol', {}, l.scene.map(sc => el('li', {}, el('b', { testo: sc.etichetta }), sc.descrizione ? ' ' + sc.descrizione : '', sc.nota ? el('span', { class: 't3 giorno-nota', testo: sc.nota }) : null))) : null,
        l.avvisi.length ? el('p', { class: 'giorno-avvisi', testo: l.avvisi.join('; ') }) : null)];
      if (!l.scene.length) { nodi.push(el('p', { class: 't3', testo: 'Nessuna scena letta: una per riga, l\'etichetta prima della prima barra |.' })); anteprima.replaceChildren(...nodi); return; }
      if (lunghe * 2 >= l.scene.length && l.scene.length > 1) nodi.push(el('p', { class: 'giorno-avvisi', id: 'segnale-scene', testo: `${lunghe} etichette su ${l.scene.length} sono più lunghe di ${ETICHETTA_LUNGA} caratteri: di solito sono brevi (17a, 82b). Controlla che la barra | separi l'etichetta dalla descrizione.` }));
      letto = l; conferma.disabled = false;
      if (piano.azione === 'nuovoGiorno') conferma.textContent = `Comincia ${D.nomeGiorno(l.giorno ?? prossimo(dati))} e carica`;
      else if (piano.haScene) {
        conferma.textContent = `Sostituisci le ${g.scene.length} scene`;
        nodi.push(tasto({ testo: 'Aggiungi a quelle di adesso', classe: 'piano', id: 'carica-aggiungi', onclick: () => letto && carica(letto, 'aggiungi') }));
      }
      nodi.push(el('p', { class: 't3', testo: 'I setup già presi non cambiano.' }));
      anteprima.replaceChildren(...nodi);
    };
    area.addEventListener('input', aggiorna);
    const metti = t => { area.value = t; aggiorna(); };
    const file = el('input', { type: 'file', accept: '.txt,text/plain', class: 'solo-lettore', id: 'file-scene', tabindex: '-1', onchange: async e => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';   // lo stesso file si può scegliere di nuovo
      if (!f) return;
      if (f.size > MAX_BYTE) { sbaglio(controllaFile({ length: f.size }).errore); return; }
      const r = controllaFile(new Uint8Array(await f.arrayBuffer()));
      if (r.errore) { sbaglio(r.errore); return; }   // il riquadro e i dati restano come sono
      metti(r.testo);
    } });
    const tasti = el('div', { class: 'fila' },
      navigator.clipboard && navigator.clipboard.readText ? tasto({ testo: 'Incolla', classe: 'piano', id: 'incolla-scene', onclick: async () => {
        try { metti(await navigator.clipboard.readText()); } catch { sbaglio('Il telefono non ha dato il testo copiato: incollalo a mano nel riquadro.'); }
      } }) : null,
      el('label', { class: 'tasto piano', for: 'file-scene' }, icona('giorno'), 'File .txt'), file);
    const strato = foglio.apri({ sezione: 'scena', titolo: 'Carica le scene del giorno', fatto: false,
      corpo: [el('p', { class: 't3', testo: 'Una scena per riga: etichetta | descrizione | nota. In testa, se ci sono, giorno: e data:.' }), tasti, errore, c, anteprima],
      piede: [tasto({ testo: 'Chiudi', classe: 'piano', onclick: () => strato.chiudi('fatto') }), conferma] });

    function carica(l, modo) {
      if (stato.solaLettura) return;
      const d0 = stato.dati, g0 = D.giornoAttivo(d0);
      const prima = { attivo: d0.giornoAttivo, giorno: g0 ? { id: g0.id, scene: D.copia(g0.scene), numero: g0.numero, data: g0.data } : null };
      const g = stato.cambia(d => D.applicaScene(d, l, modo, new Date()), { motivo: 'scene' });
      if (!g || !stato.dati.giorni.some(x => x.id === g.id)) { sbaglio('Scene non caricate: sul telefono c\'erano dati più nuovi, li ho ricaricati. Riprova.'); aggiorna(); return; }
      strato.chiudi('codice');
      const nato = !prima.giorno || prima.giorno.id !== g.id;
      tosta(`${l.scene.length} scene in ${D.nomeGiorno(g.numero)}.`, { durata: 6000, azione: { nome: 'Annulla', fai: () => stato.cambia(d => {
        if (nato) {
          const k = d.giorni.findIndex(x => x.id === g.id);
          if (k >= 0 && !d.giorni[k].setup.length) d.giorni.splice(k, 1);
          d.giornoAttivo = d.giorni.some(x => x.id === prima.attivo) ? prima.attivo : (d.giorni.length ? d.giorni[d.giorni.length - 1].id : null);
        } else {
          const x = d.giorni.find(y => y.id === prima.giorno.id);
          if (x) Object.assign(x, { scene: prima.giorno.scene, numero: prima.giorno.numero, data: prima.giorno.data });
        }
      }, { motivo: 'scene-annullate' }) } });
    }
  }

  rifai();
  const smetti = stato.ascolta(ev => { if (ev.motivo !== 'salvataggio' && ev.motivo !== 'testo') rifai(); });
  return () => smetti();
}
