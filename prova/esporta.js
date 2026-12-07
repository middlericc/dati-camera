// Dati camera: il pacchetto del giorno e la sua consegna. Nessuna interfaccia qui.
// pacchetto: uno zip con CSV, PDF, copia completa dei dati e le foto del giorno con i nomi di nomeFoto.
// consegna: foglio di condivisione, poi scaricamento, poi testo copiato; restituisce sempre come è andata,
// e solo "condiviso" vuol dire uscito senza bisogno di conferma (ESITI).

import * as D from './dati.js';
import { pdfGiorno } from './pdf.js';
import { creaZip } from './zip.js';

/** Nome dello zip del giorno: dati-camera_G03_2026-12-09.zip (stessa forma del CSV). */
export const nomePacchetto = g => D.nomeCsv(g).replace(/\.csv$/, '.zip');

/** Il testo che accompagna nello zip le foto che non ci sono: chi lo apre sa perché mancano. */
function testoNonIncluse(mancanti, alleggerite) {
  const r = ['Foto elencate nel CSV ma non in questa cartella.', ''];
  if (alleggerite.length) r.push('Già uscite in un\'esportazione precedente e poi tolte dal telefono ("alleggerisci"):', ...alleggerite.map(f => '  ' + f.nome), '');
  if (mancanti.length) r.push('Non trovate nel telefono (deposito svuotato, dati ripristinati da una copia senza foto, o foto illeggibile):', ...mancanti.map(f => '  ' + f.nome), '');
  return r.join('\r\n');
}

/** Il pacchetto di un giorno.
 *  dati: i dati in memoria; giorno: l'oggetto giorno o il suo id; deposito: quello di apriFoto (o null: niente foto).
 *  → { ok: true, nome, tipo, blob, byte, foto, mancanti, alleggerite, istantanea, giornoId }
 *  | { ok: false, errore }. Non lancia mai.
 *  istantanea è la copia dei dati da cui è nato il pacchetto: è quella da passare a uscite.segna dopo una consegna
 *  riuscita (non i dati in memoria, che nel frattempo possono essere cambiati). mancanti e alleggerite:
 *  [{ setup, nome, id }] delle foto in scheda che nello zip non ci sono; se ce ne sono, lo zip porta foto/NON-INCLUSE.txt. */
export async function pacchetto(dati, giorno, deposito, adesso = new Date()) {
  let istantanea;
  try { istantanea = D.copia(dati); } catch (e) { return { ok: false, errore: 'I dati non si possono copiare per l\'esportazione: ' + (e.message || e) }; }
  const giornoId = typeof giorno === 'string' ? giorno : giorno && giorno.id;
  const g = istantanea.giorni.find(x => x.id === giornoId);
  if (!g) return { ok: false, errore: 'Il giorno da esportare non c\'è nei dati.' };
  try {
    const file = [
      { nome: D.nomeCsv(g), dati: D.csvGiorno(g) },
      { nome: D.nomePdf(g), dati: pdfGiorno(g, { adesso }) },
      { nome: D.nomeCopia(adesso), dati: D.copiaCompleta(istantanea, adesso) },
    ];
    const mancanti = [], alleggerite = [];
    let foto = 0;
    for (const s of [...g.setup].sort((a, b) => a.n - b.n)) {
      const schede = Array.isArray(s.foto) ? s.foto : [];
      for (let i = 0; i < schede.length; i++) {
        if (!D.viva(schede[i])) continue;   // segnata come tolta: non esce (e uscite.segna non la segna)
        const f = schede[i], nome = D.nomeFoto(g, s, i);
        // una foto alla volta: lo zip ne tiene il Blob, i byte letti per il controllo si liberano subito (zip.js)
        const blob = deposito && f && f.id ? await deposito.leggi(f.id) : null;
        if (blob) { file.push({ nome: 'foto/' + nome, dati: blob }); foto++; continue; }
        const v = deposito && f && f.id && deposito.info ? await deposito.info(f.id) : null;
        (v && v.alleggerita ? alleggerite : mancanti).push({ setup: s.n, nome, id: f && f.id });
      }
    }
    if (mancanti.length || alleggerite.length) file.push({ nome: 'foto/NON-INCLUSE.txt', dati: '﻿' + testoNonIncluse(mancanti, alleggerite) });
    const blob = await creaZip(file, adesso);
    return { ok: true, nome: nomePacchetto(g), tipo: 'application/zip', blob, byte: blob.size, foto, mancanti, alleggerite, istantanea, giornoId };
  } catch (e) {
    return { ok: false, errore: 'Il pacchetto non si è potuto preparare: ' + (e && e.message || e) };
  }
}

/** Cosa vuol dire ogni esito di consegna. fatto: si può segnare come uscito senza chiedere (uscite.segna).
 *  conferma: il file è partito ma la pagina non sa se è arrivato: si segna solo dopo "L'ho salvato". */
export const ESITI = {
  condiviso: { fatto: true, conferma: false, frase: 'Consegnato al foglio di condivisione.' },
  scaricato: { fatto: false, conferma: true, frase: 'Scaricato: controlla che il file sia nei Download, poi tocca "L\'ho salvato".' },
  copiato: { fatto: false, conferma: true, frase: 'Testo copiato: incollalo dove ti serve, poi tocca "L\'ho salvato".' },
  annullato: { fatto: false, conferma: false, frase: 'Annullato: non è uscito niente dal telefono.' },
  fallito: { fatto: false, conferma: false, frase: 'Non è uscito niente: il telefono non ha permesso né la condivisione né lo scaricamento.' },
};

const eTesto = t => /^text\/|json|csv/i.test(t || '');
function fileDa({ nome, tipo, blob }) { try { return new File([blob], nome, { type: tipo || blob.type || 'application/octet-stream' }); } catch { return null; } }

/** Il foglio di condivisione accetta questo file? Per scegliere la parola sul tasto, prima di consegnare. */
export function puoCondividere(oggetto, ambiente = globalThis) {
  const nav = ambiente.navigator, file = oggetto && oggetto.blob ? fileDa(oggetto) : null;
  try { return !!(file && nav && nav.share && nav.canShare && nav.canShare({ files: [file] })); } catch { return false; }
}

const SCARICA_TIENI_MS = 5 * 60 * 1000;   // l'indirizzo del file resta valido 5 minuti: Safari lo legge quando si conferma lo scaricamento
function scarica(blob, nome, ambiente) {
  const doc = ambiente.document, U = ambiente.URL || globalThis.URL;
  if (!doc || !doc.createElement || !doc.body) return false;
  const a = doc.createElement('a');
  if (!('download' in a)) return false;
  const url = U.createObjectURL(blob);
  a.href = url; a.download = nome; a.rel = 'noopener'; a.style.display = 'none';
  doc.body.append(a); a.click(); a.remove();
  setTimeout(() => U.revokeObjectURL(url), SCARICA_TIENI_MS);
  return true;
}

/** Consegna un file e dice come è andata: 'condiviso' | 'scaricato' | 'copiato' | 'annullato' | 'fallito'.
 *  modo: 'auto' (condividi se si può, altrimenti scarica, altrimenti copia se è testo), oppure 'condividi',
 *  'scarica', 'copia' per un modo solo (i tasti di riserva "Scarica il file", "Copia il testo").
 *  Non lancia mai. "annullato" (il foglio chiuso senza scegliere) non scende agli altri modi.
 *  Va chiamata direttamente dal tocco, con il blob già pronto: il foglio di condivisione vuole un tocco recente, e
 *  prima di aprirlo qui non c'è nessuna attesa. ambiente: { navigator, document, URL } (di base la pagina; per le prove). */
export async function consegna({ nome, tipo, blob }, { modo = 'auto', ambiente = globalThis } = {}) {
  if (!blob) return 'fallito';
  const t = tipo || blob.type || 'application/octet-stream';
  const nav = ambiente.navigator;
  if (modo === 'auto' || modo === 'condividi') {
    const file = fileDa({ nome, tipo: t, blob });
    let si = false;
    try { si = !!(file && nav && nav.share && nav.canShare && nav.canShare({ files: [file] })); } catch {}
    if (si) {
      try { await nav.share({ files: [file], title: nome }); return 'condiviso'; }
      catch (e) { if (e && e.name === 'AbortError') return 'annullato'; }   // altri errori (tocco scaduto, tipo rifiutato): si scende
    }
    if (modo === 'condividi') return 'fallito';
  }
  if (modo === 'auto' || modo === 'scarica') {
    try { if (scarica(blob, nome, ambiente)) return 'scaricato'; } catch {}
    if (modo === 'scarica') return 'fallito';
  }
  if (modo === 'copia' || (modo === 'auto' && eTesto(t))) {
    try { await nav.clipboard.writeText((await blob.text()).replace(/^﻿/, '')); return 'copiato'; } catch {}
  }
  return 'fallito';
}
