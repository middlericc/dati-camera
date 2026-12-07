// Dati camera: i dati in memoria e il salvataggio sul telefono. Un posto solo per leggerli e cambiarli; i luoghi ascoltano.
// Nessun nome di chiave qui: le chiavi sono CHIAVI in dati.js (tutte con lo stesso prefisso), e le due chiavi di servizio
// di questo file seguono lo stesso prefisso. Il registro delle uscite lo tiene uscite.js, la memoria dei file sw.js.
import * as D from './dati.js';
import { Uscite } from './uscite.js';

const PREFISSO = D.CHIAVI.dati.replace(/dati$/, '');   // "datiCamera." oggi: cambia con CHIAVI
const K_PROVA = PREFISSO + 'prova', K_PERSISTENZA = PREFISSO + 'persistenza';

function memoriaFinta() { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; }
function depositoLocale() { try { const s = window.localStorage; s.setItem(K_PROVA, '1'); s.removeItem(K_PROVA); return s; } catch { return null; } }
const leggi = (st, k) => { try { return st.getItem(k); } catch { return null; } };

/** Apre i dati: li carica dal telefono e restituisce lo stato, l'unico oggetto che i luoghi usano.
 *  opzioni: { storage (di base localStorage), adesso () → Date, ganci (true: window.datiCamera) }. */
export function apri({ storage, adesso = () => new Date(), ganci = true } = {}) {
  const locale = storage || depositoLocale();
  const deposito = locale || memoriaFinta();
  const esempio = leggi(deposito, D.CHIAVI.modo) === 'esempio';
  const archivio = new D.Archivio(deposito, esempio);
  const uscite = new Uscite(deposito, esempio);
  let dati, timer = null, persistenza = false;
  let esito = { ok: true, quando: null, errore: null, conflitto: false };
  const avvisi = [];   // { tipo: 'avviso' | 'errore', testo }: restano finché la pagina è aperta
  const ascoltatori = new Set();

  function carica() {
    const r = archivio.carica();
    dati = r.dati;
    return r;
  }
  const primo = carica();
  if (primo.avviso) avvisi.push({ tipo: archivio.solaLettura ? 'avviso' : 'errore', testo: primo.avviso });
  if (!locale) avvisi.push({ tipo: 'errore', testo: 'Qui i dati non restano: questo browser non lascia salvare sul telefono. Esporta tutto prima di chiudere la pagina.' });

  function avvisa(motivo) {
    const ev = { motivo, dati, esito: { ...esito }, inAttesa: !!timer };
    for (const f of ascoltatori) { try { f(ev); } catch (e) { console.error(e); } }
  }
  function scrivi() {
    clearTimeout(timer); timer = null;
    const r = archivio.salva(dati, adesso());
    if (r.ok) { esito = { ok: true, quando: adesso(), errore: null, conflitto: false }; chiediPersistenza(); }
    else if (r.conflitto) { carica(); esito = { ok: true, quando: esito.quando, errore: r.errore, conflitto: true }; }
    else esito = { ok: false, quando: esito.quando, errore: r.errore, conflitto: false };
    return r;
  }
  function chiediPersistenza() {
    if (persistenza || !locale) return; persistenza = true;
    try {
      if (navigator.storage && navigator.storage.persist && leggi(deposito, K_PERSISTENZA) !== 'chiesta')
        navigator.storage.persist().then(() => { try { deposito.setItem(K_PERSISTENZA, 'chiesta'); } catch {} }).catch(() => {});
    } catch {}
  }
  const salvaSeInAttesa = () => { if (timer) { scrivi(); avvisa('salvataggio'); } };
  addEventListener('pagehide', salvaSeInAttesa);
  document.addEventListener('visibilitychange', () => { if (document.hidden) salvaSeInAttesa(); });
  // un'altra scheda ha scritto: si ricarica (in memoria non c'è nulla di più nuovo di ciò che è salvato, se non un testo in attesa)
  addEventListener('storage', e => { if (e.key === archivio.kDati && !timer) { carica(); avvisa('altra-scheda'); } });

  const api = {
    /** I dati in memoria. Si leggono da qui; si cambiano solo dentro cambia(). */
    get dati() { return dati; },
    get esempio() { return esempio; },
    get solaLettura() { return archivio.solaLettura; },
    archivio, deposito, uscite,
    /** Il giorno attivo, o null. */
    giorno: () => D.giornoAttivo(dati),
    /** Il setup con questo id e il suo giorno: { setup, giorno } o null. */
    trova(id) { for (const g of dati.giorni) { const s = g.setup.find(x => x.id === id); if (s) return { setup: s, giorno: g }; } return null; },
    /** Cambia i dati: fn(dati) li modifica sul posto. Poi salva (subito, o dopo 0,4 s con presto: true, per i testi) e avvisa chi ascolta.
     *  motivo: una parola che i luoghi possono usare per ridisegnare solo ciò che cambia. Restituisce ciò che restituisce fn. */
    cambia(fn, { presto = false, motivo = 'cambio' } = {}) {
      const r = fn(dati);
      if (presto) { clearTimeout(timer); timer = setTimeout(() => { scrivi(); avvisa('salvataggio'); }, 400); }
      else scrivi();
      avvisa(esito.conflitto ? 'ricaricato' : motivo);
      return r;
    },
    /** fn({ motivo, dati, esito, inAttesa }) a ogni cambio e salvataggio. Restituisce la funzione che smette di ascoltare. */
    ascolta(fn) { ascoltatori.add(fn); return () => ascoltatori.delete(fn); },
    /** Salva adesso (il tasto "Riprova" della striscia rossa). Restituisce { ok, errore }. */
    salva() { const r = scrivi(); avvisa('salvataggio'); return r; },
    /** L'ultimo salvataggio: { ok, quando, errore, conflitto }. */
    esito: () => ({ ...esito }),
    inAttesa: () => !!timer,
    /** Gli avvisi dell'apertura (dati illeggibili, niente salvataggio sul telefono…): [{ tipo, testo }]. */
    avvisi: () => avvisi.slice(),
    /** Cosa non è ancora uscito dal telefono: { setup, foto, perGiorno } (uscite.js). */
    daFare: () => uscite.daFare(dati),
    /** Lo stato in testo e numeri, dalla stessa fonte per chi guarda e per le prove. */
    async descrivi() {
      const sw = await statoSw();
      let caratteri = 0;
      for (const k of Object.values(D.CHIAVI)) caratteri += (leggi(deposito, k) || '').length;
      let protetti = null;
      try { if (navigator.storage && navigator.storage.persisted) protetti = await navigator.storage.persisted(); } catch {}
      const fare = api.daFare();
      return {
        versione: D.VERSIONE, versioneFile: sw ? sw.versione : null,
        setup: dati.giorni.reduce((a, g) => a + g.setup.length, 0), giorni: dati.giorni.length, cestino: dati.cestino.length,
        salvatoAlle: dati.salvatoIl ? new Date(dati.salvatoIl).toLocaleTimeString('it-IT') : null, salvataggioOk: esito.ok, errore: esito.errore,
        prontaSenzaRete: !!(sw && sw.pronti === sw.totali), fileInMemoria: sw ? `${sw.pronti} su ${sw.totali}` : 'nessuno',
        spazioMB: Math.round(caratteri / 1e4) / 100, protetti, esempio, salvaSulTelefono: !!locale, solaLettura: archivio.solaLettura,
        daFare: { setup: fare.setup, foto: fare.foto },
      };
    },
  };
  if (ganci) window.datiCamera = { dati: () => D.copia(dati), stato: () => api.descrivi(), rigaStato, versione: D.VERSIONE };
  return api;
}

/** Una riga sola dello stato (per Dati e per le prove). */
export function rigaStato(o) {
  return `Versione ${o.versione} · ${o.setup} setup · salvato alle ${o.salvatoAlle || '—'} · pronta senza rete: ${o.prontaSenzaRete ? 'sì' : 'no'}`;
}

/** Chiede al service worker quanti file ha in memoria: { versione, pronti, totali } o null. */
export function statoSw() {
  if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller) return Promise.resolve(null);
  return new Promise(ok => {
    const ch = new MessageChannel();
    const t = setTimeout(() => ok(null), 1500);
    ch.port1.onmessage = e => { clearTimeout(t); ok(e.data); };
    try { navigator.serviceWorker.controller.postMessage({ tipo: 'stato' }, [ch.port2]); } catch { clearTimeout(t); ok(null); }
  });
}
