// Dati camera: la plancia del setup. Una schermata sola che non scorre: in alto ciò che cambia a ogni posizione
// (scena, lente, posizione, da toccare direttamente), sotto le piastrelle delle sezioni, in fondo i ciak con + Ciak
// e Nuovo come questo. Si ridisegna da sola quando i dati cambiano, e solo nelle parti che cambiano.
// I fogli delle sezioni sono di fogli-setup.js, caricato con import() al primo foglio: la plancia tiene l'indirizzo
// (#setup/<id> la plancia, #setup/<id>/<sezione> la plancia con il foglio aperto) e lo cambia, non importa altri luoghi.
import * as D from './dati.js';
import { el, tasto, scelta, scelte, segno, rigaDiretta, passo, valore, piastrella, salvato, tosta, foglio, tastierino } from './ui.js';
import { sezione as trovaSezione, uguale, inclinazioneBreve } from './sezioni.js';

const PIASTRELLE = ['movimento', 'macchina', 'effetti', 'witness'];   // la 2×2; sotto, larga, Foto e note
const POSIZIONE = ['altezza', 'inclinazione', 'distanza'];             // l'ordine dell'"Avanti" del tastierino
// "Nuovo come questo" copia gli stessi campi di nuovoSetup(dati, adesso, true) in dati.js, ma da questo setup
// (nuovoSetup copia l'ultimo del giorno). Se cambia l'elenco là, va cambiato qui.
const COPIATI = ['scena', 'scenaDescrizione', 'inquadratura', 'lente', 'altezza', 'distanza', 'supporto'];

// ---------- stato del modulo ----------
let corrente = null;      // la plancia montata
let fogliP = null, fogliM = null;   // fogli-setup.js: la promessa dell'import e il modulo, quando c'è
const VISTI = new Map();  // id del setup -> campi già guardati in questa apertura della pagina (il "=" sparisce); non si salva

const visti = id => { if (!VISTI.has(id)) VISTI.set(id, new Set()); return VISTI.get(id); };
const segnaVisto = (id, k) => visti(id).add(k);
const indirizzo = (id, sezione) => '#setup/' + encodeURIComponent(id) + (sezione ? '/' + sezione : '');
const ug = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const pieno = v => String(v ?? '').trim() !== '';

function caricaFogli() {
  if (!fogliP) fogliP = import('./fogli-setup.js').then(m => (fogliM = m)).catch(e => { fogliP = null; throw e; });
  return fogliP;
}

// ---------- ciò che app.js chiama ----------
/** Disegna la plancia del setup param.id in radice; con param.sezione apre anche il foglio di quella sezione. */
export function disegna(radice, stato, param = {}) {
  monta(radice, stato, param);
  return () => smonta(corrente);
}

/** Un cambio d'indirizzo dentro il setup: apre, cambia o chiude il foglio senza ridisegnare la plancia.
 *  Se cambia il setup (Nuovo come questo, un indirizzo scritto a mano) ridisegna tutto. */
export function cambiaParametri(param = {}) {
  const m = corrente;
  if (!m || !m.vivo) return;
  if (param.id !== m.id) {
    const { radice, stato } = m;
    smonta(m);
    while (foglio.aperti()) foglio.chiudi('codice');
    monta(radice, stato, param);
    return;
  }
  if (param.sezione) apriFoglio(m, param.sezione);
  else chiudiFoglio(m);
}

// ---------- montare e smontare ----------
function monta(radice, stato, param) {
  const m = { radice, stato, id: param.id, vivo: true, parti: {}, chiavi: {}, salv: null, chiaveSalv: '', spinto: false, voluta: null, chiesta: null };
  corrente = m;
  disegnaTutto(m);
  m.smetti = stato.ascolta(ev => { if (m.vivo) aggiorna(m, ev); });
  m.suRidimensiona = () => { if (m.vivo && m.parti.piastrelle) adatta(m.parti.piastrelle); };
  addEventListener('resize', m.suRidimensiona);
  if (param.sezione) apriFoglio(m, param.sezione);
  return m;
}

function smonta(m) {
  if (!m || !m.vivo) return;
  m.vivo = false;
  if (m.smetti) m.smetti();
  removeEventListener('resize', m.suRidimensiona);
  if (m.chiesta && fogliM) { try { fogliM.chiudiSezione(); } catch (e) { console.error(e); } }
  if (corrente === m) corrente = null;
}

// ---------- i dati del setup ----------
function precedente(g, s) {
  let p = null;
  for (const x of g.setup) if (x.n < s.n && (!p || x.n > p.n)) p = x;
  return p;
}
function contesto(m) {
  const t = m.stato.trova(m.id);
  if (!t) return null;
  const { setup: s, giorno: g } = t;
  const v = visti(m.id);
  return { s, g, prec: precedente(g, s), visto: k => v.has(k), altroGiorno: g.id !== m.stato.dati.giornoAttivo };
}
function trovaIn(dati, id) {
  for (const g of dati.giorni) { const s = g.setup.find(x => x.id === id); if (s) return { s, g }; }
  return null;
}
/** Cambia questo setup: fn(setup, dati). Passa sempre dal salvataggio dell'ossatura (stato.cambia). */
function cambia(m, fn, motivo = 'plancia') {
  return m.stato.cambia(d => { const t = trovaIn(d, m.id); return t ? fn(t.s, d, t.g) : undefined; }, { motivo });
}
/** I valori di un campo già usati oggi, dal setup più recente: i tasti rapidi del tastierino (al massimo 4). */
function usatiOggi(g, leggi) {
  const out = [];
  for (const x of [...g.setup].sort((a, b) => b.n - a.n)) {
    const v = String(leggi(x) ?? '').trim();
    if (v && !out.includes(v)) out.push(v);
    if (out.length >= 4) break;
  }
  return out;
}

// ---------- disegno e ridisegno ----------
const ORDINE = ['testa', 'scena', 'lente', 'posizione', 'piastrelle', 'giu'];

function disegnaTutto(m) {
  const c = contesto(m);
  m.parti = {}; m.chiavi = {};
  if (!c) { m.radice.replaceChildren(perso()); return; }
  for (const nome of ORDINE) { m.parti[nome] = PARTI[nome].crea(m, c); m.chiavi[nome] = chiaveDi(nome, c); }
  const corpo = el('div', { class: 'plancia-corpo', stile: { display: 'flex', 'flex-direction': 'column', gap: 'var(--spazio)', flex: '1 1 auto',
    'min-height': '0', 'overflow-y': 'auto', 'overflow-x': 'hidden', 'overscroll-behavior': 'contain' } },
  m.parti.scena, m.parti.lente, m.parti.posizione, m.parti.piastrelle);
  const pl = el('div', { class: 'plancia', 'aria-label': 'Setup ' + c.s.n, dati: { setup: c.s.id } }, m.parti.testa, corpo, m.parti.giu);
  m.radice.replaceChildren(pl);
  adatta(m.parti.piastrelle);
}

function aggiorna(m, ev) {
  const c = contesto(m);
  if (!c || !m.parti.testa) { disegnaTutto(m); return; }   // il setup è sparito (cestino, altra scheda) o è tornato
  for (const nome of ORDINE) {
    const k = chiaveDi(nome, c);
    if (k === m.chiavi[nome]) continue;
    sostituisci(m, nome, PARTI[nome].crea(m, c));
    m.chiavi[nome] = k;
  }
  aggiornaSalvato(m, ev);
}

const chiaveDi = (nome, c) => JSON.stringify(PARTI[nome].chiave(c));

/** Sostituisce una parte; se il fuoco era lì dentro lo rimette sul tasto nella stessa posizione. Un foglio aperto sopra non si tocca. */
function sostituisci(m, nome, nuovo) {
  const vecchio = m.parti[nome], a = document.activeElement;
  const i = a && vecchio.contains(a) ? [...vecchio.querySelectorAll('button')].indexOf(a) : -1;
  vecchio.replaceWith(nuovo);
  m.parti[nome] = nuovo;
  if (i >= 0) { const b = nuovo.querySelectorAll('button')[i]; if (b) b.focus({ preventScroll: true }); }
  if (nome === 'piastrelle') adatta(nuovo);
}

/** Riassunti delle piastrelle strette: il più lungo che ci sta davvero (misurato, così vale con i caratteri dell'iPhone). */
function adatta(radice) {
  for (const b of radice.querySelectorAll('.piastrella b')) {
    if (!b.candidati) continue;
    for (const t of b.candidati) { b.textContent = t; if (b.scrollWidth <= b.clientWidth + 1) break; }
  }
}

function statoSalvataggio(m, ev) {
  const e = m.stato.esito(), attesa = ev ? ev.inAttesa : m.stato.inAttesa();
  const st = attesa ? 'scrive' : e.ok ? 'ok' : 'errore';
  const ora = e.quando ? D.oraBreve(e.quando) : D.oraBreve(m.stato.dati.salvatoIl);
  return { chiave: st + '|' + ora, el: salvato({ stato: st, ora }) };
}
function aggiornaSalvato(m, ev) {
  if (!m.salv) return;
  const n = statoSalvataggio(m, ev);
  if (n.chiave === m.chiaveSalv) return;
  m.salv.replaceWith(n.el); m.salv = n.el; m.chiaveSalv = n.chiave;
}

function perso() {
  return el('section', { class: 'vuoto-luogo' }, el('h1', { testo: 'Setup non trovato' }),
    el('p', { class: 't3', testo: 'Forse è nel cestino (in Dati), o è stato tolto da un\'altra scheda.' }),
    tasto({ testo: 'Oggi', icona: 'indietro', classe: 'piano', onclick: () => { location.hash = '#oggi'; } }));
}

// ---------- le parti della plancia: chiave (ciò che mostrano) e crea ----------
const PARTI = {
  // ‹ Oggi · Setup 4 · ora · nome della clip (tocco: foglio Scena e clip) · salvato · ⋯
  testa: {
    chiave: c => [c.s.n, c.s.ora, c.s.rullo, c.s.clipDa, c.s.clipA, c.altroGiorno && c.g.numero],
    crea(m, c) {
      const s = c.s, clip = s.clipA ?? s.clipDa, rullo = String(s.rullo || '').trim().toUpperCase();
      const nome = el('b', { class: 'mono' }, el('span', { testo: rullo || '····', stile: { color: 'var(--testo2)' } }), clip == null ? 'C···' : 'C' + D.pad(clip, 3));
      const sopra = ['Setup ' + s.n, c.altroGiorno ? D.nomeGiorno(c.g.numero) : D.oraBreve(s.ora)].filter(Boolean).join(' · ');
      const titolo = el('button', { type: 'button', class: 'titolo', id: 'plancia-clip', 'aria-label': `Scena e clip: ${D.nomeClip(rullo, clip) || 'clip da scrivere'}`,
        stile: { background: 'none', padding: '0', 'min-height': 'var(--tasto)', 'justify-content': 'center' },
        onclick: () => { segnaVisto(m.id, 'scena'); vaiSezione(m, 'scena'); } }, el('span', { class: 't3', testo: sopra }), nome);
      const sv = statoSalvataggio(m, null);
      m.salv = sv.el; m.chiaveSalv = sv.chiave;
      return el('header', { class: 'su' },
        tasto({ testo: 'Oggi', icona: 'indietro', classe: 'piano', id: 'plancia-oggi', onclick: () => { location.hash = '#oggi'; } }),
        titolo, m.salv,
        tasto({ icona: 'puntini', etichetta: 'Ciak e cestino', classe: 'stretto', id: 'plancia-altro', onclick: () => apriAltro(m) }));
    },
  },

  // Scena (un tasto per scena del giorno) · Inq. − + · Clip − +. Senza riga del nome: il riquadro in testa alla fila.
  scena: {
    chiave: c => [c.s.scena, c.s.inquadratura, c.s.clipDa, c.s.clipA, c.s.ciakA, c.s.ciakDa, c.g.scene.map(x => x.etichetta),
      c.prec && [c.prec.scena, c.prec.inquadratura], c.visto('scena'), c.visto('inquadratura')],
    crea(m, c) {
      const { s, g, prec } = c;
      const nomi = g.scene.map(x => x.etichetta).filter(pieno);
      if (pieno(s.scena) && !nomi.includes(s.scena)) nomi.unshift(s.scena);
      const primaScena = !!(prec && pieno(s.scena) && s.scena === prec.scena && !c.visto('scena'));
      const primaInq = !!(prec && pieno(s.inquadratura) && s.inquadratura === prec.inquadratura && !c.visto('inquadratura'));
      const scene = nomi.length
        ? scelte({ valori: nomi, scelto: s.scena, prima: primaScena, strette: true, sezione: 'scena', onscegli: v => {
          segnaVisto(m.id, 'scena');
          if (v === m.stato.trova(m.id)?.setup.scena) { aggiorna(m, null); return; }
          const sc = g.scene.find(x => x.etichetta === v);
          cambia(m, x => { x.scena = v; x.scenaDescrizione = sc ? sc.descrizione || '' : x.scenaDescrizione; }, 'scena');
        } })
        : tasto({ testo: 'Scena da scrivere', classe: 'piano cresce', onclick: () => { segnaVisto(m.id, 'scena'); vaiSezione(m, 'scena'); } });
      // la cella stretta (44 px) non tiene "=12A" a 21 px: la scena "come prima" scende al terzo livello (17 px), com'è attenuata
      const sp = scene.querySelector && scene.querySelector('.scelta.prima');
      if (sp) for (const [k, v] of Object.entries({ 'font-size': 'var(--t3)', gap: '0', padding: '0 2px' })) sp.style.setProperty(k, v);
      const clip = s.ciakA == null || s.ciakA === s.ciakDa ? s.clipDa : (s.clipA ?? s.clipDa);
      return rigaDiretta({ sezione: 'scena', testata: false, figli: [
        el('div', { class: 'fila' }, segno('scena'), scene),
        el('div', { class: 'fila' },
          passo({ etichetta: 'Inq.', valore: pieno(s.inquadratura) ? (primaInq ? '= ' : '') + s.inquadratura : '',
            meno: () => { segnaVisto(m.id, 'inquadratura'); cambia(m, x => { x.inquadratura = D.decrementa(x.inquadratura); }, 'scena'); },
            piu: () => { segnaVisto(m.id, 'inquadratura'); cambia(m, x => { x.inquadratura = D.incrementa(x.inquadratura); }, 'scena'); } }),
          passo({ etichetta: 'Clip', valore: clip == null ? '' : D.pad(clip, 3), meno: () => cambia(m, x => spostaClip(x, -1), 'clip'), piu: () => cambia(m, x => spostaClip(x, +1), 'clip') })),
      ] });
    },
  },

  // Lente: un tasto per focale del corredo, e "Filtri" (foglio Lente); a destra del nome i filtri montati.
  lente: {
    chiave: c => [c.s.lente, c.s.filtri, c.g.lenti, c.prec && [c.prec.lente, c.prec.filtri], c.visto('lente'), c.visto('filtri')],
    crea(m, c) {
      const { s, g, prec } = c;
      const lenti = [...g.lenti]; if (pieno(s.lente) && !lenti.includes(s.lente)) lenti.push(s.lente);
      const filtri = s.filtri || [];
      const primaLente = !!(prec && pieno(s.lente) && s.lente === prec.lente && !c.visto('lente'));
      const primaFiltri = !!(prec && filtri.length && ug(filtri, prec.filtri) && !c.visto('filtri'));
      const tastoFiltri = scelta({ icona: 'filtro', etichetta: 'Filtri', scelto: filtri.length > 0, prima: primaFiltri, sezione: 'lente',
        onclick: () => { segnaVisto(m.id, 'filtri'); vaiSezione(m, 'lente'); } });
      tastoFiltri.id = 'plancia-filtri';
      const figli = lenti.length
        ? [scelte({ valori: lenti, scelto: s.lente, prima: primaLente, sezione: 'lente', dopo: [tastoFiltri], onscegli: v => {
          segnaVisto(m.id, 'lente');
          if (v === m.stato.trova(m.id)?.setup.lente) { aggiorna(m, null); return; }
          cambia(m, x => { x.lente = v; }, 'lente');
        } })]
        : [el('div', { class: 'fila' }, tasto({ testo: 'Lente da scrivere', classe: 'piano cresce', onclick: () => vaiSezione(m, 'lente') }), tastoFiltri)];
      return rigaDiretta({ sezione: 'lente', destra: filtri.length ? (primaFiltri ? '= ' : '') + filtri.join(' · ') : null, figli });
    },
  },

  // Altezza · Inclinazione · Distanza: un tocco apre il tastierino, "Avanti" porta al prossimo valore ancora da prendere.
  posizione: {
    chiave: c => [c.s.altezza, c.s.inclinazione, c.s.distanza, c.prec && [c.prec.altezza, c.prec.inclinazione, c.prec.distanza], POSIZIONE.map(k => c.visto(k))],
    crea(m, c) {
      const { s, prec } = c;
      const prima = k => !!(prec && !c.visto(k) && ug(s[k], prec[k]));
      return rigaDiretta({ sezione: 'posizione', testata: false, figli: [el('div', { class: 'fila' }, segno('posizione'),
        valore({ etichetta: 'Altezza', valore: s.altezza, unita: 'm', prima: prima('altezza'), onclick: () => chiediPosizione(m, 'altezza') }),
        valore({ etichetta: 'Inclin.', valore: inclinazioneBreve(s.inclinazione), prima: prima('inclinazione'), onclick: () => chiediPosizione(m, 'inclinazione') }),
        valore({ etichetta: 'Distanza', valore: s.distanza, unita: 'm', prima: prima('distanza'), onclick: () => chiediPosizione(m, 'distanza') }))] });
    },
  },

  // Le piastrelle: Movimento, Macchina, Effetti, Witness in 2×2, Foto e note larga. Un tocco apre il foglio.
  piastrelle: {
    chiave: c => [...PIASTRELLE, 'foto'].map(k => { const x = trovaSezione(k); return [x.riassunto(c.s, c.g), x.vuota(c.s), uguale(k, c.s, c.prec), c.visto(k)]; }).concat([(c.s.foto || []).length]),
    crea(m, c) {
      return el('div', { class: 'piastrelle' }, PIASTRELLE.map(k => piastrellaPer(m, c, k, false)), piastrellaPer(m, c, 'foto', true));
    },
  },

  // In fondo: i ciak presi (un tocco = buono), + Ciak N, Nuovo come questo.
  giu: {
    chiave: c => [c.s.ciakDa, c.s.ciakA, c.s.buoni],
    crea(m, c) {
      const s = c.s, ciak = D.elencoCiak(s), ultimi = ciak.slice(-4), prossimo = s.ciakA == null ? s.ciakDa : s.ciakA + 1;
      let altri = null;
      if (ciak.length > 4) {
        const nascosti = ciak.slice(0, -4);
        altri = scelta({ testo: nascosti.length > 1 ? `${nascosti[0]}–${nascosti[nascosti.length - 1]}` : String(nascosti[0]), etichetta: 'Tutti i ciak', onclick: () => apriAltro(m) });
        altri.classList.add('altri');
        altri.setAttribute('aria-label', `Ciak da ${nascosti[0]} a ${nascosti[nascosti.length - 1]}: tutti i ciak`);
      }
      return el('footer', { class: 'giu s-ciak' },
        el('div', { class: 'ciak-fila', stile: { 'min-height': 'var(--tasto)' } }, el('span', { class: 't3', testo: 'Ciak' }), altri,
          ultimi.map(n => {
            const b = scelta({ testo: n, scelto: s.buoni.includes(n), onclick: () => cambia(m, x => { x.buoni = x.buoni.includes(n) ? x.buoni.filter(v => v !== n) : [...x.buoni, n].sort((a, b) => a - b); }, 'buono') });
            b.setAttribute('aria-label', `Ciak ${n}${s.buoni.includes(n) ? ', buono' : ''}: tocca per segnarlo buono`);
            return b;
          }),
          ciak.length ? null : el('span', { class: 't3', testo: 'nessuno ancora' })),
        el('div', { class: 'fila' },
          tasto({ testo: 'Ciak ' + prossimo, icona: 'piu', classe: 'azione cresce strisce', id: 'piu-ciak', onclick: () => piuCiak(m) }),
          tasto({ testo: 'Nuovo come questo', classe: 'piano due', id: 'nuovo-come', onclick: () => nuovoComeQuesto(m) })));
    },
  },
};

function piastrellaPer(m, c, chiave, larga) {
  const x = trovaSezione(chiave), { s, g, prec } = c;
  const vuota = x.vuota(s), lungo = x.riassunto(s, g);
  const p = piastrella({ sezione: chiave, riassunto: lungo, vuota, prima: !vuota && uguale(chiave, s, prec) && !c.visto(chiave), larga,
    // le miniature (span.mini / img.mini) le mette l'unità delle foto nell'interfaccia; riquadri vuoti sembravano foto rotte
    extra: [],
    onclick: () => { segnaVisto(m.id, chiave); vaiSezione(m, chiave); } });
  p.setAttribute('aria-label', `${x.nome}: ${vuota || !lungo ? 'da prendere' : lungo}`);
  // stretta: dal riassunto intero a quello con "+N", il primo che ci sta (adatta, dopo che è nella pagina)
  if (!vuota && lungo && !larga) p.querySelector('b').candidati = [...new Set([lungo, x.riassunto(s, g, 18), x.riassunto(s, g, 14), x.riassunto(s, g, 11)])].filter(Boolean);
  return p;
}

// ---------- azioni ----------
/** Clip − / +: senza ciak (o con uno solo) sposta la clip del setup; con più ciak sposta l'ultima (la macchina ne ha fatta una in più o in meno). */
function spostaClip(x, d) {
  if (x.clipDa == null) { if (d > 0) { x.clipDa = 1; if (x.ciakA != null) x.clipA = 1 + x.ciakA - x.ciakDa; } return; }
  if (x.ciakA == null || x.ciakA === x.ciakDa) {
    const n = Math.max(1, x.clipDa + d), k = n - x.clipDa;
    x.clipDa = n; if (x.clipA != null) x.clipA += k;
  } else x.clipA = Math.max(x.clipDa, (x.clipA ?? x.clipDa) + d);
}

function piuCiak(m) {
  cambia(m, x => D.aggiungiCiak(x), 'ciak');
  const b = m.parti.giu && m.parti.giu.querySelector('.ciak-fila > .scelta:last-of-type');
  if (b) b.classList.add('batte');
}

function nuovoComeQuesto(m) {
  const t = m.stato.trova(m.id);
  if (!t) return;
  let nuovo;
  try {
    nuovo = m.stato.cambia(d => {
      const q = trovaIn(d, m.id).s;
      const s = D.nuovoSetup(d, new Date(), false);   // numero, ora, rullo e clip dopo l'ultima usata
      for (const k of COPIATI) s[k] = q[k];
      s.filtri = [...(q.filtri || [])]; s.movimenti = [...(q.movimenti || [])];
      s.inclinazione = { ...q.inclinazione }; s.resto = { ...q.resto };
      s.witness = { ...q.witness, file: '' };
      return s;
    }, { motivo: 'nuovo' });
  } catch (e) {
    tosta(e.message === 'nessun giorno' ? 'Nessun giorno attivo: aprilo in Giorno, poi riprova.' : 'Nuovo setup non creato: ' + e.message);
    return;
  }
  if (!nuovo) return;
  const da = t.setup.n, idPrima = m.id, idNuovo = nuovo.id, stato = m.stato;
  location.replace(indirizzo(idNuovo));   // replace: il tasto indietro torna a Oggi, non al setup prima
  tosta(`Setup ${nuovo.n} come il ${da}: il segno = dice ciò che è rimasto uguale.`, { durata: 6000, azione: { nome: 'Annulla', fai: () => {
    stato.cambia(d => {
      const q = trovaIn(d, idNuovo); if (!q) return;
      const intatto = q.s.ciakA == null && !(q.s.foto || []).length && !pieno(q.s.note);
      if (intatto) q.g.setup.splice(q.g.setup.indexOf(q.s), 1); else D.eliminaSetup(d, q.g.id, idNuovo, new Date());
    }, { motivo: 'annullato' });
    location.replace(indirizzo(idPrima));
  } } });
}

/** Il tastierino di ui.js, con una differenza: il valore che c'è si mostra selezionato e il primo tasto (cifra o virgola)
 *  lo sostituisce, come un campo che si apre con tutto selezionato; Cancella lo corregge. Senza, da 1,45 a 1,6 servirebbe
 *  un tocco in più su Svuota. Da portare in ui.js come opzione del tastierino (proposta nel rapporto). */
function numero(valoreIniziale, opzioni) {
  const pr = tastierino(valoreIniziale, opzioni);
  const corpo = [...document.querySelectorAll('.foglio.con-tastierino.aperto .tastierino')].at(-1);
  if (!corpo || !corpo.premi || !pieno(valoreIniziale)) return pr;
  let toccato = false;
  const scritto = corpo.querySelector('.valore-scritto');
  if (scritto) for (const [k, v] of Object.entries({ background: 'color-mix(in srgb, var(--c) 35%, transparent)', 'border-radius': '6px', padding: '0 4px' })) scritto.style.setProperty(k, v);
  const primo = k => { if (toccato) return; toccato = true; if (/^(\d|,)$/.test(k)) corpo.premi('svuota'); };
  corpo.querySelector('.tastierino-tasti')?.addEventListener('click', ev => { const b = ev.target.closest('[data-k]'); if (b) primo(b.dataset.k); }, true);
  const tasti = ev => { if (ev.metaKey || ev.ctrlKey || ev.altKey) return; const k = ev.key === '.' ? ',' : ev.key; if (/^(\d|,|Backspace|Delete)$/.test(k)) primo(k); };
  document.addEventListener('keydown', tasti, true);   // prima di quello di ui.js, che ascolta senza cattura
  return pr.finally(() => document.removeEventListener('keydown', tasti, true));
}

/** Altezza, inclinazione, distanza col tastierino nostro. "Avanti" porta al prossimo valore ancora vuoto; se sono tutti presi, "Fatto". */
async function chiediPosizione(m, primo) {
  let campo = primo;
  while (campo && m.vivo) {
    const c = contesto(m); if (!c) return;
    const dopo = POSIZIONE.slice(POSIZIONE.indexOf(campo) + 1).find(k => (k === 'inclinazione' ? !inclinazioneBreve(c.s.inclinazione) : !pieno(c.s[k])));
    const ok = await chiediUno(m, campo, !!dopo);
    if (!ok) return;
    campo = dopo;
  }
}
async function chiediUno(m, campo, avanti) {
  const c = contesto(m); if (!c) return false;
  const { s, g } = c;
  if (campo !== 'inclinazione') {
    const v = await numero(s[campo] || '', { titolo: campo === 'altezza' ? 'Altezza' : 'Distanza', sezione: 'posizione', unita: 'm', avanti, rapidi: usatiOggi(g, x => x[campo]) });
    if (v === null || !m.vivo) return false;
    segnaVisto(m.id, campo);
    if (v === String(m.stato.trova(m.id)?.setup[campo] ?? '')) aggiorna(m, null); else cambia(m, x => { x[campo] = v; }, 'posizione');
    return true;
  }
  let verso = (s.inclinazione && s.inclinazione.verso) || '';
  // Su / In bolla / Giù sopra il tastierino; "In bolla" conferma subito (0°)
  const sopra = scelte({ valori: [{ valore: 'su', testo: 'Su' }, { valore: 'bolla', testo: 'In bolla' }, { valore: 'giu', testo: 'Giù' }], scelto: verso, sezione: 'posizione', larghe: true, onscegli: v => {
    verso = v;
    const k = sopra.closest('.tastierino');
    if (v === 'bolla' && k && k.premi) { k.premi('svuota'); k.premi('0'); k.premi('fatto'); }
  } });
  for (;;) {
    const v = await numero(verso === 'bolla' ? '0' : (s.inclinazione && s.inclinazione.gradi) || '', { titolo: 'Inclinazione', sezione: 'posizione', unita: '°', cifre: 3, avanti, sopra,
      rapidi: usatiOggi(g, x => (x.inclinazione && x.inclinazione.verso !== 'bolla' ? x.inclinazione.gradi : '')) });
    if (v === null || !m.vivo) return false;
    const n = Number(v.replace(',', '.'));
    if (v !== '' && verso !== 'bolla' && !(n >= 0 && n <= 90)) { tosta('L\'inclinazione va da 0 a 90 gradi.'); continue; }
    segnaVisto(m.id, 'inclinazione');
    const nuova = verso === 'bolla' ? { verso: 'bolla', gradi: '0' } : { verso, gradi: v };
    if (ug(nuova, m.stato.trova(m.id)?.setup.inclinazione)) aggiorna(m, null); else cambia(m, x => { x.inclinazione = nuova; }, 'posizione');
    return true;
  }
}

/** Il pannello del setup (⋯ in testata, o il tasto dei ciak nascosti): tutti i ciak, il primo ciak, togli l'ultimo, cestino. */
function apriAltro(m) {
  let pann = null;
  const rifai = () => { if (pann && !pann.chiuso && m.vivo) pann.cambia({ corpo: corpo() }); };
  const corpo = () => {
    const c = contesto(m); if (!c) return [];
    const s = c.s, ciak = D.elencoCiak(s);
    return [
      el('div', { class: 'gruppo s-ciak' }, el('span', { class: 't3', testo: ciak.length ? 'Ciak presi: toccane uno per segnarlo buono' : 'Nessun ciak ancora: + Ciak in fondo alla plancia.' }),
        ciak.length ? scelte({ valori: ciak, scelto: s.buoni, multipla: true, onscegli: (n, acceso) => cambia(m, x => {
          x.buoni = acceso ? [...new Set([...x.buoni, n])].sort((a, b) => a - b) : x.buoni.filter(v => v !== n);
        }, 'buono') }) : null),
      el('div', { class: 'fila' },
        valore({ etichetta: 'Primo ciak', valore: String(s.ciakDa), onclick: async () => {
          const v = await numero(String(s.ciakDa), { titolo: 'Primo ciak', decimali: false, cifre: 3 });
          const n = parseInt(v, 10);
          if (v === null || !(n >= 1) || !m.vivo) return;
          cambia(m, x => { const d = n - x.ciakDa; if (!d) return; x.ciakDa = n; if (x.ciakA != null) x.ciakA += d; x.buoni = x.buoni.map(b => b + d); }, 'ciak');
          rifai();
        } }),
        tasto({ testo: 'Togli l\'ultimo', disabled: !ciak.length, id: 'togli-ciak', onclick: () => { cambia(m, x => D.togliCiak(x), 'ciak'); rifai(); } })),
      tasto({ testo: 'Sposta nel cestino', icona: 'cestino', classe: 'piano pericolo', id: 'cestina-setup', onclick: () => cestina(m, pann) }),
    ];
  };
  const c = contesto(m); if (!c) return;
  pann = foglio.apri({ titolo: 'Setup ' + c.s.n, corpo: corpo(), classe: 'pannello-setup' });
}

function cestina(m, pann) {
  const c = contesto(m); if (!c) return;
  const { s, g } = c, n = s.n, id = s.id, stato = m.stato;
  if (pann) pann.chiudi('codice');
  stato.cambia(d => D.eliminaSetup(d, g.id, id, new Date()), { motivo: 'cestino' });
  location.hash = '#oggi';
  tosta(`Setup ${n} nel cestino.`, { durata: 6000, azione: { nome: 'Riprendi', fai: () => {
    stato.cambia(d => D.riprendiSetup(d, id), { motivo: 'ripreso' });
    location.hash = indirizzo(id);
  } } });
}

// ---------- i fogli delle sezioni (fogli-setup.js, unità 5) ----------
/** Tocco su una piastrella, su Filtri o sul nome della clip: l'indirizzo passa a #setup/<id>/<sezione>; il foglio lo apre cambiaParametri. */
function vaiSezione(m, sezione) {
  if (!m.vivo) return;
  aggiorna(m, null);   // il "=" di ciò che si apre sparisce subito, sotto il foglio
  m.spinto = true;
  location.hash = indirizzo(m.id, sezione);
}

async function apriFoglio(m, sezione) {
  m.voluta = sezione;
  let F;
  try { F = await caricaFogli(); }
  catch {
    if (!m.vivo || m.voluta !== sezione) return;
    m.voluta = null;
    tosta('Il foglio della sezione non si apre: il suo file non si carica. La plancia resta com\'è.');
    tornaAllaPlancia(m);
    return;
  }
  if (!m.vivo || m.voluta !== sezione || m.chiesta === sezione) return;   // nel frattempo si è tornati alla plancia, o è già lì
  try {
    F.apriSezione(m.stato, { id: m.id, sezione, onsezione: k => suSezione(m, k), onchiudi: () => suChiudi(m) });
    m.chiesta = sezione;
  } catch (e) {
    console.error(e);
    m.voluta = null;
    tosta('Il foglio della sezione non si apre: ' + e.message);
    tornaAllaPlancia(m);
  }
}
function chiudiFoglio(m) {
  m.voluta = null; m.spinto = false;
  if (m.chiesta && fogliM) { try { fogliM.chiudiSezione(); } catch (e) { console.error(e); } }
  m.chiesta = null;
}
/** L'utente ha cambiato sezione da dentro il foglio: l'indirizzo segue, senza una voce in più nella cronologia. */
function suSezione(m, k) {
  if (!m.vivo) return;
  segnaVisto(m.id, k);
  aggiorna(m, null);
  location.replace(indirizzo(m.id, k));
}
/** Il foglio si è chiuso (Fatto, tocco fuori, Esc): l'indirizzo torna alla plancia. */
function suChiudi(m) {
  if (!m.vivo) return;
  m.chiesta = null; m.voluta = null;
  if (m.spinto) { m.spinto = false; history.back(); } else location.replace(indirizzo(m.id));
}
function tornaAllaPlancia(m) {
  if (m.spinto) { m.spinto = false; history.back(); } else history.replaceState(null, '', indirizzo(m.id));
}
