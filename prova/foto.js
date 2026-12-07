// Dati camera: il deposito delle foto, in IndexedDB. Nessuna interfaccia qui.
// Nei dati di testo c'è solo la scheda di ogni foto (setup.foto[], dati.js); qui stanno la foto ridotta e la sua
// miniatura, sotto lo stesso id. Il nome della base lo dà chi chiama: sta in un posto solo, non qui.
// Ogni operazione che scrive restituisce un esito esplicito e non lancia mai: chi chiama può dirlo all'utente.
// Una foto risulta presa solo dopo scrittura e rilettura uguale: mai una foto che sembra salvata e non lo è.

import { uid } from './dati.js';
import { crc32 } from './zip.js';

const VERSIONE_BASE = 1;
const FOTO = 'foto', MINI = 'miniature', INDICE = 'indice';   // indice: le misure di ogni foto, per pesare senza leggere le foto
const TIPO = 'image/jpeg';

/** Le frasi per l'utente, una per motivo: chi chiama le mostra così come sono. */
export const MESSAGGI = {
  spazio: 'Spazio pieno: la foto non è salvata. I testi sono al sicuro. Esporta il giorno e alleggerisci le foto già uscite, poi riprova.',
  formato: 'Questo file non si apre come immagine: la foto non è salvata.',
  memoria: 'Il telefono non è riuscito a ridurre la foto: non è salvata. Riprova; se succede ancora, chiudi le altre app.',
  deposito: 'Qui le foto non si possono salvare: il browser non dà il deposito (per esempio in navigazione privata). I testi restano.',
  verifica: 'La foto non si è riletta uguale dopo il salvataggio: non risulta salvata. Riprova.',
  scrittura: 'La foto non è stata salvata per un errore del deposito del browser. I testi sono al sicuro: riprova.',
};
const esito = (motivo, e) => ({ ok: false, motivo, errore: MESSAGGI[motivo], dettaglio: e ? `${e.name || 'Errore'}: ${e.message || e}` : '' });
const eSpazio = e => !!e && (e.name === 'QuotaExceededError' || e.code === 22 || /quota|space|spazio/i.test(e.message || ''));

// ---------- la base ----------
function apriBase(idb, nome, attesa = 5000) {
  return new Promise((ok, ko) => {
    let r, finito = false;
    const fine = (f, v) => { if (!finito) { finito = true; clearTimeout(t); f(v); } };
    // su iOS l'apertura a volte non risponde mai: dopo l'attesa si dice che non c'è
    const t = setTimeout(() => fine(ko, new DOMException('la base non risponde', 'TimeoutError')), attesa);
    try { r = idb.open(nome, VERSIONE_BASE); } catch (e) { fine(ko, e); return; }
    r.onupgradeneeded = () => { const db = r.result; for (const s of [FOTO, MINI, INDICE]) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s); };
    r.onsuccess = () => {
      const db = r.result;
      db.onversionchange = () => db.close();   // un'altra scheda aggiorna la base: non la si blocca
      if (finito) { db.close(); return; }
      fine(ok, db);
    };
    r.onerror = () => fine(ko, r.error);
  });
}

// ---------- ridurre: tela, JPEG ----------
async function decodifica(blob) {
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  try { await img.decode(); } catch (e) { URL.revokeObjectURL(url); throw e; }
  return { img, url };
}
/** Disegna src con il lato lungo al massimo `lato` (mai ingrandita). L'immagine decodificata dal browser è già
 *  girata secondo l'orientamento della foto (EXIF), quindi qui non si gira nulla. */
function disegna(src, lato) {
  const w0 = src.naturalWidth || src.width, h0 = src.naturalHeight || src.height;
  const k = Math.min(1, lato / Math.max(w0, h0));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k));
  const g = c.getContext('2d', { alpha: false });
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);   // un PNG trasparente non diventa nero
  g.drawImage(src, 0, 0, c.width, c.height);
  return c;
}
const inJpeg = (c, qualita) => new Promise(ok => { try { c.toBlob(b => ok(b), TIPO, qualita); } catch { ok(null); } });
/** Safari tiene la memoria di una tela finché non la si azzera: dopo l'uso si azzera sempre. */
const libera = c => { if (c) { c.width = 0; c.height = 0; } };

/** File → { byte, mini, larghezza, altezza } già in JPEG, oppure un esito di errore. */
async function riduci(file, { lato = 1600, qualita = 0.8, miniatura = 240 } = {}) {
  let dec;
  try { dec = await decodifica(file); } catch (e) { return esito('formato', e); }
  let grande = null, piccola = null;
  try {
    grande = disegna(dec.img, lato);
    const blob = await inJpeg(grande, qualita);
    piccola = disegna(grande, miniatura);   // dalla foto ridotta, non dall'originale: costa poco e non rilegge niente
    const blobMini = await inJpeg(piccola, qualita);
    if (!blob || !blobMini || !blob.size || !blobMini.size) return esito('memoria');
    const [byte, mini] = await Promise.all([blob.arrayBuffer(), blobMini.arrayBuffer()]);
    return { ok: true, byte, mini, larghezza: grande.width, altezza: grande.height };
  } catch (e) {
    return esito('memoria', e);
  } finally {
    libera(grande); libera(piccola); URL.revokeObjectURL(dec.url); dec.img.src = '';
  }
}

class Deposito {
  #idb; #nome; #db = null; #coda = Promise.resolve();
  constructor(idb, nome) { this.#idb = idb; this.#nome = nome; this.disponibile = false; this.errore = ''; }
  get nome() { return this.#nome; }

  async apri() {
    if (!this.#idb || typeof this.#idb.open !== 'function' || !this.#nome) { this.errore = MESSAGGI.deposito; return this; }
    for (let i = 0; i < 2 && !this.#db; i++) {
      try { this.#db = await apriBase(this.#idb, this.#nome); } catch (e) { this.dettaglio = `${e.name}: ${e.message}`; }
    }
    this.disponibile = !!this.#db;
    this.errore = this.disponibile ? '' : MESSAGGI.deposito;
    return this;
  }
  chiudi() { try { this.#db?.close(); } catch {} this.#db = null; }

  /** Una transazione: `lavoro(tx)` mette le richieste e può restituire una funzione che legge i risultati a lavoro
   *  finito. Se la connessione è caduta (succede su iOS dopo il secondo piano) la si riapre e si riprova una volta. */
  async #transazione(depositi, modo, lavoro) {
    for (let tentativo = 0; ; tentativo++) {
      try {
        if (!this.#db) this.#db = await apriBase(this.#idb, this.#nome);
        const tx = this.#db.transaction(depositi, modo, modo === 'readwrite' ? { durability: 'strict' } : undefined);
        return await new Promise((ok, ko) => {
          let leggi;
          try { leggi = lavoro(tx); } catch (e) { try { tx.abort(); } catch {} ko(e); return; }
          tx.oncomplete = () => ok(typeof leggi === 'function' ? leggi() : undefined);
          tx.onabort = () => ko(tx.error || new DOMException('transazione interrotta', 'AbortError'));
        });
      } catch (e) {
        const caduta = e && (e.name === 'InvalidStateError' || e.name === 'UnknownError' || e.name === 'TimeoutError');
        if (!caduta || tentativo > 0) throw e;
        this.chiudi();
      }
    }
  }
  /** Le scritture e le riduzioni passano una alla volta: dieci foto scelte insieme non decodificano dieci originali insieme. */
  #inCoda(fn) {
    const p = this.#coda.then(fn, fn);
    this.#coda = p.catch(() => {});
    return p;
  }
  async #prendi(deposito, id) {
    if (!this.disponibile || !id) return null;
    try { return (await this.#transazione([deposito], 'readonly', tx => { const r = tx.objectStore(deposito).get(id); return () => r.result; })) ?? null; }
    catch { return null; }
  }

  /** Scrive foto, miniatura e misure in una transazione sola (o tutto o niente), poi rilegge e confronta. */
  async #scrivi(id, r, voce) {
    try {
      await this.#transazione([FOTO, MINI, INDICE], 'readwrite', tx => {
        tx.objectStore(FOTO).put({ byte: r.byte, tipo: TIPO }, id);
        tx.objectStore(MINI).put({ byte: r.mini, tipo: TIPO }, id);
        tx.objectStore(INDICE).put(voce, id);
      });
    } catch (e) { return esito(eSpazio(e) ? 'spazio' : 'scrittura', e); }
    let letto;
    try {
      letto = await this.#transazione([FOTO, MINI, INDICE], 'readonly', tx => {
        const f = tx.objectStore(FOTO).get(id), m = tx.objectStore(MINI).get(id), i = tx.objectStore(INDICE).get(id);
        return () => ({ f: f.result, m: m.result, i: i.result });
      });
    } catch (e) { letto = null; }
    const uguale = letto && letto.f && letto.m && letto.i && letto.f.byte && letto.f.byte.byteLength === voce.byte
      && letto.m.byte && letto.m.byte.byteLength === voce.mini && crc32(new Uint8Array(letto.f.byte)) === voce.crc;
    if (!uguale) { await this.#togliOra(id).catch(() => {}); return esito('verifica'); }
    return { ok: true };
  }

  /** File (o Blob) → { ok: true, scheda } | { ok: false, motivo, errore, dettaglio }.
   *  opzioni: { lato, qualita, miniatura } (di base CONFIG.foto, da passare), adesso, nome (il nome da scrivere nella
   *  scheda: di base quello del file; '' per una foto scattata dalla pagina).
   *  La scheda ha i campi di fotoVuota() senza la didascalia: si passa così com'è a aggiungiFoto(s, scheda). */
  aggiungi(file, opzioni = {}) {
    return this.#inCoda(async () => {
      try {
        if (!this.disponibile) return esito('deposito');
        if (!file || typeof file.size !== 'number' || file.size === 0) return esito('formato');
        const r = await riduci(file, opzioni);
        if (!r.ok) return r;
        const id = uid(), ora = (opzioni.adesso || new Date()).toISOString();
        const nome = opzioni.nome ?? file.name ?? '';
        const voce = { id, nome, ora, larghezza: r.larghezza, altezza: r.altezza, byte: r.byte.byteLength, mini: r.mini.byteLength, crc: crc32(new Uint8Array(r.byte)), alleggerita: null };
        const s = await this.#scrivi(id, r, voce);
        if (!s.ok) return s;
        return { ok: true, scheda: { id, nome, ora, larghezza: voce.larghezza, altezza: voce.altezza, byte: voce.byte } };
      } catch (e) { return esito('scrittura', e); }
    });
  }

  /** Rimette una foto già ridotta (per esempio da uno zip esportato) sotto il suo id, senza ridurla di nuovo:
   *  rifà solo la miniatura. Stesso esito di aggiungi; la scheda nei dati c'è già. */
  rimetti(id, blob, opzioni = {}) {
    return this.#inCoda(async () => {
      try {
        if (!this.disponibile) return esito('deposito');
        if (!id || !blob || !blob.size) return esito('formato');
        let dec;
        try { dec = await decodifica(blob); } catch (e) { return esito('formato', e); }
        let piccola = null, r;
        try {
          piccola = disegna(dec.img, opzioni.miniatura || 240);
          const blobMini = await inJpeg(piccola, opzioni.qualita || 0.8);
          if (!blobMini) return esito('memoria');
          r = { byte: await blob.arrayBuffer(), mini: await blobMini.arrayBuffer(), larghezza: dec.img.naturalWidth, altezza: dec.img.naturalHeight };
        } catch (e) { return esito('memoria', e); }
        finally { libera(piccola); URL.revokeObjectURL(dec.url); dec.img.src = ''; }
        const voce = { id, nome: opzioni.nome ?? '', ora: (opzioni.adesso || new Date()).toISOString(), larghezza: r.larghezza, altezza: r.altezza, byte: r.byte.byteLength, mini: r.mini.byteLength, crc: crc32(new Uint8Array(r.byte)), alleggerita: null };
        const s = await this.#scrivi(id, r, voce);
        return s.ok ? { ok: true, scheda: { id, larghezza: voce.larghezza, altezza: voce.altezza, byte: voce.byte } } : s;
      } catch (e) { return esito('scrittura', e); }
    });
  }

  /** id → Blob della foto ridotta, o null se non c'è (tolta, alleggerita, mai arrivata, deposito assente). */
  async leggi(id) { const v = await this.#prendi(FOTO, id); return v && v.byte ? new Blob([v.byte], { type: v.tipo || TIPO }) : null; }
  /** id → Blob della miniatura (lato lungo CONFIG.foto.miniatura), o null. Non legge la foto intera. */
  async miniatura(id) { const v = await this.#prendi(MINI, id); return v && v.byte ? new Blob([v.byte], { type: v.tipo || TIPO }) : null; }
  /** id → { id, nome, ora, larghezza, altezza, byte, mini, crc, alleggerita } o null. alleggerita: ora ISO in cui
   *  la foto intera è stata tolta tenendo la miniatura, altrimenti null. */
  async info(id) { return this.#prendi(INDICE, id); }
  /** Tutte le voci dell'indice (piccole: niente foto dentro). Per trovare le foto senza scheda e viceversa. */
  async elenco() {
    if (!this.disponibile) return [];
    try { return await this.#transazione([INDICE], 'readonly', tx => { const r = tx.objectStore(INDICE).getAll(); return () => r.result || []; }); }
    catch { return []; }
  }
  /** Byte occupati da foto e miniature (dall'indice, senza leggere le foto). */
  async peso() { return (await this.elenco()).reduce((a, v) => a + (v.alleggerita ? 0 : v.byte || 0) + (v.mini || 0), 0); }

  async #togliOra(id, soloFoto = false, adesso = new Date()) {
    return this.#transazione([FOTO, MINI, INDICE], 'readwrite', tx => {
      const r = tx.objectStore(INDICE).get(id);
      r.onsuccess = () => {
        const v = r.result;
        tx.objectStore(FOTO).delete(id);
        if (soloFoto && v) tx.objectStore(INDICE).put({ ...v, alleggerita: v.alleggerita || adesso.toISOString() }, id);
        else { tx.objectStore(MINI).delete(id); tx.objectStore(INDICE).delete(id); }
      };
      return () => {
        const v = r.result;
        if (!v) return 0;
        return soloFoto ? (v.alleggerita ? 0 : v.byte || 0) : (v.alleggerita ? 0 : v.byte || 0) + (v.mini || 0);
      };
    });
  }
  /** Toglie foto, miniatura e misure: { ok: true, liberati } | { ok: false, motivo, errore }.
   *  Con { soloFoto: true } ("alleggerisci") toglie solo la foto intera e tiene miniatura e misure, segnate come alleggerite.
   *  La scheda nei dati la toglie chi chiama. Un id che non c'è: ok, liberati 0. */
  togli(id, { soloFoto = false, adesso = new Date() } = {}) {
    return this.#inCoda(async () => {
      if (!this.disponibile) return esito('deposito');
      try { return { ok: true, liberati: await this.#togliOra(id, soloFoto, adesso) }; }
      catch (e) { return esito('scrittura', e); }
    });
  }
}

/** Apre (o crea) il deposito delle foto. Non lancia mai: se il browser non lo dà, il deposito torna con
 *  disponibile = false ed errore in chiaro, e ogni scrittura risponde { ok: false, motivo: 'deposito' }.
 *  idb: di solito window.indexedDB. nome: il nome della base, da dove lo tiene l'ossatura (un posto solo). */
export async function apriFoto(idb, nome) { return new Deposito(idb, nome).apri(); }

/** Spazio usato e disponibile per tutta l'origine, in byte: { usato, quota } o null se il browser non lo dice.
 *  È un segnale: su iOS il limite vero è lo spazio libero del telefono. */
export async function stimaSpazio(nav = globalThis.navigator) {
  try { const s = await nav.storage.estimate(); return { usato: s.usage ?? null, quota: s.quota ?? null }; } catch { return null; }
}
