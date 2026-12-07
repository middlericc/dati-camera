// Dati camera: Oggi, il luogo del set. I setup del giorno, il più nuovo in cima, e in basso, vicino al pollice,
// il gesto per prenderne uno nuovo: "Come il precedente" (il più grande) o "Nuovo setup" vuoto.
// Porta alla plancia cambiando l'indirizzo (#setup/<id>), mai importandone il file. Scrive nei dati solo con stato.cambia.
import * as D from './dati.js';
import { el, tasto, striscia, tosta } from './ui.js';
import { icona } from './icone.js';
import { SEZIONI } from './sezioni.js';

const ORA_GIALLA = 18;   // dalle 18 ciò che non è uscito dal telefono diventa una striscia gialla (progetto, punto 5)

/** Il foglio di stile di questo luogo, una volta sola (stessa origine: la CSP lo lascia passare). */
function stile(nome) {
  if (document.querySelector(`link[data-stile="${nome}"]`)) return;
  document.head.append(el('link', { rel: 'stylesheet', href: new URL(nome, import.meta.url).href, dati: { stile: nome } }));
}
const vai = chiave => { location.hash = '#' + chiave; };

// ---------- testi (portati dalla prima versione: dataLunga, clipTesto) ----------
function dataLunga(iso) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(iso || '');
  if (!m) return 'senza data';
  try { return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }); } catch { return D.dataBreve(iso); }
}
const clipTesto = s => (s.clipDa == null ? '' : D.nomeClip(s.rullo, s.clipDa) + (s.clipA != null && s.clipA !== s.clipDa ? '–C' + D.pad(s.clipA, 3) : ''));
const ciakTesto = s => `${D.elencoCiak(s).length} ciak`;
// "del 9 dic", "dell'8 dic"; "il 9 dic", "l'8 dic"
const del = t => (/^(8|11) /.test(t) ? "dell'" + t : 'del ' + t);
const il = t => (/^(8|11) /.test(t) ? "l'" + t : 'il ' + t);
function fareTesto(f) {
  const parti = [f.setup && `${f.setup} setup`, f.foto && `${f.foto} foto`].filter(Boolean);
  return parti.join(' e ') + (f.setup ? ' non ancora usciti dal telefono' : ' non ancora uscite dal telefono');
}
/** Le sezioni che hanno qualcosa (la Witness solo se accesa): per i segni colorati di ogni riga. */
const piene = s => SEZIONI.filter(x => (x.chiave === 'witness' ? !!(s.witness && s.witness.accesa) : !x.vuota(s)));

/** Disegna Oggi in radice (#schermo, già vuoto). Restituisce la funzione che smonta. */
export function disegna(radice, stato) {
  stile('luogo-oggi.css');
  const box = el('section', { class: 'oggi', 'aria-label': 'Oggi' });
  radice.append(box);
  let occupato = false;   // un tocco doppio su "Come il precedente" non prende due setup
  const chiaveTempo = () => { const a = new Date(); return D.dataIso(a) + (a.getHours() >= ORA_GIALLA ? '+' : ''); };
  let tempo = chiaveTempo();

  function rifai() {
    const vecchio = box.querySelector('.elenco'), y = vecchio ? vecchio.scrollTop : 0;
    box.replaceChildren(...contenuto().filter(Boolean));
    const nuovo = box.querySelector('.elenco'); if (nuovo) nuovo.scrollTop = y;
  }

  function contenuto() {
    const dati = stato.dati, g = D.giornoAttivo(dati), adesso = new Date();
    if (!g) return primoAvvio(dati);
    const setup = [...g.setup].sort((a, b) => (b.n || 0) - (a.n || 0));
    let fare = null; try { fare = stato.daFare(); } catch (e) { console.error(e); }
    const daFare = fare && fare.setup + fare.foto ? fareTesto(fare) : '';
    const giallo = daFare && adesso.getHours() >= ORA_GIALLA;
    return [
      el('header', { class: 'oggi-testa' },
        el('h1', {}, D.nomeGiorno(g.numero), el('span', { class: 'oggi-data', testo: dataLunga(g.data) })),
        el('p', { class: 't3', id: 'oggi-sotto', testo: [setup.length ? `${setup.length} setup` : 'nessun setup', !giallo && daFare].filter(Boolean).join(' · ') })),
      cambioGiorno(dati, g, adesso),
      giallo ? striscia({ tipo: 'avviso', testo: daFare + '.', azione: { nome: 'Dati', fai: () => vai('dati') } }) : null,
      setup.length ? el('div', { class: 'elenco', id: 'oggi-elenco' }, setup.map((s, i) => riga(s, i === 0))) : senzaSetup(g),
      piede(setup.length ? D.ultimoSetup(dati, g) : null),
    ];
  }

  // ---------- stati vuoti: nessun giorno; giorno senza setup (e senza scene) ----------
  function primoAvvio(dati) {
    const n = ((dati.giorni[dati.giorni.length - 1] || {}).numero || 0) + 1;
    return [
      el('section', { class: 'vuoto-luogo', id: 'oggi-vuoto' },
        el('span', { class: 'segno', 'aria-hidden': 'true' }, icona('giorno')),
        el('h1', { testo: 'Nessun giorno' }),
        el('p', { class: 't3', testo: 'Prima si prepara il giorno: numero, data, scene dal foglio del giorno e lenti. Poi i setup si prendono da qui, a tocchi.' })),
      el('footer', { class: 'oggi-giu' },
        tasto({ testo: `Comincia ${D.nomeGiorno(n)}`, icona: 'piu', classe: 'azione cresce', id: 'oggi-primo', disabled: stato.solaLettura, onclick: () => {
          const g = stato.cambia(d => D.creaGiorno(d, new Date()), { motivo: 'giorno-nuovo' });
          if (g && stato.dati.giorni.some(x => x.id === g.id)) vai('giorno');
        } })),
    ];
  }
  function senzaSetup(g) {
    return el('section', { class: 'vuoto-luogo', id: 'oggi-vuoto' },
      el('span', { class: 'segno s-scena', 'aria-hidden': 'true' }, icona('ciak')),
      el('h1', { testo: 'Nessun setup' }),
      el('p', { class: 't3', testo: `Il primo di ${D.nomeGiorno(g.numero)} lo prendi con Nuovo setup, qui sotto: ora, rullo e clip li mette da solo.` }),
      g.scene.length ? null : el('p', { class: 't3', testo: 'Le scene del giorno non ci sono ancora: si caricano in Giorno, dal foglio del giorno.' }),
      g.scene.length ? null : tasto({ testo: 'Carica le scene', icona: 'giorno', classe: 'piano', id: 'oggi-scene', onclick: () => vai('giorno') }));
  }

  // ---------- cambio di giorno: lo dice e propone, non crea nulla da solo e non nasconde il giorno aperto ----------
  function cambioGiorno(dati, g, adesso) {
    const oggiIso = D.dataIso(adesso);
    if (g.data === oggiIso) return null;
    const quando = g.data ? del(D.dataBreve(g.data)) : 'senza data';
    const diOggi = [...dati.giorni].reverse().find(x => x.data === oggiIso);
    if (diOggi) return striscia({ tipo: 'avviso', testo: `Stai guardando ${D.nomeGiorno(g.numero)}, ${quando}: i setup nuovi finiscono lì.`,
      azione: { nome: `Vai a ${D.nomeGiorno(diOggi.numero)}`, fai: () => stato.cambia(d => { d.giornoAttivo = diOggi.id; }, { motivo: 'giorno-attivo' }) } });
    const n = ((dati.giorni[dati.giorni.length - 1] || {}).numero || 0) + 1;
    return striscia({ tipo: 'avviso', testo: `${D.nomeGiorno(g.numero)} è ${quando}; oggi è ${il(D.dataBreve(oggiIso))}.`,
      azione: { nome: `Comincia ${D.nomeGiorno(n)}`, fai: cominciaGiorno } });
  }
  function cominciaGiorno() {
    if (stato.solaLettura) return;
    const primaAttivo = stato.dati.giornoAttivo;
    const g = stato.cambia(d => D.creaGiorno(d, new Date()), { motivo: 'giorno-nuovo' });
    if (!g || !stato.dati.giorni.some(x => x.id === g.id)) { tosta('Giorno non cominciato: sul telefono c\'erano dati più nuovi, li ho ricaricati. Riprova.'); return; }
    tosta(`${D.nomeGiorno(g.numero)} cominciato, con la data di oggi.`, { durata: 6000, azione: { nome: 'Annulla', fai: () => stato.cambia(d => {
      const k = d.giorni.findIndex(x => x.id === g.id);
      if (k >= 0 && !d.giorni[k].setup.length) d.giorni.splice(k, 1);
      d.giornoAttivo = d.giorni.some(x => x.id === primaAttivo) ? primaAttivo : (d.giorni.length ? d.giorni[d.giorni.length - 1].id : null);
    }, { motivo: 'giorno-annullato' }) } });
  }

  // ---------- una riga per setup: ciò che serve per ritrovarlo, e i segni delle sezioni che hanno qualcosa ----------
  function riga(s, ultimo) {
    const titolo = s.scena ? `Scena ${s.scena}` + (s.inquadratura ? ` · inq. ${s.inquadratura}` : '') : 'Scena da scegliere';
    const dett = [s.lente ? `${s.lente} mm` : 'lente da scegliere', clipTesto(s)].filter(Boolean).join(' · ');
    const p = piene(s);
    return el('button', { type: 'button', class: 'riga-setup' + (ultimo ? ' ora' : ''), dati: { setup: s.id }, onclick: () => vai('setup/' + encodeURIComponent(s.id)) },
      el('span', { class: 'n', testo: String(s.n ?? '') }),
      el('span', { class: 'cresce' },
        el('b', { class: s.scena ? null : 'da-scegliere', testo: titolo }),
        el('span', { class: 't3', testo: dett }),
        el('span', { class: 'contiene' },
          SEZIONI.map(x => el('span', { class: 's-' + x.chiave + (p.includes(x) ? ' pieno' : ''), dati: { sezione: x.chiave } }, icona(x.icona))),
          el('span', { class: 'solo-lettore', testo: 'Contiene: ' + (p.map(x => x.nome).join(', ') || 'niente') }))),
      el('span', { class: 'dx' }, el('b', { testo: D.oraBreve(s.ora) }), el('span', { class: 't3', testo: ciakTesto(s) })));
  }

  // ---------- il gesto: in basso, il più grande è "Come il precedente" ----------
  function piede(prec) {
    const ferma = stato.solaLettura;
    if (!prec) return el('footer', { class: 'oggi-giu' }, tasto({ testo: 'Nuovo setup', icona: 'piu', classe: 'azione cresce', id: 'nuovo', disabled: ferma, onclick: () => prendi(false) }));
    const da = [`S${prec.n}`, prec.scena, prec.lente && prec.lente + ' mm'].filter(Boolean).join(' · ');
    return el('footer', { class: 'oggi-giu' },
      tasto({ testo: 'Nuovo setup', classe: 'piano due', id: 'nuovo', disabled: ferma, onclick: () => prendi(false) }),
      el('button', { type: 'button', class: 'tasto azione cresce oggi-come', id: 'come', disabled: ferma, onclick: () => prendi(true) },
        el('span', { class: 'oggi-come-1', testo: 'Come il precedente' }), el('span', { class: 'oggi-come-2', testo: 'da ' + da })));
  }
  function prendi(come) {
    if (occupato || stato.solaLettura) return;
    occupato = true;
    let s = null;
    try { s = stato.cambia(d => D.nuovoSetup(d, new Date(), come), { motivo: 'setup-nuovo' }); }
    catch (e) { occupato = false; tosta('Setup non preso: ' + e.message); return; }
    if (!s || !stato.trova(s.id)) { occupato = false; tosta('Setup non preso: sul telefono c\'erano dati più nuovi, li ho ricaricati. Riprova.'); return; }
    vai('setup/' + encodeURIComponent(s.id));   // se il salvataggio fallisce il setup resta in memoria e la striscia rossa lo dice
  }

  rifai();
  const smetti = stato.ascolta(ev => { if (ev.motivo !== 'salvataggio') rifai(); });
  // a mezzanotte e alle 18 cambia ciò che Oggi dice: si ridisegna quando cambia la data o la fascia, e quando si torna alla pagina
  const controlla = () => { const k = chiaveTempo(); if (k !== tempo) { tempo = k; rifai(); } };
  const orologio = setInterval(controlla, 30000);
  const visibile = () => { if (!document.hidden) controlla(); };
  document.addEventListener('visibilitychange', visibile);
  return () => { smetti(); clearInterval(orologio); document.removeEventListener('visibilitychange', visibile); };
}
