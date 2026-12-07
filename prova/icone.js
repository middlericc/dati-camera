// Dati camera: le icone, in un posto solo. SVG 24x24 a tratto 2, colore dal testo (currentColor).
// Niente librerie e niente rete. Per aggiungerne una: una riga in ICONE, il disegno dentro viewBox 0 0 24 24.
const NS = 'http://www.w3.org/2000/svg';

export const ICONE = {
  // sezioni
  ciak: '<path d="M3 10h18v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M3 10l.6-3.6L20 3.5l.6 3.4L3 10z"/><path d="M8 5.8l2 3M13.5 4.8l2 3"/>',
  lente: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><path d="M12 3.5v2"/>',
  posizione: '<path d="M4 20h16"/><path d="M4 20L17 5"/><path d="M11 20a7 7 0 0 0-2.4-5.3"/>',
  movimento: '<path d="M12 3v18M3 12h18"/><path d="M9.5 5.5L12 3l2.5 2.5M9.5 18.5L12 21l2.5-2.5M5.5 9.5L3 12l2.5 2.5M18.5 9.5L21 12l-2.5 2.5"/>',
  macchina: '<circle cx="12" cy="12" r="8.5"/><path d="M12 12l4-4"/><path d="M12 3.5v2M3.5 12h2M18.5 12h2"/>',
  effetti: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12c2.8 3.2 14.2 3.2 17 0"/><path d="M12 3.5c3.2 2.8 3.2 14.2 0 17"/>',
  witness: '<path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  foto: '<path d="M4 8h3l1.5-2.5h7L17 8h3a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
  // oggetti
  filtro: '<circle cx="12" cy="12" r="8.5"/><path d="M6 18L18 6M5 13.5L13.5 5M10.5 19L19 10.5"/>',
  libreria: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 16.5l4.5-4.5 4 4 3-3 5.5 5"/>',
  nota: '<path d="M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19z"/><path d="M13.5 7l3.5 3.5"/>',
  cestino: '<path d="M4 7h16M9.5 7V4.5h5V7M6 7l1 12.5a1 1 0 0 0 1 .9h8a1 1 0 0 0 1-.9L18 7"/><path d="M10 11v5.5M14 11v5.5"/>',
  // luoghi
  oggi: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.5M4 12h.5M4 18h.5"/>',
  giorno: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  dati: '<path d="M12 15V3.5M7.5 8L12 3.5 16.5 8"/><path d="M5 12.5V19a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6.5"/>',
  // gesti
  indietro: '<path d="M15 5l-7 7 7 7"/>',
  avanti: '<path d="M9 5l7 7-7 7"/>',
  giu: '<path d="M5 9l7 7 7-7"/>',
  su: '<path d="M5 15l7-7 7 7"/>',
  piu: '<path d="M12 5v14M5 12h14"/>',
  meno: '<path d="M5 12h14"/>',
  chiudi: '<path d="M6 6l12 12M18 6L6 18"/>',
  cancella: '<path d="M9 5h10a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6-7z"/><path d="M11.5 9.5l5 5M16.5 9.5l-5 5"/>',
  puntini: '<path d="M5 12h.5M12 12h.5M19 12h.5" stroke-width="3"/>',
  riprova: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4v4h4"/>',
  // stati
  spunta: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  avviso: '<path d="M12 4l9 16H3z"/><path d="M12 10v4.5M12 17.2v.3"/>',
  errore: '<circle cx="12" cy="12" r="8.5"/><path d="M9 9l6 6M15 9l-6 6"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.3"/>',
};

/** L'icona come elemento SVG, pronta da mettere in un tasto. `classe` si aggiunge a "i". Un nome che non c'è dà un quadrato vuoto e un avviso in console. */
export function icona(nome, classe = '') {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', ('i ' + classe).trim());
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  if (!(nome in ICONE)) { console.warn('icona che non c\'è: ' + nome); svg.innerHTML = '<rect x="4" y="4" width="16" height="16" rx="3"/>'; }
  else svg.innerHTML = ICONE[nome];
  return svg;
}

export const nomiIcone = () => Object.keys(ICONE);
