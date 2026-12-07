// Dati camera: le otto sezioni del setup, in un posto solo. Nome, icona, colore, aiuto e riassunto in una riga.
// Il colore sta in stile.css (variabile --<chiave>, classe .s-<chiave>); qui solo il nome della classe.
// Provvisori: nomi, icone, colori, e cosa conta come "vuota".
import { CONFIG } from './config.js';
import { nomeClip } from './dati.js';

const unisci = parti => parti.filter(p => p != null && String(p).trim() !== '').join(' · ');
const conUnita = (v, u) => (String(v ?? '').trim() ? `${String(v).trim()} ${u}` : '');
const pieno = v => String(v ?? '').trim() !== '';
/** Le parti unite con " · ". Con max (caratteri, per la piastrella stretta della plancia): le prime parti che ci stanno
 *  e "+N" per le altre ("Carrello +1"), mai un pezzo tagliato a metà. Senza max è come unisci. */
function corto(parti, max = Infinity) {
  const p = parti.filter(pieno).map(x => String(x).trim());
  const tutto = p.join(' · ');
  if (tutto.length <= max || p.length < 2) return tutto;
  for (let k = p.length - 1; k >= 1; k--) { const t = p.slice(0, k).join(' · ') + ' +' + (p.length - k); if (t.length <= max) return t; }
  return p[0] + ' +' + (p.length - 1);
}

/** "↓ 5°", "↑ 3°", "in bolla", oppure "" se manca. */
export function inclinazioneBreve(inc) {
  const v = inc || {};
  if (v.verso === 'bolla') return 'in bolla';
  if (!pieno(v.gradi)) return '';
  const g = String(v.gradi).trim().replace(/^[-+]/, '');
  return (v.verso === 'giu' ? '↓ ' : v.verso === 'su' ? '↑ ' : '') + g + '°';
}

export const SEZIONI = [
  {
    chiave: 'scena', nome: 'Scena e clip', icona: 'ciak',
    campi: ['scena', 'scenaDescrizione', 'inquadratura', 'rullo', 'clipDa', 'clipA'],
    aiuto: 'La scena e l\'inquadratura del ciak, e il nome della clip sulla macchina (rullo più clip, per esempio A001C012).',
    riassunto: s => unisci([s.scena, pieno(s.inquadratura) ? 'inq. ' + s.inquadratura : '', nomeClip(s.rullo, s.clipDa)]),
    vuota: s => !pieno(s.scena),
  },
  {
    chiave: 'lente', nome: 'Lente', icona: 'lente',
    campi: ['lente', 'filtri'],
    aiuto: 'La focale montata (mm) e i filtri davanti alla lente.',
    riassunto: s => unisci([conUnita(s.lente, 'mm'), ...(s.filtri || [])]),
    vuota: s => !pieno(s.lente),
  },
  {
    chiave: 'posizione', nome: 'Posizione', icona: 'posizione',
    campi: ['altezza', 'inclinazione', 'distanza'],
    aiuto: 'Dove sta la camera: altezza da terra, inclinazione, distanza dal soggetto.',
    riassunto: s => unisci([conUnita(s.altezza, 'm'), inclinazioneBreve(s.inclinazione), conUnita(s.distanza, 'm')]),
    vuota: s => !pieno(s.altezza) && !pieno(s.distanza) && !(s.inclinazione && (s.inclinazione.verso || pieno(s.inclinazione.gradi))),
  },
  {
    chiave: 'movimento', nome: 'Movimento', icona: 'movimento',
    campi: ['supporto', 'movimenti'],
    aiuto: 'Su cosa sta la camera e cosa fa durante il ciak.',
    riassunto: (s, g, max) => corto([s.supporto, ...(s.movimenti || [])], max),
    vuota: s => !pieno(s.supporto) && !(s.movimenti || []).length,
  },
  {
    chiave: 'macchina', nome: 'Macchina', icona: 'macchina',
    campi: ['resto'],
    aiuto: 'fps, otturatore, ISO, bianco, diaframma e fuoco: partono dai valori del giorno.',
    // con il giorno g: solo ciò che è diverso dai valori del giorno ("ISO 1600"), o "valori del giorno" se non cambia nulla
    riassunto: (s, g, max) => {
      const r = s.resto || {}, v = g && g.valori;
      const voci = [['fps', x => conUnita(x, 'fps')], ['otturatore', x => x], ['iso', x => conUnita(x, 'ISO')], ['bianco', x => conUnita(x, 'K')], ['diaframma', x => x], ['fuoco', x => conUnita(x, 'm')]];
      const tutte = corto(voci.map(([k, f]) => f(r[k])), max);
      if (!v) return tutte;
      const diverse = corto(voci.filter(([k]) => String(r[k] ?? '').trim() !== String(v[k] ?? '').trim()).map(([k, f]) => f(r[k])), max);
      if (diverse) return diverse;
      return Object.values(r).some(pieno) && voci.every(([k]) => String(r[k] ?? '').trim() === String(v[k] ?? '').trim()) ? (max < 17 ? 'del giorno' : 'valori del giorno') : tutte;
    },
    vuota: s => !Object.values(s.resto || {}).some(pieno),
  },
  {
    chiave: 'effetti', nome: 'Effetti', icona: 'effetti',
    campi: ['inPiu'],
    aiuto: 'Il materiale girato in più per gli effetti: clean plate, sfere e checker, HDRI, misure, foto.',
    riassunto: (s, g, max) => { const p = s.inPiu || {}; return corto(CONFIG.inPiu.filter(v => p[v.chiave]).map(v => (v.chiave === 'hdri' && pieno(p.hdriN) ? `${v.nome} ${p.hdriN}` : v.nome)), max); },
    vuota: s => !CONFIG.inPiu.some(v => (s.inPiu || {})[v.chiave]),
  },
  {
    chiave: 'witness', nome: 'Witness', icona: 'witness',
    campi: ['witness'],
    aiuto: 'Una seconda camera che riprende la scena da un altro punto, come riferimento per gli effetti.',
    riassunto: (s, g, max) => { const w = s.witness || {}; return w.accesa ? corto(['accesa', w.posizione, conUnita(w.lente, 'mm'), w.file], max) : 'spenta'; },
    vuota: () => false,   // spenta è una risposta, non un vuoto (provvisorio)
  },
  {
    chiave: 'foto', nome: 'Foto e note', icona: 'foto',
    campi: ['foto', 'note'],
    aiuto: 'Le foto del set e la nota per chi farà gli effetti.',
    riassunto: s => { const n = (s.foto || []).length; return unisci([n ? `${n} foto` : '', String(s.note || '').trim().split('\n')[0]]); },
    vuota: s => !(s.foto || []).length && !pieno(s.note),
  },
];

export const CHIAVI_SEZIONI = SEZIONI.map(x => x.chiave);
/** La sezione per chiave ("lente"), o undefined. */
export const sezione = chiave => SEZIONI.find(x => x.chiave === chiave);
/** La classe CSS che dà il colore: "s-lente". */
export const classe = chiave => 's-' + chiave;
/** true se i campi della sezione sono uguali a quelli del setup prima (per il segno "=": si calcola, non si salva). */
export function uguale(chiave, s, prec) {
  const x = sezione(chiave); if (!x || !s || !prec) return false;
  return x.campi.every(k => JSON.stringify(s[k] ?? null) === JSON.stringify(prec[k] ?? null));
}

/** Le parole di set, spiegate in una riga: un tocco sul nome. Vengono dalla legenda della scheda di carta. */
export const AIUTI = {
  setup: 'Un setup è una posizione di camera: lente, posizione, altezza o impostazioni nuove vogliono un setup nuovo. I ciak dello stesso setup stanno insieme.',
  scena: 'Le scene del giorno, caricate la sera prima in Giorno. Sono etichette: 17a, 82b.',
  inquadratura: 'Il numero o la lettera dell\'inquadratura, come sul ciak. + e − la fanno avanzare.',
  ciak: 'Ogni ripresa dello stesso setup. Il prossimo lo segni con + Ciak, in basso; tocca un ciak per segnarlo buono.',
  rullo: 'Il nome che la macchina dà a ogni carico di card (per esempio A001). Resta quello finché non lo cambi.',
  clip: 'Il nome sul display o sul ciak (per esempio C012): il nome intero è rullo più clip, A001C012. Avanza da solo a ogni ciak.',
  lente: 'Focale (mm) e, se serve, numero di serie; per uno zoom la focale letta sulla ghiera, inizio e fine se cambia nel ciak.',
  filtri: 'ND, diffusione, polarizzatore: la diffusione cambia il compositing.',
  corredo: 'Le lenti e i filtri che ci sono oggi sul set: diventano i tasti di Lente.',
  altezza: 'Da terra al centro della lente, con il metro laser o la rotella.',
  inclinazione: 'Inclinometro appoggiato a una superficie piana della camera, parallela alla lente. Su è verso l\'alto.',
  distanza: 'Dal segno del piano sensore (il cerchietto tagliato da una linea sul fianco della camera) al soggetto o al punto dell\'effetto.',
  supporto: 'Su cosa sta la camera.',
  movimento: 'Cosa fa la camera nel ciak; anche più di uno.',
  inPiu: 'Ciò che giri per gli effetti oltre al ciak: clean plate, sfere e checker, HDRI con il suo numero, misure o schizzo, foto.',
  cleanPlate: 'Il set vuoto, senza attori, con la stessa inquadratura e lo stesso movimento: serve agli effetti per togliere o sostituire.',
  sfere: 'La sfera grigia, quella a specchio e la scacchiera dei colori riprese in scena: dicono agli effetti com\'erano luce e colore.',
  hdri: 'Una foto a 360° della luce del set, con più esposizioni: serve agli effetti per illuminare ciò che aggiungono. Ha un numero di serie.',
  note: 'L\'effetto previsto; cosa è andato storto (marker coperto, luce cambiata, riflesso).',
  resto: 'fps, otturatore, ISO e bianco stanno già nei metadati della clip: qui partono dai valori del giorno, cambiali solo se sono diversi. Diaframma e fuoco li dice il 1° assistente.',
  witness: 'Una seconda camera che riprende la scena da un altro punto, come riferimento per gli effetti.',
  lut: 'La tabella di colore che dà alla clip il suo aspetto sul monitor (il look).',
};
