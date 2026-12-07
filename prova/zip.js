// Dati camera: file zip scritti a mano, senza librerie. Nessuna interfaccia qui.
// creaZip: solo archiviazione, senza compressione (le foto JPEG sono già compresse), nomi in UTF-8.
// leggiZip: legge gli zip di creaZip e quelli compressi in modo normale (deflate), se il browser sa decomprimere.
// Entrambe asincrone: le foto arrivano come Blob, che si leggono solo con un'attesa.

// ---------- CRC-32, il controllo che ogni zip porta per ogni file ----------
const TABELLA = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
export function crc32(byte) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < byte.length; i++) c = TABELLA[(c ^ byte[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

const FIRMA_LOCALE = 0x04034b50, FIRMA_CENTRALE = 0x02014b50, FIRMA_FINE = 0x06054b50;
const UTF8 = 0x0800;   // bit 11: il nome è in UTF-8 (accenti)

async function inByte(dati) {
  if (dati instanceof Uint8Array) return dati;
  if (dati instanceof ArrayBuffer) return new Uint8Array(dati);
  if (ArrayBuffer.isView(dati)) return new Uint8Array(dati.buffer, dati.byteOffset, dati.byteLength);
  if (typeof dati === 'string') return new TextEncoder().encode(dati);
  if (dati && typeof dati.arrayBuffer === 'function') return new Uint8Array(await dati.arrayBuffer());
  throw new Error('contenuto non riconosciuto');
}
/** Ora e data nel formato degli zip (ora locale, al secondo pari). */
function oraZip(d) {
  const anno = Math.min(2107, Math.max(1980, d.getFullYear()));
  return { ora: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), data: ((anno - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() };
}
/** Il percorso dentro lo zip: barre in avanti, niente "." o ".." né barra iniziale. */
function percorso(nome) {
  const p = String(nome ?? '').replace(/\\/g, '/').split('/').filter(x => x && x !== '.' && x !== '..').join('/');
  return p || 'file';
}
/** Due file con lo stesso nome (anche solo per maiuscole: Windows non li distingue): il secondo diventa nome~2.ext. */
function unico(nome, visti) {
  let n = nome, k = 2;
  while (visti.has(n.toLowerCase())) {
    const m = /^(.*?)(\.[^./]*)?$/.exec(nome);
    n = `${m[1]}~${k++}${m[2] || ''}`;
  }
  visti.add(n.toLowerCase());
  return n;
}

/** [{ nome, dati }] → Promise<Blob> (application/zip). dati: testo, Uint8Array, ArrayBuffer o Blob.
 *  nome può avere cartelle ("foto/G03_S04_1.jpg"). Nomi doppi rinominati, mai un file perso. */
export async function creaZip(file, adesso = new Date()) {
  const { ora, data } = oraZip(adesso);
  const enc = new TextEncoder();
  const parti = [], centrale = [], visti = new Set();
  let posizione = 0;
  for (const f of file) {
    const nome = enc.encode(unico(percorso(f.nome), visti));
    const byte = await inByte(f.dati);
    const crc = crc32(byte), n = byte.length;
    const l = new DataView(new ArrayBuffer(30));
    l.setUint32(0, FIRMA_LOCALE, true); l.setUint16(4, 20, true); l.setUint16(6, UTF8, true); l.setUint16(8, 0, true);
    l.setUint16(10, ora, true); l.setUint16(12, data, true); l.setUint32(14, crc, true);
    l.setUint32(18, n, true); l.setUint32(22, n, true); l.setUint16(26, nome.length, true); l.setUint16(28, 0, true);
    // un Blob entra com'è: i byte letti per il controllo si possono liberare subito
    parti.push(l.buffer, nome, (typeof Blob !== 'undefined' && f.dati instanceof Blob) ? f.dati : byte);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, FIRMA_CENTRALE, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, UTF8, true);
    c.setUint16(10, 0, true); c.setUint16(12, ora, true); c.setUint16(14, data, true); c.setUint32(16, crc, true);
    c.setUint32(20, n, true); c.setUint32(24, n, true); c.setUint16(28, nome.length, true);
    // extra, commento, disco, attributi: zero
    c.setUint32(42, posizione, true);
    centrale.push(c.buffer, nome);
    posizione += 30 + nome.length + n;
    if (posizione > 0xFFFFFFFF) throw new Error('troppo grande per uno zip semplice (oltre 4 GB)');
  }
  if (file.length > 0xFFFF) throw new Error('troppi file per uno zip semplice (oltre 65535)');
  const dimCentrale = centrale.reduce((a, p) => a + p.byteLength, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, FIRMA_FINE, true); e.setUint16(8, file.length, true); e.setUint16(10, file.length, true);
  e.setUint32(12, dimCentrale, true); e.setUint32(16, posizione, true);
  return new Blob([...parti, ...centrale, e.buffer], { type: 'application/zip' });
}

async function decomprimi(byte) {
  if (typeof DecompressionStream === 'undefined') throw new Error('questo browser non sa decomprimere: serve uno zip senza compressione');
  const flusso = new Blob([byte]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(flusso).arrayBuffer());
}

/** ArrayBuffer (o Uint8Array) di uno zip → Promise<[{ nome, dati: Uint8Array }]>, nell'ordine dello zip.
 *  Un file che non si legge o non torna col suo controllo esce come { nome, dati: null, errore }: gli altri si leggono.
 *  Lancia solo se non è uno zip. Le cartelle vuote si saltano. I nomi sono quelli scritti nello zip, da non usare
 *  come percorsi senza controllarli. */
export async function leggiZip(buffer) {
  const b = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let fine = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 0xFFFF); i--) if (v.getUint32(i, true) === FIRMA_FINE) { fine = i; break; }
  if (fine < 0) throw new Error('non è un file zip');
  const quanti = v.getUint16(fine + 10, true), inizio = v.getUint32(fine + 16, true);
  if (quanti === 0xFFFF || inizio === 0xFFFFFFFF) throw new Error('zip troppo grande (zip64): non lo leggo');
  const utf8 = new TextDecoder('utf-8');
  const esito = [];
  let p = inizio;
  for (let k = 0; k < quanti; k++) {
    if (p + 46 > b.length || v.getUint32(p, true) !== FIRMA_CENTRALE) throw new Error('indice dello zip rovinato');
    const flag = v.getUint16(p + 8, true), metodo = v.getUint16(p + 10, true), crc = v.getUint32(p + 16, true);
    const compresso = v.getUint32(p + 20, true), intero = v.getUint32(p + 24, true);
    const ln = v.getUint16(p + 28, true), lx = v.getUint16(p + 30, true), lc = v.getUint16(p + 32, true), locale = v.getUint32(p + 42, true);
    const nome = utf8.decode(b.subarray(p + 46, p + 46 + ln));
    p += 46 + ln + lx + lc;
    if (nome.endsWith('/') && intero === 0) continue;
    try {
      if (flag & 1) throw new Error('cifrato');
      if (locale + 30 > b.length || v.getUint32(locale, true) !== FIRMA_LOCALE) throw new Error('intestazione rovinata');
      const da = locale + 30 + v.getUint16(locale + 26, true) + v.getUint16(locale + 28, true);
      if (da + compresso > b.length) throw new Error('file troncato');
      const grezzo = b.subarray(da, da + compresso);
      let dati;
      if (metodo === 0) dati = grezzo.slice();
      else if (metodo === 8) dati = await decomprimi(grezzo);
      else throw new Error(`compressione ${metodo} non letta`);
      if (dati.length !== intero || crc32(dati) !== crc) throw new Error('il controllo non coincide');
      esito.push({ nome, dati });
    } catch (e) {
      esito.push({ nome, dati: null, errore: e.message || String(e) });
    }
  }
  return esito;
}
