// Dati camera: il modello dei dati, il salvataggio sul telefono, CSV, copia completa e scene del giorno.
// Nessuna interfaccia qui: le stesse funzioni le usano la pagina e le prove.
// Seconda versione: aggiunge soltanto (le schede delle foto in setup.foto, il controllo della generazione in salva);
// lo schema resta 2, così la prima versione e questa leggono e scrivono gli stessi dati.
import { CONFIG } from './config.js';

export const VERSIONE = '2.0.1';   // la stessa scritta in sw.js: le prove controllano che coincidano
export const SCHEMA = 2;           // forma dei dati salvati; se cambia, si aggiunge un passo in MIGRAZIONI

// Tutte le chiavi cominciano con "datiCamera.": su github.io lo spazio è condiviso con le altre pagine dello stesso utente.
export const CHIAVI = {
  dati: 'provaDatiCamera.dati', prec: 'provaDatiCamera.dati.prec',
  esempio: 'provaDatiCamera.esempio', esempioPrec: 'provaDatiCamera.esempio.prec',
  modo: 'provaDatiCamera.modo', rotto: 'provaDatiCamera.illeggibile', primaDelRipristino: 'provaDatiCamera.primaDelRipristino',
  uscite: 'provaDatiCamera.uscite', esempioUscite: 'provaDatiCamera.esempio.uscite',   // cosa è già uscito dal telefono (uscite.js)
  foto: 'provaDatiCamera.foto', esempioFoto: 'provaDatiCamera.esempio.foto',           // nomi dei depositi delle foto (IndexedDB: foto.js, foto-ui.js, luogo-dati.js)
};

// ---------- piccoli attrezzi ----------
export const pad = (n, k = 2) => String(n).padStart(k, '0');
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const copia = o => JSON.parse(JSON.stringify(o));
/** Data del telefono come AAAA-MM-GG, nell'ora locale. */
export const dataIso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const oraBreve = iso => { if (!iso) return ''; const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const nomeGiorno = numero => 'G' + pad(numero || 0);
const MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
export const dataBreve = iso => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(iso || ''); return m ? `${Number(m[3])} ${MESI[Number(m[2]) - 1]}` : ''; };

/** "1,45" o " 1.45 " -> "1.45": il punto decimale per CSV e PDF. */
export const numero = s => String(s ?? '').trim().replace(',', '.');

/** Il numero o la lettera finale che avanza di uno: A001 -> A002, 3 -> 4, B -> C. */
export function incrementa(s) {
  s = String(s ?? '').trim();
  if (!s) return '1';
  const m = /^(.*?)(\d+)$/.exec(s);
  if (m) return m[1] + String(Number(m[2]) + 1).padStart(m[2].length, '0');
  const l = /^(.*?)([A-Ya-y])$/.exec(s);
  if (l) return l[1] + String.fromCharCode(l[2].charCodeAt(0) + 1);
  return s + '1';
}
export function decrementa(s) {
  s = String(s ?? '').trim();
  const m = /^(.*?)(\d+)$/.exec(s);
  if (m && Number(m[2]) > 1) return m[1] + String(Number(m[2]) - 1).padStart(m[2].length, '0');
  const l = /^(.*?)([B-Zb-z])$/.exec(s);
  if (l) return l[1] + String.fromCharCode(l[2].charCodeAt(0) - 1);
  return s;
}

/** Nome della clip come lo scrive la macchina: rullo A001 e clip 12 -> A001C012. */
export function nomeClip(rullo, n) {
  if (n == null || n === '') return '';
  return String(rullo || '').trim().toUpperCase() + 'C' + pad(n, 3);
}

/** Un pezzo di nome di file: senza accenti, solo lettere, cifre e trattini. */
const perNomeFile = t => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
/** Nome della foto i (posizione in s.foto, da 0) quando esce dal telefono: G03_S04_12A-3_A001C012_1.jpg.
 *  Giorno, setup, scena-inquadratura, clip, numero da 1; i pezzi vuoti si saltano. Vale per una esportazione:
 *  se cambia la scena, o si toglie una foto prima, il nome cambia con lei (CSV e zip escono insieme e coincidono).
 *  Il numero conta solo le foto vive: una segnata come tolta (eliminataIl) prima di lei non conta. */
export function nomeFoto(g, s, i) {
  const scena = [perNomeFile(s.scena), perNomeFile(s.inquadratura)].filter(Boolean).join('-');
  const parti = [nomeGiorno(g.numero), 'S' + pad(s.n || 0), scena, perNomeFile(nomeClip(s.rullo, s.clipDa))];
  const numero = i + 1 - (Array.isArray(s.foto) ? s.foto.slice(0, i) : []).filter(f => f && f.eliminataIl).length;
  return parti.filter(Boolean).join('_') + '_' + numero + '.jpg';
}
/** Una foto che conta: non segnata come tolta (eliminataIl: aspetta solo che scada Annulla, poi lascia i dati). */
export const viva = f => !!f && !f.eliminataIl;

// ---------- forme vuote ----------
export function valoriVuoti() { return { fps: '', otturatore: '', iso: '', bianco: '', diaframma: '', fuoco: '' }; }
export function inPiuVuoto() {
  const o = { hdriN: '' };
  for (const v of CONFIG.inPiu) o[v.chiave] = false;
  return o;
}
export function setupVuoto() {
  return {
    id: uid(), n: 1, ora: null,
    scena: '', scenaDescrizione: '', inquadratura: '',
    ciakDa: 1, ciakA: null, buoni: [],
    rullo: '', clipDa: null, clipA: null,
    lente: '', filtri: [],
    altezza: '', inclinazione: { verso: '', gradi: '' }, distanza: '',
    supporto: '', movimenti: [],
    inPiu: inPiuVuoto(), note: '', foto: [],
    resto: valoriVuoti(),
    witness: { accesa: false, posizione: '', lente: '', file: '' },
  };
}
/** La scheda di una foto in setup.foto; il file sta fuori dai dati (IndexedDB), sotto lo stesso id.
 *  nome: il nome del file com'era sul telefono (vuoto se scattata dalla pagina); ora ISO; byte della foto ridotta. */
export function fotoVuota() { return { id: '', nome: '', ora: null, larghezza: null, altezza: null, byte: null, didascalia: '' }; }
const normalizzaFoto = f => (f && typeof f === 'object' && !Array.isArray(f) ? Object.assign(fotoVuota(), f) : f);
/** Allega la scheda di una foto al setup (in fondo) e accende "Foto" nel materiale in più. Restituisce la scheda. */
export function aggiungiFoto(s, scheda) {
  const f = normalizzaFoto({ ...scheda });
  if (!f.id) f.id = uid();
  if (!Array.isArray(s.foto)) s.foto = [];
  s.foto.push(f);
  if (CONFIG.inPiu.some(v => v.chiave === 'foto')) s.inPiu.foto = true;
  return f;
}
export function intestazioneVuota() { return { camera: '', sensore: '', codec: '', serieLenti: '', lut: '' }; }
export function datiVuoti() { return { app: 'dati-camera', schema: SCHEMA, gen: 0, salvatoIl: null, giornoAttivo: null, giorni: [], cestino: [] }; }

/** Riempie i campi che mancano (dati di una versione vecchia o scritti a mano), senza togliere nulla. */
export function normalizza(dati) {
  const d = Object.assign(datiVuoti(), dati);
  d.giorni = (d.giorni || []).map(g => {
    const gg = Object.assign({ id: uid(), numero: 1, data: '', scene: [], lenti: [], filtri: [], setup: [] }, g);
    gg.valori = Object.assign(valoriVuoti(), g.valori);
    gg.intestazione = Object.assign(intestazioneVuota(), g.intestazione);
    gg.scene = (gg.scene || []).map(s => typeof s === 'string' ? { etichetta: s, descrizione: '', nota: '' } : Object.assign({ etichetta: '', descrizione: '', nota: '' }, s));
    gg.setup = (gg.setup || []).map(normalizzaSetup);
    return gg;
  });
  d.cestino = (d.cestino || []).map(c => ({ ...c, setup: normalizzaSetup(c.setup) }));
  if (!d.giorni.some(g => g.id === d.giornoAttivo)) d.giornoAttivo = d.giorni.length ? d.giorni[d.giorni.length - 1].id : null;
  return d;
}
function normalizzaSetup(s) {
  const v = setupVuoto();
  const o = Object.assign(v, s);
  o.inPiu = Object.assign(inPiuVuoto(), s.inPiu);
  o.resto = Object.assign(valoriVuoti(), s.resto);
  o.witness = Object.assign({ accesa: false, posizione: '', lente: '', file: '' }, s.witness);
  o.inclinazione = Object.assign({ verso: '', gradi: '' }, s.inclinazione);
  o.buoni = Array.isArray(s.buoni) ? s.buoni : [];
  o.filtri = Array.isArray(s.filtri) ? s.filtri : [];
  o.movimenti = Array.isArray(s.movimenti) ? s.movimenti : [];
  o.foto = Array.isArray(s.foto) ? s.foto.map(normalizzaFoto) : [];
  return o;
}

// ---------- migrazioni: un passo per ogni schema vecchio ----------
// Schema 1 (prima bozza, prima delle scene dall'ordine del giorno): scene come sole etichette, clip in un campo solo
// ("A001C012"), materiale in più come elenco di sigle (CP, S, H, M, F) con il numero HDRI a parte, niente witness.
const SIGLE = { CP: 'cleanPlate', S: 'sfere', H: 'hdri', M: 'misure', F: 'foto' };
const MIGRAZIONI = {
  1: d => {
    for (const g of d.giorni || []) {
      g.scene = (g.scene || []).map(s => typeof s === 'string' ? { etichetta: s, descrizione: '', nota: '' } : s);
      for (const s of g.setup || []) {
        if (typeof s.clip === 'string') {
          const m = /^(.*?)C(\d+)$/i.exec(s.clip.trim());
          if (m) { s.rullo = m[1].toUpperCase(); s.clipDa = Number(m[2]); } else s.note = [s.note, 'clip: ' + s.clip].filter(Boolean).join(' · ');
          delete s.clip;
        }
        if (Array.isArray(s.inPiu)) {
          const o = inPiuVuoto();
          for (const sigla of s.inPiu) if (SIGLE[sigla]) o[SIGLE[sigla]] = true;
          o.hdriN = s.hdri != null ? String(s.hdri) : '';
          s.inPiu = o; delete s.hdri;
        }
      }
    }
    d.schema = 2;
    return d;
  },
};
export function migra(dati) {
  let d = copia(dati);
  while (d.schema < SCHEMA) {
    const passo = MIGRAZIONI[d.schema];
    if (!passo) throw new Error('manca la migrazione dallo schema ' + d.schema);
    d = passo(d);
  }
  return normalizza(d);
}
export const valida = o => !!o && typeof o === 'object' && o.app === 'dati-camera' && Number.isInteger(o.schema) && Array.isArray(o.giorni);

// ---------- salvataggio sul telefono ----------
/** La generazione di un testo salvato, o null se manca o il testo non si legge per intero.
 *  Si legge tutto apposta: una copia troncata ha ancora la generazione in testa, ma non vale come conflitto. */
function generazione(testo) {
  if (testo == null) return null;
  try { const o = JSON.parse(testo); return valida(o) && Number.isInteger(o.gen) ? o.gen : null; } catch { return null; }
}
// Due copie: l'ultima scritta e quella prima. A ogni scrittura si rilegge e si confronta.
// Se la prima è illeggibile si riparte dalla seconda; la copia rotta resta da parte, non si cancella.
export class Archivio {
  constructor(storage, esempio = false) {
    this.st = storage;
    this.kDati = esempio ? CHIAVI.esempio : CHIAVI.dati;
    this.kPrec = esempio ? CHIAVI.esempioPrec : CHIAVI.prec;
    this.correnteBuono = false;   // si ruota in "prec" solo una copia che si è letta bene
    this.solaLettura = false;
    this.ultimoTesto = null;      // l'ultimo testo che questo archivio ha provato a scrivere
  }
  carica() {
    const leggi = k => {
      let t = null;
      try { t = this.st.getItem(k); } catch (e) { return { rotto: 'non si legge: ' + e.message }; }
      if (t == null) return { vuoto: true };
      try { const o = JSON.parse(t); return valida(o) ? { o, t } : { rotto: t }; } catch { return { rotto: t }; }
    };
    const a = leggi(this.kDati);
    if (a.o) return this.#pronti(a.o, 'ultima copia', null);
    const b = leggi(this.kPrec);
    if (a.rotto != null) { try { this.st.setItem(CHIAVI.rotto, a.rotto); } catch {} }
    if (b.o) {
      this.correnteBuono = false;
      const r = this.#pronti(b.o, 'copia precedente', "L'ultima copia sul telefono non si leggeva: sono ripartito da quella prima. Controlla l'ultimo setup.");
      this.correnteBuono = false;
      return r;
    }
    if (a.rotto != null || b.rotto != null) return { dati: datiVuoti(), fonte: 'nessuna', avviso: 'I dati sul telefono non si leggevano: li ho messi da parte e riparto vuoto. Ripristina una copia completa da Giorno e dati.' };
    this.correnteBuono = true;
    return { dati: datiVuoti(), fonte: 'nuovo', avviso: null };
  }
  #pronti(o, fonte, avviso) {
    if (o.schema > SCHEMA) {
      this.solaLettura = true;
      return { dati: normalizza(o), fonte, avviso: 'Questi dati vengono da una versione più nuova della pagina: li mostro ma non li cambio. Riapri la pagina con la rete per aggiornarla.' };
    }
    const d = migra(o);
    this.correnteBuono = true;
    return { dati: d, fonte, avviso };
  }
  /** Scrive, rilegge e confronta. Non lancia mai: restituisce { ok, errore }. I dati in memoria restano comunque.
   *  Prima di scrivere guarda la generazione salvata: se è più avanti di quella in memoria (un'altra scheda, o la
   *  prima versione aperta accanto, ha scritto dopo) non sovrascrive e restituisce { ok: false, conflitto: true }:
   *  chi chiama ricarica con carica() e avvisa. Con { sostituisci: true } scrive comunque (ripristino di una copia,
   *  dati di esempio: dopo una scelta esplicita) e la generazione continua a salire da quella salvata. */
  salva(dati, adesso = new Date(), { sostituisci = false } = {}) {
    if (this.solaLettura) return { ok: false, errore: 'dati di una versione più nuova: non li sovrascrivo' };
    let testo = null;
    try {
      const attuale = this.st.getItem(this.kDati);
      const genMemoria = dati.gen || 0;
      // la copia che c'è l'ha scritta questo archivio (di solito: l'ultimo salvataggio; o una rilettura fallita
      // l'ha lasciata lì): nessuno ha scritto dopo, non serve rileggerla. Altrimenti si legge per intero.
      const nostra = attuale != null && attuale === this.ultimoTesto;
      const genSalvata = nostra ? null : generazione(attuale);
      if (!sostituisci && genSalvata != null && genSalvata > genMemoria) {
        return { ok: false, conflitto: true, genSalvata, genMemoria, errore: 'sul telefono ci sono dati salvati dopo, da un\'altra scheda aperta: non li sovrascrivo, ricarico' };
      }
      const gen = Math.max(genMemoria, sostituisci && genSalvata != null ? genSalvata : 0) + 1;
      testo = JSON.stringify({ ...dati, gen, salvatoIl: adesso.toISOString() });
      if (this.correnteBuono && attuale != null) this.st.setItem(this.kPrec, attuale);
      this.ultimoTesto = testo;
      this.st.setItem(this.kDati, testo);
      const riletto = this.st.getItem(this.kDati);
      if (riletto !== testo) throw new Error('la copia riletta non coincide');
      this.correnteBuono = true;
      dati.gen = gen; dati.salvatoIl = adesso.toISOString();
      return { ok: true, caratteri: testo.length };
    } catch (e) {
      const pieno = /quota/i.test(e.name + ' ' + e.message);
      return { ok: false, errore: pieno ? 'spazio del telefono per questa pagina pieno' : (e.message || String(e)) };
    }
  }
  /** La generazione della copia salvata adesso (null se manca o non si legge): per chi ascolta l'evento storage. */
  genSalvata() {
    try { return generazione(this.st.getItem(this.kDati)); } catch { return null; }
  }
  /** Prima di un ripristino: la situazione di adesso in una chiave a parte, da cui si torna indietro. */
  mettiDaParte(dati) {
    try { this.st.setItem(CHIAVI.primaDelRipristino, JSON.stringify(dati)); return true; } catch { return false; }
  }
}

// ---------- giorni e setup ----------
export const giornoAttivo = dati => dati.giorni.find(g => g.id === dati.giornoAttivo) || null;

/** Un giorno nuovo: eredita corredo, valori e intestazione dal giorno prima (o dalla configurazione). */
export function creaGiorno(dati, adesso = new Date(), numero = null, data = null) {
  const prima = dati.giorni[dati.giorni.length - 1];
  const g = {
    id: uid(),
    numero: numero ?? (prima ? (prima.numero || 0) + 1 : 1),
    data: data ?? dataIso(adesso),
    scene: [],
    lenti: prima ? [...prima.lenti] : [...CONFIG.lenti],
    filtri: prima ? [...prima.filtri] : [...CONFIG.filtri],
    valori: prima ? { ...prima.valori } : Object.assign(valoriVuoti(), CONFIG.valori),
    intestazione: prima ? { ...prima.intestazione } : intestazioneVuota(),
    setup: [],
  };
  dati.giorni.push(g);
  dati.giornoAttivo = g.id;
  return g;
}

const tuttiISetup = dati => dati.giorni.flatMap(g => g.setup);
function prossimoNumero(dati, g) {
  const usati = [...g.setup, ...dati.cestino.filter(c => c.giornoId === g.id).map(c => c.setup)].map(s => s.n || 0);
  return (usati.length ? Math.max(...usati) : 0) + 1;
}
/** L'ultimo setup preso, nel giorno o (se il giorno è vuoto) in tutto: da qui rullo e clip proposti. */
export function ultimoSetup(dati, g) {
  if (g && g.setup.length) return g.setup.reduce((a, b) => (b.n > a.n ? b : a));
  const tutti = tuttiISetup(dati).filter(s => s.ora);
  return tutti.length ? tutti.reduce((a, b) => (b.ora > a.ora ? b : a)) : null;
}
/** La clip che la macchina darà al prossimo ciak: quella dopo l'ultima usata. */
export function clipProposta(prec) {
  if (!prec || prec.clipDa == null) return null;
  if (prec.ciakA == null) return prec.clipDa;       // il setup prima non ha girato: la clip non è stata usata
  return (prec.clipA ?? prec.clipDa) + 1;
}
export function prossimoHdri(dati) {
  const n = tuttiISetup(dati).map(s => parseInt(s.inPiu?.hdriN, 10)).filter(Number.isFinite);
  return String((n.length ? Math.max(...n) : 0) + 1);
}

/** Setup nuovo nel giorno attivo. Con come = true copia l'ultimo, tranne ciak, clip, materiale in più, note e file della witness. */
export function nuovoSetup(dati, adesso = new Date(), come = false) {
  const g = giornoAttivo(dati);
  if (!g) throw new Error('nessun giorno');
  const prec = ultimoSetup(dati, g);
  const s = setupVuoto();
  s.n = prossimoNumero(dati, g);
  s.ora = adesso.toISOString();
  s.resto = { ...g.valori };
  if (prec) { s.rullo = prec.rullo; s.clipDa = clipProposta(prec); }
  if (come) {
    const p = g.setup.length ? prec : null;
    if (!p) throw new Error('nessun setup da copiare');
    for (const k of ['scena', 'scenaDescrizione', 'inquadratura', 'lente', 'altezza', 'distanza', 'supporto']) s[k] = p[k];
    s.filtri = [...p.filtri]; s.movimenti = [...p.movimenti];
    s.inclinazione = { ...p.inclinazione }; s.resto = { ...p.resto };
    s.witness = { ...p.witness, file: '' };
  }
  g.setup.push(s);
  return s;
}

export function aggiungiCiak(s) {
  if (s.ciakA == null) { s.ciakA = s.ciakDa; if (s.clipDa != null) s.clipA = s.clipDa; }
  else { s.ciakA += 1; if (s.clipDa != null) s.clipA = (s.clipA ?? s.clipDa) + 1; }
}
export function togliCiak(s) {
  if (s.ciakA == null) return;
  if (s.ciakA <= s.ciakDa) { s.ciakA = null; s.clipA = null; }
  else { s.ciakA -= 1; if (s.clipA != null && s.clipA > (s.clipDa ?? 0)) s.clipA -= 1; }
  s.buoni = s.buoni.filter(b => s.ciakA != null && b <= s.ciakA);
}
export const elencoCiak = s => (s.ciakA == null ? [] : Array.from({ length: s.ciakA - s.ciakDa + 1 }, (_, i) => s.ciakDa + i));

/** Cancellare sposta nel cestino; da lì si riprende. */
export function eliminaSetup(dati, giornoId, setupId, adesso = new Date()) {
  const g = dati.giorni.find(x => x.id === giornoId);
  const i = g ? g.setup.findIndex(s => s.id === setupId) : -1;
  if (i < 0) return null;
  const [s] = g.setup.splice(i, 1);
  dati.cestino.push({ giornoId, eliminatoIl: adesso.toISOString(), setup: s });
  return s;
}
export function riprendiSetup(dati, setupId) {
  const i = dati.cestino.findIndex(c => c.setup.id === setupId);
  if (i < 0) return null;
  const [c] = dati.cestino.splice(i, 1);
  const g = dati.giorni.find(x => x.id === c.giornoId) || giornoAttivo(dati);
  g.setup.push(c.setup);
  g.setup.sort((a, b) => a.n - b.n);
  return c.setup;
}

// ---------- scene del giorno da un testo (ordine del giorno) ----------
/** Legge "giorno: 1", "data: 2026-12-07" e una scena per riga "etichetta | descrizione | nota". */
export function leggiScene(testo) {
  const righe = String(testo ?? '').replace(/^﻿/, '').replace(/\r\n?/g, '\n').split('\n');
  const esito = { giorno: null, data: null, scene: [], avvisi: [] };
  const viste = new Set();
  righe.forEach((riga, i) => {
    const r = riga.replace(/[ \t]/g, ' ').trim();
    if (!r || r.startsWith('#')) return;
    const mg = /^giorno\s*[:=]\s*(.*)$/i.exec(r);
    if (mg) { const n = /(\d+)/.exec(mg[1]); if (n) esito.giorno = Number(n[1]); else esito.avvisi.push(`riga ${i + 1}: giorno senza numero`); return; }
    const md = /^data\s*[:=]\s*(.*)$/i.exec(r);
    if (md) { const d = leggiData(md[1]); if (d) esito.data = d; else esito.avvisi.push(`riga ${i + 1}: data non letta ("${md[1].trim()}")`); return; }
    const parti = r.split('|').map(p => p.replace(/\s+/g, ' ').trim());
    const etichetta = parti[0];
    if (!etichetta) { esito.avvisi.push(`riga ${i + 1}: manca l'etichetta della scena`); return; }
    const chiave = etichetta.toLowerCase();
    if (viste.has(chiave)) { esito.avvisi.push(`riga ${i + 1}: scena ${etichetta} già nell'elenco, saltata`); return; }
    viste.add(chiave);
    esito.scene.push({ etichetta, descrizione: parti[1] || '', nota: parti.slice(2).filter(Boolean).join(' | ') });
  });
  return esito;
}
function leggiData(s) {
  s = s.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
  m = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/.exec(s);
  if (m) return `${m[3]}-${pad(m[2])}-${pad(m[1])}`;
  return null;
}
/** Dove vanno le scene lette: nel giorno attivo, o in un giorno nuovo se l'attivo ha già setup di un altro giorno. */
export function pianoCaricamento(dati, letto) {
  const g = giornoAttivo(dati);
  if (!g) return { azione: 'nuovoGiorno', haScene: false };
  if (letto.giorno != null && letto.giorno !== g.numero && g.setup.length > 0) return { azione: 'nuovoGiorno', haScene: false };
  return { azione: 'giornoAttivo', haScene: g.scene.length > 0 };
}
/** Carica le scene; modo 'sostituisci' o 'aggiungi'. I setup già presi non si toccano. */
export function applicaScene(dati, letto, modo = 'sostituisci', adesso = new Date()) {
  const piano = pianoCaricamento(dati, letto);
  let g;
  if (piano.azione === 'nuovoGiorno') g = creaGiorno(dati, adesso, letto.giorno, letto.data);
  else { g = giornoAttivo(dati); if (letto.giorno != null) g.numero = letto.giorno; if (letto.data) g.data = letto.data; }
  if (modo === 'aggiungi') {
    const ci = new Set(g.scene.map(s => s.etichetta.toLowerCase()));
    for (const s of letto.scene) if (!ci.has(s.etichetta.toLowerCase())) g.scene.push({ ...s });
  } else g.scene = letto.scene.map(s => ({ ...s }));
  return g;
}

// ---------- CSV ----------
const sino = b => (b ? 'sì' : '');
export function inclinazioneTesto(inc) {
  const v = inc || {};
  if (v.verso === 'bolla') return '0';
  const n = numero(v.gradi);
  if (!n) return '';
  return v.verso === 'giu' ? '-' + n.replace(/^-/, '') : n.replace(/^\+/, '');
}
const COLONNE = [
  ['Giorno', (s, g) => nomeGiorno(g.numero)], ['Data', (s, g) => g.data], ['Setup', s => s.n], ['Ora', s => oraBreve(s.ora)],
  ['Scena', s => s.scena], ['Descrizione scena', s => s.scenaDescrizione], ['Inquadratura', s => s.inquadratura],
  ['Ciak da', s => (s.ciakA == null ? '' : s.ciakDa)], ['Ciak a', s => s.ciakA ?? ''], ['Ciak buoni', s => [...s.buoni].sort((a, b) => a - b).join('; ')],
  ['Rullo', s => s.rullo], ['Clip da', s => nomeClip(s.rullo, s.clipDa)], ['Clip a', s => nomeClip(s.rullo, s.clipA ?? s.clipDa)],
  ['Lente (mm)', s => s.lente], ['Filtri', s => s.filtri.join('; ')],
  ['Altezza (m)', s => numero(s.altezza)], ['Inclinazione (°)', s => inclinazioneTesto(s.inclinazione)], ['Distanza (m)', s => numero(s.distanza)],
  ['Supporto', s => s.supporto], ['Movimento', s => s.movimenti.join('; ')],
  ...CONFIG.inPiu.map(v => [v.nome, s => sino(s.inPiu[v.chiave])]),
  ['HDRI n°', s => (s.inPiu.hdri ? s.inPiu.hdriN : '')],
  ['fps', s => numero(s.resto.fps)], ['Otturatore', s => s.resto.otturatore], ['ISO', s => s.resto.iso], ['Bianco (K)', s => s.resto.bianco],
  ['Diaframma', s => s.resto.diaframma], ['Fuoco (m)', s => numero(s.resto.fuoco)],
  ['Witness', s => sino(s.witness.accesa)], ['Witness posizione', s => (s.witness.accesa ? s.witness.posizione : '')],
  ['Witness lente', s => (s.witness.accesa ? s.witness.lente : '')], ['Witness file', s => (s.witness.accesa ? s.witness.file : '')],
  ['Note', s => s.note],
  // seconda versione: in fondo, così le colonne di prima restano dove erano ("Foto" c'è già: è il materiale in più)
  ['Foto allegate', s => ((s.foto || []).filter(viva).length || '')],
  ['File delle foto', (s, g) => (s.foto || []).map((f, i) => (viva(f) ? nomeFoto(g, s, i) : null)).filter(Boolean).join('; ')],
];
const campoCsv = v => { const t = String(v ?? ''); return /[",\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
/** Una riga per setup; UTF-8 con BOM, virgola, punto decimale, virgolette RFC 4180, fine riga CRLF. */
export function csvGiorno(g) {
  const righe = [COLONNE.map(c => campoCsv(c[0])).join(',')];
  for (const s of [...g.setup].sort((a, b) => a.n - b.n)) righe.push(COLONNE.map(c => campoCsv(c[1](s, g))).join(','));
  return '﻿' + righe.join('\r\n') + '\r\n';
}
export const nomeCsv = g => `dati-camera_${nomeGiorno(g.numero)}_${g.data || 'senza-data'}.csv`;
export const nomePdf = (g, vuota = false) => `dati-camera_${nomeGiorno(g.numero)}_${g.data || 'senza-data'}${vuota ? '_scheda-vuota' : ''}.pdf`;

// ---------- copia completa ----------
export function copiaCompleta(dati, adesso = new Date()) {
  return JSON.stringify({ ...dati, esportatoIl: adesso.toISOString(), versione: VERSIONE }, null, 1);
}
export const nomeCopia = (adesso = new Date()) => `dati-camera_copia_${dataIso(adesso)}_${pad(adesso.getHours())}${pad(adesso.getMinutes())}.json`;
/** Dal testo di una copia ai dati, migrati. Restituisce { dati } oppure { errore }. */
export function leggiCopia(testo) {
  let o;
  try { o = JSON.parse(String(testo ?? '').replace(/^﻿/, '').trim()); } catch { return { errore: 'Il testo non è una copia di Dati camera: non si legge come JSON.' }; }
  if (!valida(o)) return { errore: 'Il file non è una copia di Dati camera.' };
  if (o.schema > SCHEMA) return { errore: 'La copia viene da una versione più nuova della pagina: aggiorna la pagina con la rete e riprova.' };
  const d = migra(o);
  delete d.esportatoIl; delete d.versione;
  return { dati: d, esportatoIl: o.esportatoIl || null };
}

// ---------- dati di esempio: inventati, passano dallo stesso lettore delle scene ----------
export function testoEsempio(adesso = new Date()) {
  return [
    '# Dati di esempio: scene inventate',
    'giorno: 1',
    `data: ${dataIso(adesso)}`,
    '1 | esterno, strada · giorno |',
    '2 | interno, cucina · notte | VFX: finestra da sostituire',
    '3 | interno, corridoio · notte | VFX: luce che si spegne',
  ].join('\n');
}
export function datiEsempio(adesso = new Date()) {
  const d = datiVuoti();
  applicaScene(d, leggiScene(testoEsempio(adesso)), 'sostituisci', adesso);
  const g = giornoAttivo(d);
  g.lenti = ['24', '35', '50', '85'];
  g.intestazione = { camera: 'A, camera di esempio', sensore: '4K 16:9', codec: 'ProRes 422 HQ, 24 fps', serieLenti: 'sferiche', lut: 'nessuna' };
  g.valori.diaframma = 'T2.8';
  const ore = [9, 10, 11].map(h => { const t = new Date(adesso); t.setHours(h, 12 + h, 0, 0); return t; });
  let s = nuovoSetup(d, ore[0]);
  Object.assign(s, { scena: '1', scenaDescrizione: g.scene[0].descrizione, inquadratura: '1', rullo: 'A001', clipDa: 1, lente: '35', altezza: '1.45', distanza: '4.2', supporto: 'Cavalletto', movimenti: ['Panoramica'], inclinazione: { verso: 'giu', gradi: '3' } });
  aggiungiCiak(s); aggiungiCiak(s); aggiungiCiak(s); s.buoni = [3];
  s.inPiu.cleanPlate = true; s.note = 'Clean plate dopo il ciak 3';
  s = nuovoSetup(d, ore[1], true);
  Object.assign(s, { scena: '2', scenaDescrizione: g.scene[1].descrizione, lente: '50', altezza: '1.2' });
  aggiungiCiak(s); aggiungiCiak(s); s.buoni = [1, 2];
  s.inPiu.hdri = true; s.inPiu.hdriN = '1'; s.inPiu.sfere = true;
  s.witness = { accesa: true, posizione: 'dietro la finestra, a sinistra', lente: '24', file: 'W001' };
  s.note = 'Finestra: marker sul vetro, uno coperto nel ciak 1';
  s = nuovoSetup(d, ore[2], true);
  Object.assign(s, { inquadratura: '2', lente: '85', distanza: '2.5' });
  aggiungiCiak(s);
  return d;
}
