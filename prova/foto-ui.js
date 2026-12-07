// Le foto di un setup nel foglio "Foto e note": Scatta, Dalla libreria, la striscia delle miniature, la foto grande,
// Togli (con Annulla) e Alleggerisci. Il deposito è foto.js; qui c'è solo ciò che si vede e si tocca.
// Entra nel foglio al posto di postoFoto(a, s, n) di fogli-setup.js, con gli stessi argomenti:
//   a: il foglio aperto ({ stato, id, ... }), s: il setup com'era quando il foglio si è disegnato, n: le sue foto.
// Regole che reggono la solidità:
// - la scheda entra nei dati solo se deposito.aggiungi risponde ok; se no, una striscia che resta finché non la si chiude;
// - togli è definitivo: prima un segno nella scheda (eliminataIl) con Annulla, la foto lascia il deposito solo dopo;
//   mai voci di foto in dati.cestino;
// - alleggerisci solo per le foto già uscite dal telefono (lo dice uscite.js).
import { el, tasto, striscia, tosta, foglio } from './ui.js';
import { icona } from './icone.js';
import { CONFIG } from './config.js';
import { CHIAVI, aggiungiFoto, oraBreve } from './dati.js';
import { apriFoto } from './foto.js';

const ATTESA_TOGLI = 8000;          // ms in cui Annulla rimette la foto; poi lascia il deposito
const ATTESA_CONFERMA = 4000;       // ms in cui il secondo tocco su Alleggerisci conferma

// ---------- il deposito: uno per pagina, il nome viene da CHIAVI in dati.js ----------
/** Il nome della base delle foto: CHIAVI.foto, o CHIAVI.esempioFoto con i dati d'esempio. */
export const nomeDeposito = esempio => (esempio ? CHIAVI.esempioFoto : CHIAVI.foto);
const depositi = new Map();
let imposto = null;
/** Usa questo deposito al posto di quello che si aprirebbe (prove, o un'altra unità che l'ha già aperto); null torna al solito. */
export function usaDeposito(dep) { imposto = dep ? Promise.resolve(dep) : null; }
/** Il deposito delle foto per questo stato (dati veri o di esempio), aperto una volta sola. */
export function deposito(stato) {
  if (imposto) return imposto;
  const nome = nomeDeposito(!!(stato && stato.esempio));
  if (!depositi.has(nome)) depositi.set(nome, apriFoto(globalThis.indexedDB, nome));
  return depositi.get(nome);
}

// ---------- ciò che vale per tutte le volte che il foglio si ridisegna ----------
const lavori = new Map();    // id del setup -> foto che si stanno riducendo
const errori = new Map();    // id del setup -> [{ testo, n }]: restano finché non si chiudono
const attese = new Map();    // id della foto -> timer del togli definitivo
const alleggerite = new Set();   // id delle foto alleggerite in questa sessione (le altre le dice dep.info)
const gruppi = new Set();    // i gruppi disegnati: { radice, ridisegna, revoca, smetti }
const avvisa = () => { for (const g of [...gruppi]) { if (!g.radice.isConnected && g.visto) { chiudiGruppo(g); continue; } g.ridisegna(); } };
function chiudiGruppo(g) { gruppi.delete(g); try { g.smetti(); } catch {} g.revoca(); }

const viste = s => (s && Array.isArray(s.foto) ? s.foto.filter(f => f && f.id && !f.eliminataIl) : []);
const tolte = s => (s && Array.isArray(s.foto) ? s.foto.filter(f => f && f.id && f.eliminataIl) : []);
const kb = b => (b >= 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round((b || 0) / 1024)) + ' KB');
const plurale = (n, uno, tanti) => `${n} ${n === 1 ? uno : tanti}`;

/** Già uscita dal telefono? Lo dice uscite.js, con la sua interfaccia pubblica (daFare su un setup con questa foto sola). */
export function uscita(stato, f) {
  try { return !!(stato && stato.uscite && f && f.id) && stato.uscite.daFare({ giorni: [{ id: '-', setup: [{ id: '-', foto: [f] }] }] }).foto === 0; }
  catch { return false; }
}

/** Scrive nel setup del foglio dentro stato.cambia: fn(setup, giorno, dati). Con `scrivi` (quello di fogli-setup.js) passa da lì. */
function scriviSetup(a, fn, scrivi) {
  if (typeof scrivi === 'function') return scrivi(a, fn);
  let trovato = false, r;
  a.stato.cambia(d => {
    for (const g of d.giorni || []) { const s = (g.setup || []).find(x => x.id === a.id); if (s) { trovato = true; r = fn(s, g, d); return; } }
  }, { motivo: 'foto' });
  if (!trovato) tosta('Questo setup non c\'è più: cestinato, o cambiato da un\'altra scheda.');
  return trovato ? r : undefined;
}
const setupOra = a => { const t = a.stato.trova(a.id); return t ? t.setup : null; };

function mettiErrore(id, testo) {
  const l = errori.get(id) || [];
  const c = l.find(x => x.testo === testo);
  if (c) c.n++; else l.push({ testo, n: 1 });
  errori.set(id, l);
}

// ---------- aggiungere ----------
/** Riduce e salva i file uno alla volta; ogni scheda entra nei dati solo con r.ok. daScatta: nome vuoto (scattata dalla pagina). */
export async function aggiungiFile(a, files, { daScatta = false, scrivi } = {}) {
  const lista = [...(files || [])];
  if (!lista.length) return [];
  const esiti = [];
  lavori.set(a.id, (lavori.get(a.id) || 0) + lista.length); avvisa();
  const dep = await deposito(a.stato);
  for (const file of lista) {
    let r;
    try {
      r = await dep.aggiungi(file, { ...CONFIG.foto, nome: daScatta ? '' : (file && file.name) || '', adesso: new Date() });
    } catch (e) { r = { ok: false, motivo: 'scrittura', errore: 'La foto non è stata salvata: ' + (e && e.message ? e.message : e) }; }
    if (r && r.ok) {
      const messa = scriviSetup(a, s => aggiungiFoto(s, r.scheda), scrivi);
      if (messa) esiti.push({ ok: true, id: r.scheda.id });
      else {   // il setup non c'è più: la foto non resta orfana nel deposito
        try { await dep.togli(r.scheda.id); } catch {}
        mettiErrore(a.id, 'Il setup non c\'è più: la foto non è stata allegata.');
        esiti.push({ ok: false, motivo: 'setup' });
      }
    } else {
      mettiErrore(a.id, (r && r.errore) || 'La foto non è stata salvata.');
      esiti.push({ ok: false, motivo: r && r.motivo });
    }
    lavori.set(a.id, Math.max(0, (lavori.get(a.id) || 1) - 1)); avvisa();
  }
  return esiti;
}

// ---------- togliere (con Annulla) ----------
/** Segna la foto come tolta (eliminataIl nella scheda) e mostra Annulla; dopo `attesa` ms la toglie davvero. */
export function togliFoto(a, idFoto, { scrivi, attesa = ATTESA_TOGLI } = {}) {
  const ok = scriviSetup(a, s => { const f = (s.foto || []).find(x => x.id === idFoto); if (!f) return false; f.eliminataIl = new Date().toISOString(); return true; }, scrivi);
  if (!ok) return false;
  clearTimeout(attese.get(idFoto));
  attese.set(idFoto, setTimeout(() => { confermaTogli(a, idFoto, { scrivi }); }, attesa));
  avvisa();
  tosta('Foto tolta.', { azione: { nome: 'Annulla', fai: () => rimettiFoto(a, idFoto, { scrivi }) }, durata: attesa });
  return true;
}
/** Annulla: toglie il segno, la foto torna al suo posto nella striscia. */
export function rimettiFoto(a, idFoto, { scrivi } = {}) {
  clearTimeout(attese.get(idFoto)); attese.delete(idFoto);
  const ok = scriviSetup(a, s => { const f = (s.foto || []).find(x => x.id === idFoto); if (!f || !f.eliminataIl) return false; delete f.eliminataIl; return true; }, scrivi);
  avvisa();
  return !!ok;
}
/** Toglie davvero: prima la scheda dai dati, poi la foto dal deposito (se questo fallisce resta un'orfana: spreco, non perdita). */
export async function confermaTogli(a, idFoto, { scrivi } = {}) {
  clearTimeout(attese.get(idFoto)); attese.delete(idFoto);
  const via = scriviSetup(a, s => { const i = (s.foto || []).findIndex(x => x.id === idFoto && x.eliminataIl); if (i < 0) return false; s.foto.splice(i, 1); return true; }, scrivi);
  if (!via) { avvisa(); return { ok: false }; }
  let r = { ok: false };
  try { r = await (await deposito(a.stato)).togli(idFoto); } catch (e) { r = { ok: false, errore: String(e) }; }
  if (!r.ok) console.warn('foto-ui: la foto è uscita dai dati ma non dal deposito', idFoto, r.errore || '');
  avvisa();
  return r;
}

// ---------- alleggerire ----------
/** Toglie la foto intera e tiene la miniatura: solo se è già uscita dal telefono. */
export async function alleggerisciFoto(a, idFoto) {
  const s = setupOra(a), f = s && (s.foto || []).find(x => x.id === idFoto);
  if (!f) return { ok: false, motivo: 'assente' };
  if (!uscita(a.stato, f)) return { ok: false, motivo: 'non-uscita', errore: 'Non è ancora uscita dal telefono: qui c\'è l\'unica copia. Esporta, poi si può alleggerire.' };
  const r = await (await deposito(a.stato)).togli(idFoto, { soloFoto: true });
  if (r.ok) alleggerite.add(idFoto);
  avvisa();
  return r;
}

// ---------- il posto delle foto nel foglio ----------
/** Il gruppo delle foto del foglio "Foto e note", al posto di postoFoto(a, s, n) di fogli-setup.js.
 *  opzioni.scrivi: lo scrivi(a, fn) di fogli-setup.js, se lo si vuole passare (aggiorna anche i segni del foglio). */
export function postoFoto(a, s, n, { scrivi } = {}) {
  stile('foto-ui.css');
  const opz = { scrivi };
  const conta = el('span', { class: 'a-destra' });
  const scatta = scegliFile(true, files => aggiungiFile(a, files, { daScatta: true, scrivi }));
  const libreria = scegliFile(false, files => aggiungiFile(a, files, { daScatta: false, scrivi }));
  const tasti = el('div', { class: 'fila foto-tasti' },
    tasto({ testo: 'Scatta', icona: 'foto', classe: 'piano', sezione: 'foto', onclick: () => scatta.click() }),
    tasto({ testo: 'Dalla libreria', icona: 'libreria', classe: 'piano', sezione: 'foto', onclick: () => libreria.click() }),
    scatta, libreria);
  const avvisi = el('div', { class: 'foto-avvisi' });
  const fila = el('div', { class: 'foto-striscia', role: 'list', 'aria-label': 'Foto del setup' });
  const sotto = el('p', { class: 't3 foto-sotto' });
  const cestino = el('div', { class: 'fila foto-tolte' });
  const radice = el('div', { class: 'gruppo foto-ui', dati: { posto: 'foto', campo: 'foto', tipo: 'posto' } },
    el('div', { class: 'nome' }, el('span', { testo: 'Foto' }), conta), tasti, avvisi, fila, sotto, cestino);

  const miniature = new Map();   // id della foto -> { nodo, url }
  let dep = null;
  const g = { radice, visto: false };
  g.revoca = () => { for (const m of miniature.values()) if (m.url) URL.revokeObjectURL(m.url); miniature.clear(); };
  g.smetti = a.stato && typeof a.stato.ascolta === 'function' ? a.stato.ascolta(() => avvisa()) : () => {};

  function miniatura(f) {
    const b = el('button', { type: 'button', class: 'foto-mini', role: 'listitem', dati: { foto: f.id }, onclick: () => apriGrande(a, f.id, opz) },
      el('img', { alt: '', draggable: 'false' }), el('span', { class: 'foto-n' }));
    const m = { nodo: b, url: null };
    miniature.set(f.id, m);
    deposito(a.stato).then(d => Promise.all([d.miniatura(f.id), d.info(f.id)])).then(([blob, info]) => {
      if (!miniature.has(f.id)) return;
      if (blob) { m.url = URL.createObjectURL(blob); b.querySelector('img').src = m.url; } else b.classList.add('manca');
      if (info && info.alleggerita) b.classList.add('alleggerita');
    }).catch(() => b.classList.add('manca'));
    return b;
  }

  g.ridisegna = () => {
    if (radice.isConnected) g.visto = true;
    const ora = setupOra(a) || s, tutte = (ora && ora.foto) || [], vv = viste(ora), tt = tolte(ora), inLavoro = lavori.get(a.id) || 0;
    const nonUscite = vv.filter(f => !uscita(a.stato, f)).length;
    conta.textContent = vv.length ? plurale(vv.length, 'foto', 'foto') : (inLavoro ? '' : 'nessuna');
    // le strisce degli errori: restano finché non si chiudono
    avvisi.replaceChildren(...(errori.get(a.id) || []).map(e => striscia({ tipo: 'errore', testo: (e.n > 1 ? `${e.n} foto: ` : '') + e.testo,
      azione: { nome: 'Chiudi', fai: () => { errori.set(a.id, (errori.get(a.id) || []).filter(x => x !== e)); avvisa(); } } })));
    if (dep && !dep.disponibile && !(errori.get(a.id) || []).length) avvisi.append(striscia({ tipo: 'errore', testo: dep.errore }));
    // la striscia delle miniature: si riusano i nodi già fatti (niente salti mentre arrivano le immagini)
    const nodi = [];
    for (const f of vv) {
      const m = miniature.get(f.id), b = m ? m.nodo : miniatura(f);
      b.querySelector('.foto-n').textContent = String(tutte.indexOf(f) + 1);
      if (alleggerite.has(f.id)) b.classList.add('alleggerita');
      b.setAttribute('aria-label', `Foto ${tutte.indexOf(f) + 1}${f.didascalia ? ': ' + f.didascalia : ''}, apri`);
      nodi.push(b);
    }
    for (const [id, m] of miniature) if (!vv.some(f => f.id === id)) { if (m.url) URL.revokeObjectURL(m.url); miniature.delete(id); }
    for (let i = 0; i < inLavoro; i++) nodi.push(el('div', { class: 'foto-mini lavora', role: 'listitem', 'aria-label': 'Riduco la foto' }, el('span', { class: 'ruota', 'aria-hidden': 'true' }), el('span', { class: 't3', testo: 'riduco…' })));
    const prima = fila.children.length, eraInFondo = fila.scrollLeft + fila.clientWidth >= fila.scrollWidth - 4;
    fila.replaceChildren(...nodi);
    fila.hidden = !nodi.length;
    if (nodi.length > prima && (eraInFondo || inLavoro)) fila.scrollLeft = fila.scrollWidth;   // l'ultima arrivata in vista
    // sotto la striscia: la frase del caso di perdita più facile, solo quando c'è qualcosa da far uscire
    sotto.textContent = !vv.length && !inLavoro ? 'Scatta apre la fotocamera; Dalla libreria prende anche più foto insieme.'
      : nonUscite ? `${plurale(nonUscite, 'non ancora uscita', 'non ancora uscite')} dal telefono: finché non esporti, qui c'è l'unica copia.` : 'Tutte uscite dal telefono.';
    // le foto tolte da poco, o rimaste segnate (pagina chiusa prima della fine dell'attesa): Rimetti o Togli del tutto
    cestino.replaceChildren(...(tt.length ? [
      el('span', { class: 't3 cresce', testo: `${plurale(tt.length, 'foto tolta', 'foto tolte')}` }),
      tasto({ testo: 'Rimetti', classe: 'piano stretto', onclick: () => { for (const f of tolte(setupOra(a))) rimettiFoto(a, f.id, opz); } }),
      tasto({ testo: 'Togli del tutto', classe: 'pericolo stretto', onclick: () => { for (const f of tolte(setupOra(a))) confermaTogli(a, f.id, opz); } }),
    ] : []));
    cestino.hidden = !tt.length;
  };

  // pulizia dei gruppi che non sono più nella pagina (foglio chiuso o sezione cambiata)
  for (const x of [...gruppi]) if (!x.radice.isConnected) chiudiGruppo(x);
  gruppi.add(g);
  g.ridisegna();
  deposito(a.stato).then(d => { dep = d; if (!d.disponibile) g.ridisegna(); });
  return radice;
}

/** Un <input type=file> nascosto (non display:none: su iOS un input invisibile così può non aprirsi). */
function scegliFile(scatta, poi) {
  const i = el('input', { type: 'file', accept: 'image/*', class: 'foto-file', tabindex: '-1', 'aria-hidden': 'true' });
  if (scatta) i.setAttribute('capture', 'environment'); else i.multiple = true;
  i.addEventListener('change', () => { const f = [...(i.files || [])]; i.value = ''; if (f.length) poi(f); });
  return i;
}

// ---------- la foto grande ----------
async function apriGrande(a, idFoto, opz) {
  const s = setupOra(a), tutte = (s && s.foto) || [], f = tutte.find(x => x.id === idFoto);
  if (!f) return;
  const dep = await deposito(a.stato);
  const info = await dep.info(idFoto);
  const blob = (await dep.leggi(idFoto)) || (await dep.miniatura(idFoto));
  const url = blob ? URL.createObjectURL(blob) : null;
  const uscitaGia = uscita(a.stato, f), alleggerita = !!(info && info.alleggerita);
  const dove = f.nome ? f.nome : 'scattata qui';
  const righe = [oraBreve(f.ora), f.larghezza && f.altezza ? `${f.larghezza}×${f.altezza}` : '', !alleggerita && f.byte ? kb(f.byte) : '', dove].filter(Boolean).join(' · ');
  const spiega = el('p', { class: 't3 foto-spiega' });
  let confermando = 0;
  const leggero = tasto({ testo: 'Alleggerisci', classe: 'piano', disabled: !uscitaGia || alleggerita, onclick: async () => {
    if (!confermando) { confermando = setTimeout(() => { confermando = 0; leggero.lastChild.textContent = 'Alleggerisci'; }, ATTESA_CONFERMA); leggero.lastChild.textContent = 'Tocca ancora'; return; }
    clearTimeout(confermando); confermando = 0;
    const r = await alleggerisciFoto(a, idFoto);
    if (r.ok) { strato.chiudi('codice'); tosta(`Alleggerita: liberati ${kb(r.liberati)}. Resta la miniatura.`); }
    else tosta(r.errore || 'Non alleggerita.');
  } });
  spiega.textContent = alleggerita ? `Alleggerita: qui resta la miniatura, la foto intera è nel pacchetto esportato.`
    : uscitaGia ? `Già uscita dal telefono: Alleggerisci toglie la foto intera e tiene la miniatura${f.byte ? ` (libera circa ${kb(f.byte)})` : ''}.`
      : 'Si alleggerisce solo dopo che è uscita dal telefono: ora qui c\'è l\'unica copia.';
  const strato = foglio.apri({
    sezione: 'foto', titolo: `Foto ${tutte.indexOf(f) + 1} di ${tutte.length}`, classe: 'foto-grande',
    corpo: [
      el('figure', { class: 'foto-vista' + (alleggerita ? ' alleggerita' : '') }, url ? el('img', { src: url, alt: `Foto ${tutte.indexOf(f) + 1}` }) : el('p', { class: 't3', testo: 'La foto non c\'è nel deposito.' })),
      el('p', { class: 't3', testo: righe }),
      el('div', { class: 'fila' }, leggero, tasto({ testo: 'Togli', icona: 'cestino', classe: 'pericolo', onclick: () => { strato.chiudi('codice'); togliFoto(a, idFoto, opz); } })),
      spiega,
    ],
    onchiudi: () => { clearTimeout(confermando); if (url) URL.revokeObjectURL(url); },
  });
  return strato;
}

// ---------- lo stile del modulo: un file della stessa origine ----------
function stile(nome) {
  if (document.querySelector(`link[data-stile="${nome}"]`)) return;
  document.head.append(el('link', { rel: 'stylesheet', href: new URL(nome, import.meta.url).href, dati: { stile: nome } }));
}
