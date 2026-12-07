// Campionario di Dati camera: ogni pezzo di ui.js in ogni stato, e una plancia finta montata con i pezzi veri
// nel caso peggiore (8 lenti, 6 scene, 12 ciak). Dati di fantasia, nessuna logica. Serve a giudicare il sistema visivo
// e alle prove (prove\campionario.mjs).
import * as ui from './ui.js';
import { icona, nomiIcone } from './icone.js';
import { SEZIONI } from './sezioni.js';
import { CONFIG } from './config.js';

const { el, tasto, scelta, scelte, segno, nomeSezione, rigaDiretta, passo, valore, piastrella, altro, campo, parola, striscia, salvato, barraLuoghi, pallino, foglio, tastierino, costruisciTastierino } = ui;
const radice = document.getElementById('campionario');
radice.replaceChildren();
for (const [p, v] of Object.entries({ display: 'flex', 'flex-direction': 'column', gap: '14px', padding: '16px 12px 40px' })) radice.style.setProperty(p, v);

const blocco = (titolo, ...figli) => el('section', { class: 'gruppo', 'aria-label': titolo, stile: { gap: '8px' } },
  el('h2', { class: 't3', testo: titolo, stile: { 'border-bottom': '1px solid var(--bordo)', 'padding-bottom': '4px', 'margin-top': '10px' } }), figli);
const fila = (...f) => el('div', { class: 'fila', stile: { 'flex-wrap': 'wrap' } }, f);

// ---------- testa ----------
radice.append(
  el('header', { class: 'testa' }, el('h1', { testo: 'Campionario' }), el('span', { class: 't3', testo: 'Dati camera, seconda versione: i pezzi e i loro stati' })),
  striscia({ tipo: 'info', testo: 'Provvisorio: i colori esatti delle sezioni, le icone, i nomi delle sezioni, i tre livelli di dettaglio, il tastierino nostro (piano B: la tastiera di iOS), le chicche.' }),
);

// ---------- plancia finta, caso peggiore ----------
const SCENE = ['12A', '12B', '14', '21', '33', '47'];
const LENTI = ['14', '18', '25', '35', '50', '75', '100', '135'];
const s = { scena: '12A', inquadratura: '3', rullo: 'A001', clipDa: 12, lente: '35', filtri: ['ND .6'], altezza: '1,45', inclinazione: { verso: 'giu', gradi: '5' }, distanza: '',
  supporto: 'Carrello', movimenti: ['Avanti'], resto: { fps: '24', otturatore: '180°', iso: '800', bianco: '5600', diaframma: '', fuoco: '' },
  inPiu: { cleanPlate: true, sfere: false, hdri: true, hdriN: '4', misure: false, foto: false }, witness: { accesa: false }, note: 'Riflesso sul vetro a sinistra, da togliere', foto: [{}, {}] };
const prec = { ...s, supporto: 'Carrello', movimenti: ['Avanti'] };
const telefono = el('div', { class: 'telefono plancia', id: 'plancia-finta', 'aria-label': 'Plancia finta, 390 per 844',
  stile: { height: '844px', 'flex-direction': 'column', display: 'flex', margin: '0 -12px', padding: 'calc(var(--sicuro-su) + 4px) 12px 0', overflow: 'hidden',
    background: 'var(--fondo)', 'box-shadow': '0 0 0 1px var(--bordo)', '--sicuro-su': '47px', '--sicuro-giu': '34px', flex: 'none' } },
  el('header', { class: 'su' }, tasto({ testo: 'Oggi', icona: 'indietro', classe: 'piano' }),
    el('div', { class: 'titolo' }, el('span', { class: 't3', testo: 'Setup 4 · 14:32' }), el('b', { class: 'mono', testo: 'A001 C012' })), salvato({ ora: '14:32' })),
  rigaDiretta({ sezione: 'scena', testata: false, figli: [
    el('div', { class: 'fila' }, segno('scena'), scelte({ valori: SCENE, scelto: s.scena, strette: true })),
    el('div', { class: 'fila' }, passo({ etichetta: 'Inq.', valore: s.inquadratura }), passo({ etichetta: 'Clip', valore: '012' })),
  ] }),
  rigaDiretta({ sezione: 'lente', destra: 'ND .6', figli: [
    scelte({ valori: LENTI, scelto: s.lente, dopo: [scelta({ icona: 'filtro', etichetta: 'Filtri' })] }),
  ] }),
  rigaDiretta({ sezione: 'posizione', testata: false, figli: [
    el('div', { class: 'fila' }, segno('posizione'), valore({ etichetta: 'Altezza', valore: '1,45', unita: 'm' }), valore({ etichetta: 'Inclin.', valore: '↓ 5°' }), valore({ etichetta: 'Distanza' })),
  ] }),
  el('div', { class: 'piastrelle' },
    ui.piastrellaDi('movimento', s, prec), ui.piastrellaDi('macchina', s, { ...prec, resto: {} }), ui.piastrellaDi('effetti', s, null), ui.piastrellaDi('witness', s, null),
    ui.piastrellaDi('foto', s, null, null, { larga: true, extra: [el('span', { class: 'mini' }), el('span', { class: 'mini' })] })),
  el('footer', { class: 'giu s-ciak' },
    el('div', { class: 'ciak-fila' }, el('span', { class: 't3', testo: 'Ciak' }), scelta({ testo: '1–8', etichetta: 'Ciak da 1 a 8' }), ...[9, 10, 11, 12].map(n => scelta({ testo: n, scelto: n === 10 || n === 12 }))),
    el('div', { class: 'fila' }, tasto({ testo: 'Ciak 13', icona: 'piu', classe: 'azione cresce strisce' }), tasto({ testo: 'Nuovo come questo', classe: 'piano due' }))),
);
telefono.querySelector('.giu .ciak-fila > .scelta').classList.add('altri');
radice.append(blocco('Plancia finta · caso peggiore: 8 lenti, 6 scene, 12 ciak · margini dell\'iPhone simulati', telefono));

// ---------- sezioni ----------
radice.append(blocco('Sezioni: riquadro, nome, scelta accesa', SEZIONI.map(x =>
  el('div', { class: 'fila' }, el('div', { class: 'cresce' }, nomeSezione(x.chiave, { destra: '--' + x.chiave })), scelta({ testo: 'Scelto', scelto: true, sezione: x.chiave }), segno(x.chiave, { pieno: true }))),
));

// ---------- gerarchia ----------
radice.append(blocco('Gerarchia: primo, secondo, terzo livello',
  el('div', { class: 'riga' }, el('b', { class: 't1 mono', testo: 'A001 C012' }), el('b', { class: 't2', testo: '1,45 m · 35 mm' }), el('span', { class: 't3', testo: 'Altezza, nomi di sezione, aiuti' }))));

// ---------- tasti e scelte ----------
radice.append(blocco('Tasti',
  fila(tasto({ testo: 'Tasto' }), tasto({ testo: 'Piano', classe: 'piano' }), tasto({ testo: 'Spento', disabled: true })),
  fila(tasto({ testo: 'Ciak 4', icona: 'piu', classe: 'azione cresce' }), tasto({ testo: 'Nuovo come questo', classe: 'piano due' })),
  fila(tasto({ testo: 'Esporta tutto', icona: 'dati', classe: 'azione cresce strisce' })),
  fila(tasto({ testo: 'Cestina', icona: 'cestino', classe: 'piano pericolo' }), tasto({ testo: 'Leggero', classe: 'leggero' }), tasto({ icona: 'puntini', etichetta: 'Altro', classe: 'stretto' }))));
radice.append(blocco('Scelte: spenta, accesa, multipla, come prima, spenta del tutto',
  el('div', { class: 'fila s-lente' }, scelta({ testo: '25' }), scelta({ testo: '35', scelto: true }), scelta({ testo: 'ND .6', scelto: true, multipla: true }), scelta({ testo: '50', scelto: true, prima: true }), scelta({ testo: '75', disabled: true })),
  scelte({ valori: CONFIG.supporti, scelto: 'Carrello', larghe: true, sezione: 'movimento' }),
  scelte({ valori: CONFIG.movimenti.slice(0, 6), scelto: ['Avanti', 'Sale'], multipla: true, larghe: true, sezione: 'movimento' })));

// ---------- righe, passo, valori ----------
radice.append(blocco('Riga diretta, passo, valori: pieno, vuoto, come prima, errore',
  rigaDiretta({ sezione: 'lente', destra: 'ND .6', figli: [scelte({ valori: CONFIG.lenti, scelto: '50' })] }),
  rigaDiretta({ sezione: 'scena', prima: true, destra: 'come prima', figli: [el('div', { class: 'fila' }, passo({ etichetta: 'Inq.', valore: '3' }), passo({ etichetta: 'Clip', valore: '' }))] }),
  el('div', { class: 'fila s-posizione' }, valore({ etichetta: 'Altezza', valore: '1,45', unita: 'm' }), valore({ etichetta: 'Distanza' }), valore({ etichetta: 'Fuoco', valore: '3,2', unita: 'm', prima: true })),
  el('div', { class: 'gruppo s-posizione' }, el('div', { class: 'fila' }, valore({ etichetta: 'Gradi', valore: '95', errore: true })),
    el('span', { class: 'frase-errore' }, icona('errore'), 'L\'inclinazione va da 0 a 90 gradi.'))));

// ---------- piastrelle ----------
radice.append(blocco('Piastrelle: piena, vuota, come prima, errore, larga',
  el('div', { class: 'piastrelle' },
    piastrella({ sezione: 'macchina', riassunto: '24 fps · 180° · 800 ISO' }), piastrella({ sezione: 'witness', vuota: true }),
    piastrella({ sezione: 'movimento', riassunto: 'Carrello · Avanti', prima: true }), piastrella({ sezione: 'effetti', riassunto: 'HDRI senza numero', errore: true }),
    piastrella({ sezione: 'foto', riassunto: '2 foto · Riflesso sul vetro a sinistra', larga: true, extra: [el('span', { class: 'mini' })] }))));

// ---------- altro, campi, parole ----------
radice.append(blocco('"Altro" chiuso e aperto; campi; parola di set con la sua riga',
  el('div', { class: 'riga s-lente' }, altro({ figli: [campo({ etichetta: 'Lente fuori corredo', segnaposto: '28' })] })),
  el('div', { class: 'riga s-scena' }, altro({ aperto: true, figli: [campo({ etichetta: 'Rullo', valore: 'A001' }), campo({ etichetta: 'Descrizione della scena', area: true, valore: 'Esterno giorno, il cortile' })] })),
  el('div', { class: 'gruppo s-effetti' }, campo({ etichetta: 'Numero HDRI', valore: '', errore: 'Manca il numero della serie HDRI.' })),
  el('div', { class: 'riga s-effetti' }, el('div', { class: 'nome' }, segno('effetti'), parola('cleanPlate', 'Clean plate')))));
radice.querySelector('.parola').click();

// ---------- stati ----------
radice.append(blocco('Strisce, salvataggio, avviso che passa',
  striscia({ tipo: 'avviso', testo: '3 setup e 2 foto non ancora usciti dal telefono.', azione: { nome: 'Esporta', fai: () => {} } }),
  striscia({ tipo: 'errore', testo: 'Non salvato: spazio pieno. I dati restano in memoria.', azione: { nome: 'Riprova', fai: () => {} } }),
  striscia({ tipo: 'ok', testo: 'Esportato alle 19:40.' }),
  el('div', { class: 'su' }, el('span', { class: 'cresce t3', testo: 'In testata:' }), salvato({ ora: '14:32' }), salvato({ stato: 'scrive' }), salvato({ stato: 'errore' })),
  el('div', { class: 'tosta' }, el('span', { class: 'cresce', testo: 'Setup 4 nel cestino.' }), tasto({ testo: 'Annulla' }))));

// ---------- luoghi ed elenco ----------
const barra = barraLuoghi([{ chiave: 'giorno', nome: 'Giorno', icona: 'giorno' }, { chiave: 'oggi', nome: 'Oggi', icona: 'oggi' }, { chiave: 'dati', nome: 'Dati', icona: 'dati' }], 'oggi', () => {});
pallino(barra, 'dati', 3);
for (const [p, v] of Object.entries({ margin: '0 -12px', '--sicuro-giu': '0px' })) barra.style.setProperty(p, v);
radice.append(blocco('Barra dei luoghi, con il numero su Dati; righe di Oggi', barra,
  el('div', { class: 'elenco' },
    el('button', { type: 'button', class: 'riga-setup' }, el('span', { class: 'n', testo: '3' }), el('span', { class: 'cresce' }, el('b', { testo: '12A · inq. 2' }), el('span', { class: 't3', testo: '35 mm · 1,45 m · 3 ciak' })), el('span', { class: 'dx' }, el('b', { class: 'mono', testo: 'A001C011' }), el('span', { class: 't3', testo: '14:05' }))),
    el('button', { type: 'button', class: 'riga-setup ora' }, el('span', { class: 'n', testo: '4' }), el('span', { class: 'cresce' }, el('b', { testo: '12A · inq. 3' }), el('span', { class: 't3', testo: '35 mm · 1,45 m · 2 ciak' })), el('span', { class: 'dx' }, el('b', { class: 'mono', testo: 'A001C012' }), el('span', { class: 't3', testo: '14:32' }))))));

// ---------- pannello e tastierino, fermi ----------
const corpoDi = k => {
  if (k === 'movimento') return [el('div', { class: 'gruppo' }, el('span', { class: 't3', testo: 'Supporto' }), scelte({ valori: CONFIG.supporti, scelto: 'Carrello', larghe: true })),
    el('div', { class: 'gruppo' }, el('span', { class: 't3', testo: 'Movimento, anche più di uno' }), scelte({ valori: CONFIG.movimenti, scelto: ['Avanti'], multipla: true, larghe: true }))];
  return [el('p', { class: 't3', testo: 'Qui i campi della sezione (unità 5).' })];
};
const altroDi = () => [campo({ etichetta: 'Nota sul movimento', segnaposto: 'come il ciak 2' })];
radice.append(blocco('Pannello dal basso, fermo: icone delle sezioni, campi frequenti, Altro aperto, Fatto',
  el('div', { stile: { margin: '0 -12px' } }, foglio.costruisci({ sezione: 'movimento', sezioni: true, corpo: corpoDi('movimento'), altro: altroDi(), altroAperto: true }))));
radice.append(blocco('Tastierino, fermo: valore scritto, valori di oggi, cifre, Svuota, Fatto',
  el('div', { stile: { margin: '0 -12px' } }, foglio.costruisci({ sezione: 'posizione', titolo: 'Altezza', fatto: false,
    corpo: [costruisciTastierino('1,45', { unita: 'm', rapidi: ['1,20', '1,45', '1,60'] })] }))));

// ---------- dal vivo ----------
const esito = el('output', { id: 'esito-tastierino', class: 't3', testo: '—' });
radice.append(blocco('Dal vivo: si aprono, si chiudono (Fatto, tocco fuori, Esc) e il fuoco torna sul tasto',
  fila(tasto({ testo: 'Apri il pannello', id: 'prova-foglio', classe: 'piano', onclick: apriPannello }),
    tasto({ testo: 'Apri il tastierino', id: 'prova-tastierino', classe: 'piano', onclick: () => tastierino('', { titolo: 'Altezza', sezione: 'posizione', unita: 'm', rapidi: ['1,20', '1,45', '1,60'] })
      .then(v => { esito.textContent = v === null ? 'annullato' : `"${v}"`; window.__tastierino = v; }) })),
  el('p', {}, el('span', { class: 't3', testo: 'Tastierino: ' }), esito)));
function apriPannello() {
  const st = foglio.apri({ sezione: 'movimento', sezioni: true, corpo: corpoDi('movimento'), altro: altroDi(),
    onsezione: k => st.cambia({ sezione: k, corpo: corpoDi(k), altro: altroDi() }), onchiudi: m => { window.__chiuso = m; } });
}

// ---------- icone ----------
radice.append(blocco('Icone (icone.js)', el('div', { class: 'scelte larghe' }, nomiIcone().map(n =>
  el('div', { class: 'fila', stile: { 'min-height': '44px', gap: '8px' } }, icona(n), el('span', { class: 't3', testo: n, stile: { overflow: 'hidden', 'text-overflow': 'ellipsis' } }))))));

window.campionario = { ui, tastierino, foglio };
window.datiCameraPronta = true;
