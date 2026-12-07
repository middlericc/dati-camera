// Dati camera: il luogo Dati. Qui i dati escono dal telefono e si mettono al sicuro: Esporta tutto (due tocchi: prepara,
// poi condividi), le esportazioni singole, il conto di ciò che non è ancora uscito, lo stato del salvataggio e dello spazio,
// il ripristino da una copia o da uno zip con "torna a prima", il cestino, i dati di esempio.
// Regole che reggono la solidità (vedi i commenti dove servono):
// - il conto scende solo con uscite.segna(istantanea del pacchetto), dopo una condivisione riuscita o un "L'ho salvato";
// - prima di sostituire i dati si mettono da parte quelli di adesso, e si torna indietro con un tocco;
// - in dati.cestino entrano solo voci con un setup (qui non se ne aggiunge nessuna: si rimettono e basta).
import * as D from './dati.js';
import { el, tasto, striscia, tosta, pallino } from './ui.js';
import { icona } from './icone.js';
import { pacchetto, consegna, ESITI, puoCondividere } from './esporta.js';
import { apriFoto, stimaSpazio } from './foto.js';
import { leggiZip } from './zip.js';
import { pdfGiorno } from './pdf.js';

// Il nome del deposito delle foto viene da CHIAVI in dati.js.
const baseFoto = esempio => (esempio ? D.CHIAVI.esempioFoto : D.CHIAVI.foto);
const leggi = (st, k) => { try { return st.getItem(k); } catch { return null; } };
const togli = (st, k) => { try { st.removeItem(k); } catch {} };

let depNome = null, depPromessa = null;
/** Il deposito delle foto (aperto una volta), o null se il browser non ne ha. */
export function depositoFoto(stato) {
  const nome = baseFoto(stato.esempio);
  if (nome !== depNome) {
    depNome = nome;
    depPromessa = (typeof indexedDB !== 'undefined' ? apriFoto(indexedDB, nome) : Promise.resolve(null)).catch(() => null);
  }
  return depPromessa;
}

// ---------- parole ----------
const plur = (n, uno, molti) => `${n} ${n === 1 ? uno : molti}`;
function quando(iso, adesso = new Date()) {
  if (!iso) return '';
  const d = new Date(iso); if (isNaN(d)) return '';
  const a = new Date(adesso); a.setHours(0, 0, 0, 0);
  const b = new Date(d); b.setHours(0, 0, 0, 0);
  const giorni = Math.round((a - b) / 864e5), ora = D.oraBreve(d.toISOString());
  if (giorni === 0) return `oggi alle ${ora}`;
  if (giorni === 1) return `ieri alle ${ora}`;
  return `il ${D.dataBreve(D.dataIso(d))} alle ${ora}`;
}
function mb(byte) {
  if (byte == null) return '—';
  if (byte < 1e5) return 'meno di 0,1 MB';
  return (byte / 1e6).toLocaleString('it-IT', { maximumFractionDigits: byte < 1e8 ? 1 : 0 }) + ' MB';
}
const nomeG = g => (g ? D.nomeGiorno(g.numero) : 'giorno');
function cosaManca(n) {
  const p = [];
  if (n.setup) p.push(plur(n.setup, 'setup', 'setup'));
  if (n.foto) p.push(plur(n.foto, 'foto', 'foto'));
  return p.join(' e ');
}
const etichettaSetup = s => ['S' + D.pad(s.n || 0), [s.scena, s.inquadratura].filter(Boolean).join('/')].filter(Boolean).join(' · ');

// ---------- i numeri: la stessa fonte per lo schermo e per le prove (→ P22) ----------
/** Lo stato dei dati in numeri: ciò che il luogo mostra, dalla stessa fonte. */
export async function misure(stato) {
  const fare = stato.daFare();
  const storico = stato.uscite.storico();
  const ultima = storico.length ? storico[storico.length - 1] : null;
  let testi = 0;
  for (const k of Object.values(D.CHIAVI)) testi += (leggi(stato.deposito, k) || '').length;
  const dep = await depositoFoto(stato);
  const conFoto = !!(dep && dep.disponibile);
  const elenco = conFoto ? await dep.elenco() : [];
  const fotoByte = conFoto ? elenco.reduce((a, v) => a + (v.alleggerita ? 0 : v.byte || 0) + (v.mini || 0), 0) : null;
  let protetti = null;
  try { if (navigator.storage && navigator.storage.persisted) protetti = await navigator.storage.persisted(); } catch {}
  let dallIcona = false;
  try { dallIcona = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch {}
  const e = stato.esito();
  const salvatoIl = e.quando ? new Date(e.quando).toISOString() : stato.dati.salvatoIl || null;
  return {
    daFare: { setup: fare.setup, foto: fare.foto, perGiorno: fare.perGiorno },
    ultimaEsportazione: ultima ? { il: ultima.il, giorno: ultima.giorno, setup: ultima.setup, foto: ultima.foto } : null,
    salvato: { ok: e.ok, il: salvatoIl, errore: e.errore || null },
    testiCaratteri: testi, fotoByte, fotoN: conFoto ? elenco.length : null, depositoFoto: conFoto ? 'ok' : (dep && dep.errore) || 'non disponibile',
    spazio: await stimaSpazio(), protetti, dallIcona,
    cestino: (stato.dati.cestino || []).filter(c => c && c.setup).length,
    primaDelRipristino: leggi(stato.deposito, D.CHIAVI.primaDelRipristino) != null,
    esempio: stato.esempio, solaLettura: stato.solaLettura,
  };
}

/** Il numero sul tasto Dati: lo mette app.js a ogni cambio; qui serve dopo uscite.segna, che non passa da stato. */
function aggiornaPallino(stato) {
  const barra = document.getElementById('barra');
  if (!barra) return;
  try { const d = stato.daFare(); pallino(barra, 'dati', d.setup + d.foto); } catch (e) { console.error(e); }
}

// ---------- sostituire i dati (ripristino, torna a prima) ----------
/** Mette i dati nuovi al posto di quelli in memoria passando dal salvataggio dell'ossatura. La generazione resta quella
 *  della memoria: così una copia vecchia non si ferma come conflitto, e se un'altra scheda ha scritto dopo il conflitto
 *  resta vero (stato ricarica e non si sostituisce nulla). Prima mette da parte i dati di adesso.
 *  → { ok } | { ok: false, conflitto } | { ok: false, errore } */
export function sostituisci(stato, nuovi, { daParte = true } = {}) {
  if (stato.solaLettura) return { ok: false, errore: 'questi dati vengono da una versione più nuova della pagina: non li cambio' };
  if (stato.inAttesa()) stato.salva();   // un testo in attesa entra prima nei dati di adesso
  if (daParte && !stato.archivio.mettiDaParte(stato.dati)) return { ok: false, errore: 'non riesco a mettere da parte i dati di adesso (spazio pieno?): esporta prima una copia completa' };
  const gen = stato.dati.gen || 0, pronti = D.copia(nuovi);
  stato.cambia(d => { for (const k of Object.keys(d)) delete d[k]; Object.assign(d, pronti, { gen }); }, { motivo: 'ripristino' });
  const e = stato.esito();
  if (e.conflitto) return { ok: false, conflitto: true, errore: e.errore };
  if (!e.ok) return { ok: false, errore: e.errore };
  return { ok: true };
}

/** Legge un file scelto per il ripristino: una copia completa (.json) o un pacchetto del giorno (.zip).
 *  → { dati, esportatoIl, foto: Map(nome → byte) | null, guaste, nome } | { errore } */
export async function leggiFile(file) {
  let byte;
  try { byte = new Uint8Array(await file.arrayBuffer()); } catch { return { errore: 'Il file non si legge.' }; }
  if (!byte.length) return { errore: 'Il file è vuoto.' };
  if (!(byte[0] === 0x50 && byte[1] === 0x4b)) {
    const r = D.leggiCopia(new TextDecoder().decode(byte));
    return r.errore ? { errore: r.errore } : { dati: r.dati, esportatoIl: r.esportatoIl, foto: null, guaste: 0, nome: file.name };
  }
  let voci;
  try { voci = await leggiZip(byte); } catch { return { errore: 'Il file sembra uno zip ma non si legge: forse è rovinato o incompleto.' }; }
  const json = voci.filter(v => /\.json$/i.test(v.nome) && v.dati).sort((a, b) => /copia/i.test(b.nome) - /copia/i.test(a.nome));
  if (!json.length) return { errore: 'Nello zip non c\'è la copia completa (il file .json): non è un pacchetto di Dati camera.' };
  const r = D.leggiCopia(new TextDecoder().decode(json[0].dati));
  if (r.errore) return { errore: r.errore };
  const foto = new Map(voci.filter(v => v.dati && v.nome.startsWith('foto/') && /\.jpe?g$/i.test(v.nome)).map(v => [v.nome.slice(5), v.dati]));
  return { dati: r.dati, esportatoIl: r.esportatoIl, foto, guaste: voci.filter(v => v.errore).length, nome: file.name };
}

/** Rimette nel deposito le foto di uno zip: per ogni scheda della copia, il file con il nome che aveva nel pacchetto.
 *  Le foto che il deposito ha già restano com'erano. → { rimesse, gia, senza, errori } */
async function rimettiFoto(dep, dati, foto) {
  const r = { rimesse: 0, gia: 0, senza: 0, errori: 0 }, voci = [];
  for (const g of dati.giorni) for (const s of g.setup) (s.foto || []).forEach((f, i) => voci.push({ f, nome: D.nomeFoto(g, s, i) }));
  for (const { f, nome } of voci) {
    if (!f || !f.id) continue;
    if (dep && dep.disponibile && await dep.info(f.id)) { r.gia++; continue; }
    const b = foto && foto.get(nome);
    if (!b || !dep || !dep.disponibile) { r.senza++; continue; }
    const e = await dep.rimetti(f.id, new Blob([b], { type: 'image/jpeg' }));
    if (e && e.ok) r.rimesse++; else r.errori++;
  }
  return r;
}
const contaFoto = dati => dati.giorni.reduce((a, g) => a + g.setup.reduce((b, s) => b + (s.foto || []).length, 0), 0);
const contaSetup = dati => dati.giorni.reduce((a, g) => a + g.setup.length, 0);

// ---------- dati di esempio: entrare e uscire ricarica la pagina (stato sceglie il modo quando si apre) ----------
function cancellaBase(nome, attesa = 1500) {
  return new Promise(ok => {
    try { const r = indexedDB.deleteDatabase(nome); r.onsuccess = r.onerror = r.onblocked = () => ok(); setTimeout(ok, attesa); } catch { ok(); }
  });
}
export async function entraEsempio(stato, { ricarica = true } = {}) {
  if (stato.inAttesa()) stato.salva();
  const st = stato.deposito;
  await cancellaBase(baseFoto(true));   // si parte puliti: le foto di un giro di prova precedente
  const r = new D.Archivio(st, true).salva(D.datiEsempio(new Date()), new Date(), { sostituisci: true });
  if (!r.ok) return { ok: false, errore: r.errore };
  togli(st, D.CHIAVI.esempioUscite);
  try { st.setItem(D.CHIAVI.modo, 'esempio'); } catch (e) { return { ok: false, errore: 'non riesco a scrivere sul telefono: ' + e.message }; }
  if (ricarica) location.reload();
  return { ok: true };
}
export async function esciEsempio(stato, { ricarica = true } = {}) {
  const st = stato.deposito;
  for (const k of [D.CHIAVI.esempio, D.CHIAVI.esempioPrec, D.CHIAVI.esempioUscite, D.CHIAVI.modo]) togli(st, k);
  const dep = await depositoFoto(stato);
  try { if (dep && dep.chiudi) dep.chiudi(); } catch {}
  depNome = null;
  await cancellaBase(baseFoto(true));
  if (ricarica) location.reload();
  return { ok: true };
}

// ---------- il luogo ----------
function stile(nome) {
  if (document.querySelector(`link[data-stile="${nome}"]`)) return;
  document.head.append(el('link', { rel: 'stylesheet', href: new URL(nome, import.meta.url).href, dati: { stile: nome } }));
}
const riga = (etichetta, valore, classe = '') => el('p', { class: 'dati-riga ' + classe }, el('span', { class: 't3', testo: etichetta }), el('b', { testo: valore }));

export function disegna(radice, stato) {
  stile('luogo-dati.css');
  const box = el('section', { class: 'dati', 'aria-label': 'Dati' });
  radice.append(box);
  let pronto = null;        // il pacchetto preparato dal primo tocco
  let preparo = null;       // l'id del giorno che si sta preparando
  let inAttesa = null;      // { pac, esito }: scaricato o copiato, aspetta "L'ho salvato"
  let messaggio = null;     // { tipo, testo, azione }: l'esito dell'ultima azione, resta finché non se ne fa un'altra
  let scelta = null;        // il file letto per il ripristino, in attesa della conferma
  let giro = 0, vivo = true;

  const di = (tipo, testo, azione) => { messaggio = { tipo, testo, azione }; };

  async function prepara(giornoId) {
    preparo = giornoId; pronto = null; inAttesa = null; messaggio = null; rifai();
    const dep = await depositoFoto(stato);
    const pac = await pacchetto(stato.dati, giornoId, dep, new Date());
    preparo = null;
    if (!vivo) return;
    if (!pac.ok) di('errore', pac.errore + ' Non è uscito niente.');
    else pronto = pac;
    rifai();
  }
  // Il secondo tocco: consegna parte subito, senza attese prima (il foglio di condivisione vuole un tocco recente).
  function condividi() {
    const pac = pronto; if (!pac) return;
    consegna(pac).then(e => dopo(pac, e, true));
  }
  function dopo(pac, e, conta) {
    if (!vivo) return;
    const es = ESITI[e] || ESITI.fallito;
    if (!conta) { di(es.fatto || es.conferma ? 'ok' : e === 'fallito' ? 'errore' : 'info', es.frase.replace(/,? poi tocca "L'ho salvato"\.?/, '.')); rifai(); return; }
    if (es.fatto) segna(pac);
    else if (es.conferma) { inAttesa = { pac, esito: e }; messaggio = null; }
    else {
      const resta = cosaManca(stato.daFare());
      di(e === 'fallito' ? 'errore' : 'info', `${es.frase} ${resta ? 'Il conto resta: ' + resta + '.' : ''}`.trim());
    }
    rifai();
  }
  function segna(pac) {
    const r = stato.uscite.segna(pac.istantanea, pac.giornoId, new Date());
    pronto = null; inAttesa = null;
    const g = pac.istantanea.giorni.find(x => x.id === pac.giornoId);
    if (r.ok) di('ok', `Uscito ${quando(new Date().toISOString())}: ${nomeG(g)}, ${cosaManca({ setup: r.setup, foto: r.foto }) || 'niente di nuovo'}.`);
    else di('errore', `Il file è uscito, ma non riesco a segnarlo (${r.errore}): il conto resta alto anche se i dati sono fuori.`);
    aggiornaPallino(stato);
  }
  function singola(giorno, tipo) {
    const adesso = new Date();
    let f;
    try {
      if (tipo === 'csv') f = { nome: D.nomeCsv(giorno), tipo: 'text/csv', blob: new Blob([D.csvGiorno(giorno)], { type: 'text/csv' }) };
      else if (tipo === 'pdf') f = { nome: D.nomePdf(giorno), tipo: 'application/pdf', blob: new Blob([pdfGiorno(giorno, { adesso })], { type: 'application/pdf' }) };
      else f = { nome: D.nomeCopia(adesso), tipo: 'application/json', blob: new Blob([D.copiaCompleta(stato.dati, adesso)], { type: 'application/json' }) };
    } catch (e) { di('errore', 'Il file non si è potuto preparare: ' + (e.message || e)); rifai(); return; }
    consegna(f).then(e => dopo(null, e, false));
  }

  async function scegliFile(input) {
    const file = input.files && input.files[0];
    input.value = '';
    if (!file) return;
    if (stato.inAttesa()) stato.salva();
    const r = await leggiFile(file);
    if (!vivo) return;
    if (r.errore) { scelta = null; di('errore', `${r.errore} I dati sul telefono non sono cambiati.`); }
    else { scelta = r; messaggio = null; }
    rifai();
  }
  async function ripristina() {
    const r = scelta; if (!r) return;
    scelta = null;
    let foto = null;
    if (r.foto) foto = await rimettiFoto(await depositoFoto(stato), r.dati, r.foto);   // prima le foto: se poi i testi non si salvano, restano solo foto in più
    const e = sostituisci(stato, r.dati);
    if (!vivo) return;
    if (e.ok) {
      const pezzi = [`Ripristinato: ${plur(contaSetup(r.dati), 'setup', 'setup')} in ${plur(r.dati.giorni.length, 'giorno', 'giorni')}.`];
      if (foto && foto.rimesse + foto.gia + foto.senza + foto.errori) pezzi.push(`Foto: ${foto.rimesse} rimesse dallo zip${foto.gia ? `, ${foto.gia} già sul telefono` : ''}${foto.senza ? `, ${foto.senza} senza file` : ''}${foto.errori ? `, ${foto.errori} non salvate` : ''}.`);
      pezzi.push('I dati di prima sono da parte.');
      di('ok', pezzi.join(' '), { nome: 'Torna a prima', fai: tornaPrima });
    } else if (e.conflitto) di('errore', 'Non ripristinato: un\'altra scheda aveva salvato dati più nuovi. Li ho ricaricati: guarda e riprova.');
    else di('errore', `Non ripristinato: ${e.errore}.`);
    rifai();
  }
  function tornaPrima() {
    const r = D.leggiCopia(leggi(stato.deposito, D.CHIAVI.primaDelRipristino));
    if (r.errore) { di('errore', 'I dati di prima non si leggono: restano quelli di adesso.'); rifai(); return; }
    const e = sostituisci(stato, r.dati);   // mette da parte quelli di adesso: si può tornare avanti con lo stesso tasto
    if (e.ok) di('ok', `Tornato ai dati di prima: ${plur(contaSetup(r.dati), 'setup', 'setup')}. Quelli di un attimo fa sono da parte (stesso tasto per tornarci).`);
    else if (e.conflitto) di('errore', 'Non fatto: un\'altra scheda aveva salvato dati più nuovi. Li ho ricaricati: riprova.');
    else di('errore', `Non fatto: ${e.errore}.`);
    rifai();
  }
  function rimetti(c) {
    const s = c.setup;
    const r = stato.cambia(d => (d.giorni.some(x => x.id === c.giornoId) || D.giornoAttivo(d) ? D.riprendiSetup(d, s.id) : null), { motivo: 'cestino' });
    const e = stato.esito();
    if (!r) di('errore', `${etichettaSetup(s)} non si può rimettere: il suo giorno non c'è più.`);
    else if (e.conflitto) di('errore', 'Non rimesso: un\'altra scheda aveva salvato dati più nuovi. Li ho ricaricati: riprova.');
    else if (!e.ok) di('errore', `Rimesso, ma non salvato: ${e.errore}.`);
    else di('ok', `${etichettaSetup(s)} è tornato tra i setup.`);
    rifai();
  }

  // ---------- disegno ----------
  async function rifai() {
    const mio = ++giro;
    const m = await misure(stato);
    if (mio !== giro || !vivo) return;
    const d = stato.dati, adesso = new Date();
    const pezzi = [];
    const giorno = stato.giorno() || d.giorni[d.giorni.length - 1] || null;

    if (m.esempio) pezzi.push(striscia({ tipo: 'info', testo: 'Dati di esempio: i tuoi dati veri restano dove sono, non li tocco.', azione: { nome: 'Esci', fai: () => esciEsempio(stato) } }));
    pezzi.push(el('header', { class: 'dati-testa' }, el('h1', { testo: 'Dati' }), el('p', { class: 't3', testo: 'Sul set i dati vivono solo nel telefono finché non escono da qui.' })));

    // il conto
    const n = m.daFare, tot = n.setup + n.foto;
    const ultima = m.ultimaEsportazione ? `Ultima esportazione ${quando(m.ultimaEsportazione.il, adesso)} (${m.ultimaEsportazione.giorno || 'tutti i giorni'}).` : 'Da questo telefono non è mai uscito niente.';
    pezzi.push(el('div', { class: 'dati-scheda dati-conto ' + (tot ? 'da-fare' : 'tutto'), id: 'dati-conto', role: 'status' },
      el('span', { class: 't3', testo: tot ? 'Non ancora uscito dal telefono' : 'Tutto è uscito dal telefono' }),
      el('b', { class: 'dati-numero', testo: tot ? cosaManca(n) : '0 da esportare' }),
      el('span', { class: 't3', testo: ultima })));

    // Esporta tutto: prepara, poi condividi
    const ids = Object.keys(n.perGiorno || {}).filter(id => n.perGiorno[id].setup + n.perGiorno[id].foto > 0);
    const altri = ids.filter(id => !giorno || id !== giorno.id).map(id => d.giorni.find(g => g.id === id)).filter(Boolean);
    const esporta = el('div', { class: 'dati-scheda dati-esporta' });
    if (!giorno) esporta.append(el('p', { class: 't3', testo: 'Nessun giorno ancora: non c\'è niente da esportare.' }));
    else if (preparo) esporta.append(tasto({ testo: 'Preparo il pacchetto…', icona: 'puntini', classe: 'azione', disabled: true, id: 'dati-prepara' }));
    else if (pronto) {
      const g = pronto.istantanea.giorni.find(x => x.id === pronto.giornoId);
      const parola = puoCondividere(pronto) ? 'Condividi' : 'Scarica';
      esporta.append(el('p', { class: 'dati-pronto', testo: `Pronto: ${nomeG(g)} · ${plur(g ? g.setup.length : 0, 'setup', 'setup')} · ${plur(pronto.foto, 'foto', 'foto')} · ${mb(pronto.byte)}` }));
      const fuori = pronto.mancanti.length + pronto.alleggerite.length;
      if (fuori) esporta.append(striscia({ tipo: 'avviso', testo: `${plur(fuori, 'foto non inclusa', 'foto non incluse')}: l'elenco è nel pacchetto (NON-INCLUSE.txt).` }));
      esporta.append(tasto({ testo: `${parola} ${nomeG(g)}`, icona: 'dati', classe: 'azione', id: 'dati-condividi', onclick: condividi }));
      esporta.append(tasto({ testo: 'Lascia stare', classe: 'leggero', onclick: () => { pronto = null; rifai(); } }));
    } else {
      esporta.append(tasto({ testo: `Esporta tutto · ${nomeG(giorno)}`, icona: 'dati', classe: 'azione', id: 'dati-prepara', onclick: () => prepara(giorno.id) }));
      esporta.append(el('p', { class: 't3', testo: 'Un pacchetto: CSV, PDF, copia completa e foto del giorno. Il primo tocco lo prepara, il secondo lo consegna.' }));
      for (const g of altri) esporta.append(tasto({ testo: `Esporta anche ${nomeG(g)} (${cosaManca(n.perGiorno[g.id])})`, classe: 'piano', onclick: () => prepara(g.id) }));
    }
    if (inAttesa) {
      esporta.append(striscia({ tipo: 'avviso', testo: ESITI[inAttesa.esito].frase }));
      esporta.append(el('div', { class: 'dati-fila' },
        tasto({ testo: 'L\'ho salvato', icona: 'spunta', classe: 'azione', id: 'dati-salvato', onclick: () => { segna(inAttesa.pac); rifai(); } }),
        tasto({ testo: 'Non è arrivato', classe: 'piano', onclick: () => { inAttesa = null; di('info', 'Il conto resta com\'era: riprova con Condividi.'); rifai(); } })));
    }
    if (messaggio) esporta.append(Object.assign(striscia({ tipo: messaggio.tipo, testo: messaggio.testo, azione: messaggio.azione }), { id: 'dati-messaggio' }));
    pezzi.push(esporta);

    // esportazioni singole
    if (giorno) pezzi.push(el('div', { class: 'dati-scheda' },
      el('span', { class: 't3', testo: `Un file solo, di ${nomeG(giorno)}. Non cambiano il conto: lo abbassa solo Esporta tutto.` }),
      el('div', { class: 'dati-fila' },
        tasto({ testo: 'CSV', icona: 'nota', classe: 'piano', onclick: () => singola(giorno, 'csv') }),
        tasto({ testo: 'PDF', icona: 'nota', classe: 'piano', onclick: () => singola(giorno, 'pdf') }),
        tasto({ testo: 'Copia', icona: 'libreria', classe: 'piano', etichetta: 'Copia completa', onclick: () => singola(giorno, 'copia') }))));

    // lo stato del telefono
    const s = m.salvato;
    const sp = m.spazio && m.spazio.usato != null ? `${mb(m.spazio.usato)} usati${m.spazio.quota ? ' su ' + mb(m.spazio.quota) : ''}` : 'non si sa';
    pezzi.push(el('div', { class: 'dati-scheda dati-telefono', id: 'dati-telefono' },
      el('h2', { testo: 'Sul telefono' }),
      riga('Ultimo salvataggio', s.ok ? (s.il ? quando(s.il, adesso) : 'ancora nessuno') : 'NON SALVATO: ' + s.errore, s.ok ? '' : 'errore'),
      riga('Testi', `${mb(m.testiCaratteri)} su circa 5 MB`),
      riga('Foto', m.fotoN == null ? 'il deposito delle foto non è disponibile' : `${plur(m.fotoN, 'foto', 'foto')} · ${mb(m.fotoByte)}`, m.fotoN == null ? 'avviso' : ''),
      riga('Spazio della pagina', sp),
      riga('Protetti dalla pulizia di Safari', m.protetti == null ? 'non si sa' : m.protetti ? 'sì' : 'no'),
      riga('Aperta dall\'icona sulla Home', m.dallIcona ? 'sì' : 'no', m.dallIcona ? '' : 'avviso'),
      el('p', { class: 't3', testo: m.dallIcona ? 'Togliere l\'icona dalla Home o cancellare i dati di Safari cancella anche ciò che non è uscito.' : 'I dati stanno nell\'icona sulla Home: aperta da Safari la pagina ha dati suoi, separati.' })));

    // ripristino
    const rip = el('div', { class: 'dati-scheda dati-ripristino', id: 'dati-ripristino' }, el('h2', { testo: 'Ripristina' }));
    if (m.esempio) rip.append(el('p', { class: 't3', testo: 'Esci dai dati di esempio per ripristinare.' }));
    else if (scelta) {
      const fz = contaFoto(scelta.dati);
      rip.append(el('p', { class: 'dati-pronto', testo: `Nel file: ${plur(scelta.dati.giorni.length, 'giorno', 'giorni')}, ${plur(contaSetup(scelta.dati), 'setup', 'setup')}, ${plur(fz, 'foto', 'foto')}${scelta.esportatoIl ? ', esportato ' + quando(scelta.esportatoIl, adesso) : ''}.` }),
        el('p', { class: 't3', testo: `Adesso sul telefono: ${plur(d.giorni.length, 'giorno', 'giorni')}, ${plur(contaSetup(d), 'setup', 'setup')}. Prendono il loro posto; questi restano da parte e si torna indietro con un tocco.` }));
      if (scelta.foto) rip.append(el('p', { class: 't3', testo: `Nello zip ${plur(scelta.foto.size, 'foto', 'foto')}${scelta.guaste ? `; ${plur(scelta.guaste, 'file rovinato', 'file rovinati')}, saltati` : ''}.` }));
      else if (fz) rip.append(el('p', { class: 't3', testo: 'Una copia .json non ha le foto: restano quelle che il telefono ha già.' }));
      rip.append(el('div', { class: 'dati-fila' },
        tasto({ testo: 'Sostituisci i dati', classe: 'pericolo piano', id: 'dati-sostituisci', onclick: ripristina }),
        tasto({ testo: 'Lascia stare', classe: 'piano', onclick: () => { scelta = null; rifai(); } })));
    } else {
      const input = el('input', { type: 'file', accept: '.json,.zip,application/json,application/zip', class: 'file-nascosto', id: 'dati-file', onchange: () => scegliFile(input) });
      rip.append(el('p', { class: 't3', testo: 'Da una copia completa (.json) o da un pacchetto del giorno (.zip). Prima di sostituire si vede cosa entra.' }),
        el('label', { class: 'tasto piano', id: 'dati-scegli' }, icona('riprova'), 'Scegli un file…', input));
    }
    if (!m.esempio && m.primaDelRipristino && !scelta) {
      const r = D.leggiCopia(leggi(stato.deposito, D.CHIAVI.primaDelRipristino));
      if (!r.errore) rip.append(tasto({ testo: `Torna ai dati di prima (${plur(contaSetup(r.dati), 'setup', 'setup')}${r.dati.salvatoIl ? ', ' + quando(r.dati.salvatoIl, adesso) : ''})`, icona: 'indietro', classe: 'piano', id: 'dati-prima', onclick: tornaPrima }));
    }
    pezzi.push(rip);

    // cestino
    const voci = (d.cestino || []).filter(c => c && c.setup).slice().reverse();
    const ces = el('div', { class: 'dati-scheda dati-cestino', id: 'dati-cestino' }, el('h2', {}, icona('cestino'), `Cestino${voci.length ? ' · ' + voci.length : ''}`));
    if (!voci.length) ces.append(el('p', { class: 't3', testo: 'Vuoto. I setup tolti finiscono qui e tornano con un tocco.' }));
    for (const c of voci) {
      const g = d.giorni.find(x => x.id === c.giornoId);
      ces.append(el('div', { class: 'dati-voce' },
        el('span', { class: 'cresce' }, el('b', { testo: etichettaSetup(c.setup) }), el('span', { class: 't3', testo: `${nomeG(g)} · tolto ${quando(c.eliminatoIl, adesso)}` })),
        tasto({ testo: 'Rimetti', classe: 'piano stretto', disabled: stato.solaLettura, onclick: () => rimetti(c) })));
    }
    pezzi.push(ces);

    // dati di esempio
    if (!m.esempio) pezzi.push(el('div', { class: 'dati-scheda' },
      el('span', { class: 't3', testo: 'Per provare la pagina senza toccare i dati veri: un giorno inventato, che si butta uscendo.' }),
      tasto({ testo: 'Prova con dati di esempio', classe: 'piano', id: 'dati-esempio', onclick: async () => { const r = await entraEsempio(stato); if (!r.ok) { di('errore', 'Dati di esempio non aperti: ' + r.errore); rifai(); } } })));

    box.replaceChildren(...pezzi);
  }

  const smetti = stato.ascolta(ev => {
    if (ev.motivo === 'salvataggio') return;
    if (ev.motivo !== 'ripristino' && ev.motivo !== 'cestino') pronto = null;   // i dati sono cambiati altrove: il pacchetto pronto non è più quello
    rifai();
  });
  rifai();
  return () => { vivo = false; smetti(); };
}
