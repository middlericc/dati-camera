// Dati camera: cosa è già uscito dal telefono. Nessuna interfaccia qui.
// Per ogni setup esportato si tiene la sua impronta, per ogni foto il suo id, in una chiave a parte
// ("datiCamera.uscite"): i setup non portano campi in più, e il conto resta giusto anche se un setup
// è stato cambiato dalla prima versione della pagina, che questa chiave non la conosce.
import { CHIAVI } from './dati.js';

// ---------- impronta di un setup ----------
// Le chiavi in ordine alfabetico, a ogni livello: la stessa cosa scritta in un altro ordine dà la stessa impronta.
// I valori vuoti ('', null, false, [], {}) contano come assenti: un campo nuovo che arriva vuoto non cambia
// l'impronta dei setup già esportati. Qualsiasi valore pieno cambiato, anche dentro le foto, la cambia.
function canonico(v) {
  if (Array.isArray(v)) return v.length ? '[' + v.map(x => canonico(x) ?? 'null').join(',') + ']' : null;
  if (v && typeof v === 'object') {
    const parti = [];
    for (const k of Object.keys(v).sort()) {
      const c = canonico(v[k]);
      if (c != null) parti.push(JSON.stringify(k) + ':' + c);
    }
    return parti.length ? '{' + parti.join(',') + '}' : null;
  }
  if (v === '' || v == null || v === false || (typeof v === 'number' && !Number.isFinite(v))) return null;
  return JSON.stringify(v);
}
// 53 bit da due mescolamenti a 32 bit (lo schema noto come cyrb53): veloce, senza attese, uguale ovunque.
function mescola(t) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < t.length; i++) {
    const c = t.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}
/** Una stringa corta che cambia quando cambia qualcosa del setup. */
export function impronta(setup) { return mescola(canonico(setup) ?? '').toString(36); }

// ---------- registro delle uscite ----------
const STORICO_MAX = 200;
const registroVuoto = () => ({ setup: {}, foto: {}, storico: [] });

export class Uscite {
  /** storage: localStorage o uno uguale. Con esempio = true usa la chiave dei dati di esempio. */
  constructor(storage, esempio = false) {
    this.st = storage;
    this.k = esempio ? CHIAVI.esempioUscite : CHIAVI.uscite;
  }
  // Un registro che non si legge vale come vuoto: tutto risulta da esportare, che è il lato sicuro.
  #leggi() {
    try {
      const o = JSON.parse(this.st.getItem(this.k));
      if (o && typeof o === 'object' && o.setup && typeof o.setup === 'object' && o.foto && typeof o.foto === 'object' && Array.isArray(o.storico)) return o;
    } catch {}
    return registroVuoto();
  }
  /** Quanto non è ancora uscito: setup nuovi o cambiati dopo l'ultima esportazione, foto mai esportate.
   *  Solo i giorni, non il cestino. perGiorno: { [id del giorno]: { setup, foto } }, una voce per ogni giorno. */
  daFare(dati) {
    const u = this.#leggi();
    const esito = { setup: 0, foto: 0, perGiorno: {} };
    for (const g of dati.giorni || []) {
      const p = { setup: 0, foto: 0 };
      for (const s of g.setup || []) {
        if (u.setup[s.id] !== impronta(s)) p.setup++;
        for (const f of s.foto || []) if (!(f && f.eliminataIl) && !(f && f.id && u.foto[f.id])) p.foto++;   // una foto segnata come tolta non conta
      }
      esito.perGiorno[g.id] = p;
      esito.setup += p.setup; esito.foto += p.foto;
    }
    return esito;
  }
  /** Segna come uscito ciò che c'è nel giorno giornoId (null: in tutti i giorni), così com'è in "dati".
   *  Va chiamata con la stessa copia dei dati da cui è nato il pacchetto, non con quella cambiata dopo.
   *  Non lancia mai: restituisce { ok, setup, foto } oppure { ok: false, errore }. */
  segna(dati, giornoId = null, adesso = new Date()) {
    const giorni = (dati.giorni || []).filter(g => giornoId == null || g.id === giornoId);
    if (giornoId != null && !giorni.length) return { ok: false, errore: 'giorno non trovato' };
    const u = this.#leggi();
    let setup = 0, foto = 0;
    for (const g of giorni) for (const s of g.setup || []) {
      u.setup[s.id] = impronta(s); setup++;
      for (const f of s.foto || []) if (f && f.id && !f.eliminataIl) { u.foto[f.id] = 1; foto++; }   // come pacchetto: la tolta non è uscita (se torna con Annulla, resta da esportare)
    }
    const uno = giorni.length === 1 ? giorni[0] : null;
    u.storico.push({ il: adesso.toISOString(), giornoId: uno ? uno.id : null, giorno: uno ? uno.numero : null, data: uno ? uno.data : null, setup, foto });
    if (u.storico.length > STORICO_MAX) u.storico.splice(0, u.storico.length - STORICO_MAX);
    try {
      const testo = JSON.stringify(u);
      this.st.setItem(this.k, testo);
      if (this.st.getItem(this.k) !== testo) throw new Error('il registro riletto non coincide');
      return { ok: true, setup, foto };
    } catch (e) {
      const pieno = /quota/i.test(e.name + ' ' + e.message);
      return { ok: false, errore: pieno ? 'spazio del telefono per questa pagina pieno' : (e.message || String(e)) };
    }
  }
  /** Le esportazioni segnate, dalla più vecchia: [{ il, giornoId, giorno, data, setup, foto }] (al più 200). */
  storico() { return this.#leggi().storico.slice(); }
}
