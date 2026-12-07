// Dati camera: l'avvio. Indirizzi, barra dei luoghi, strisce che restano, service worker. Corto di proposito:
// ogni luogo sta nel suo file e si disegna da sé con i pezzi di ui.js.
import { apri } from './stato.js';
import { el, barraLuoghi, luogoAttivo, pallino, striscia, tosta, foglio } from './ui.js';
import { icona } from './icone.js';

// I luoghi, nell'ordine della giornata. modulo: il file che lo disegna, null finché non c'è (si vede un luogo vuoto).
// Un modulo di luogo esporta disegna(radice, stato, param) e può restituire smonta(); se esporta anche
// cambiaParametri(param), un cambio d'indirizzo dentro lo stesso luogo (#setup/<id>/<sezione>) non lo ridisegna.
export const LUOGHI = [
  { chiave: 'giorno', nome: 'Giorno', icona: 'giorno', modulo: './luogo-giorno.js', vuoto: 'Scene, corredo e valori del giorno: si preparano la sera prima.' },
  { chiave: 'oggi', nome: 'Oggi', icona: 'oggi', modulo: './luogo-oggi.js', vuoto: 'L\'elenco dei setup di oggi, con Nuovo setup e Come il precedente.' },
  { chiave: 'dati', nome: 'Dati', icona: 'dati', modulo: './luogo-dati.js', vuoto: 'Esporta tutto e lo stato dei dati sul telefono.' },
];
export const SETUP = { chiave: 'setup', nome: 'Setup', icona: 'ciak', modulo: './luogo-setup.js', vuoto: 'La plancia del setup.' };
const PRIMO = 'oggi';

// ---- solo nella versione di prova (aggiunto da prove\fai-prova.mjs) ----
// La demo, una cartella sopra, ha un service worker il cui ambito copre anche /prova/ e che a ogni apertura risponde con
// la sua index.html. Se la pagina non è la nostra (manca #strisce), si registra il service worker della prova, si
// aspetta che sia attivo e si ricarica: da lì in poi le aperture le serve il nostro. Al più una volta ogni 15 secondi.
if (!document.getElementById('strisce') && 'serviceWorker' in navigator) {
  const k = 'provaDatiCamera.ricaricata', prima = Number(sessionStorage.getItem(k) || 0);
  if (Date.now() - prima > 15000) {
    try { sessionStorage.setItem(k, String(Date.now())); } catch {}
    try {
      const reg = await navigator.serviceWorker.register('./sw.js');
      const sw = reg.installing || reg.waiting || reg.active;
      if (sw && sw.state !== 'activated') await new Promise(ok => { sw.addEventListener('statechange', () => { if (sw.state === 'activated') ok(); }); setTimeout(ok, 10000); });
    } catch {}
    location.reload();
    await new Promise(() => {});
  }
}
// ---- fine dell'aggiunta della prova ----

const stato = apri();
const schermo = document.getElementById('schermo');
const strisce = document.getElementById('strisce');
const barra = barraLuoghi(LUOGHI, PRIMO, chiave => { location.hash = '#' + chiave; });
barra.id = 'barra';
document.getElementById('barra').replaceWith(barra);

/** L'indirizzo: #oggi, #giorno, #dati, #setup/<id>, #setup/<id>/<sezione>. */
export function leggiIndirizzo(hash = location.hash) {
  const [nome, id, sezione] = decodeURIComponent(hash.replace(/^#\/?/, '')).split('/');
  if (nome === 'setup' && id) return { luogo: SETUP, param: { id, sezione: sezione || null } };
  return { luogo: LUOGHI.find(l => l.chiave === nome) || LUOGHI.find(l => l.chiave === PRIMO), param: {} };
}

function vuoto(l) {
  return el('section', { class: 'vuoto-luogo' }, el('span', { class: 'segno', 'aria-hidden': 'true' }, icona(l.icona)), el('h1', { testo: l.nome }), el('p', { class: 't3', testo: l.vuoto }));
}

let corrente = null, giri = 0;
async function mostra() {
  const { luogo, param } = leggiIndirizzo();
  if (corrente && corrente.luogo === luogo && corrente.modulo && corrente.modulo.cambiaParametri) {
    corrente.param = param; corrente.modulo.cambiaParametri(param); return;
  }
  const giro = ++giri;
  if (corrente && corrente.smonta) { try { corrente.smonta(); } catch (e) { console.error(e); } }
  while (foglio.aperti()) foglio.chiudi('codice');
  document.body.dataset.luogo = luogo.chiave;
  barra.hidden = luogo === SETUP;
  luogoAttivo(barra, luogo.chiave);
  let modulo = null, smonta = null;
  if (luogo.modulo) {
    try { modulo = await import(luogo.modulo); } catch (e) { console.error(e); }
    if (giro !== giri) return;   // nel frattempo si è andati altrove
  }
  schermo.replaceChildren(); schermo.scrollTop = 0;
  if (modulo) {
    try { smonta = modulo.disegna(schermo, stato, param) || null; }
    catch (e) { console.error(e); schermo.replaceChildren(striscia({ tipo: 'errore', testo: `${luogo.nome} non si apre: ${e.message}` })); }
  } else if (luogo.modulo) schermo.append(striscia({ tipo: 'errore', testo: `${luogo.nome} non si apre: il file ${luogo.modulo} non si carica.` }));
  else schermo.append(vuoto(luogo));
  corrente = { luogo, modulo, smonta, param };
  document.title = `${luogo.nome} · Dati camera`;
}

// Le strisce in cima: gli avvisi dell'apertura e il salvataggio che fallisce (rossa, resta finché non riesce).
function aggiornaStrisce(ev) {
  const e = stato.esito();
  const tutte = stato.avvisi().map(a => striscia(a));
  if (!e.ok) tutte.push(striscia({ tipo: 'errore', testo: `Non salvato: ${e.errore}. I dati restano in memoria finché la pagina è aperta.`, azione: { nome: 'Riprova', fai: () => stato.salva() } }));
  strisce.replaceChildren(...tutte);
  if (ev && ev.motivo === 'ricaricato') tosta('Sul telefono c\'erano dati più nuovi, da un\'altra scheda: li ho ricaricati.');
  if (ev && ev.motivo === 'altra-scheda') tosta('Dati aggiornati da un\'altra scheda.');
}
function aggiornaPallino() {
  try { const d = stato.daFare(); pallino(barra, 'dati', d.setup + d.foto); } catch (e) { console.error(e); }
}
stato.ascolta(ev => { aggiornaStrisce(ev); aggiornaPallino(); });

addEventListener('hashchange', mostra);
aggiornaStrisce(); aggiornaPallino();
mostra().then(() => { window.datiCameraPronta = true; });

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').then(reg => { reg.update().catch(() => {}); }).catch(() => {});
}
