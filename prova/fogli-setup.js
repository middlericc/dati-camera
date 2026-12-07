// Dati camera: i fogli (pannelli dal basso) delle otto sezioni di un setup, dove si scrive ciò che non sta sulla plancia.
// Contratto con la plancia (luogo-setup.js): esporta solo apriSezione e chiudiSezione. Scrive nei dati solo con stato.cambia.
// Ciò che si scrive sulla plancia (scena, inquadratura, clip, ciak) qui si vede e non si scrive, salvo i valori fuori elenco
// (scena fuori elenco, lente fuori corredo), che la plancia non ha. Lente e posizione si scrivono da tutte e due: lo stesso campo,
// attraverso stato, quindi la verità resta una (il conto dei tocchi del progetto passa dai fogli).
// Ogni controllo che scrive porta data-campo (il percorso nel setup) e data-tipo: le prove li cercano lì.
import { el, tasto, scelta, scelte, accendi, valore, campo, parola, salvato, tosta, foglio, tastierino } from './ui.js';
import { inclinazioneBreve } from './sezioni.js';
import { CONFIG } from './config.js';
import { postoFoto } from './foto-ui.js';
import { nomeClip, incrementa, prossimoHdri, oraBreve, pad } from './dati.js';

// ---------- piccoli attrezzi ----------
const pieno = v => v != null && String(v).trim() !== '';
const unisci = parti => parti.filter(pieno).join(' · ');
const leggi = (o, p) => p.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
function metti(o, p, v) { const k = p.split('.'), u = k.pop(); let x = o; for (const c of k) { if (!x[c] || typeof x[c] !== 'object') x[c] = {}; x = x[c]; } x[u] = v; }
function trovaIn(d, id) { for (const g of d.giorni) { const s = g.setup.find(x => x.id === id); if (s) return { s, g }; } return null; }
const marca = (nodo, percorso, tipo) => { nodo.dataset.campo = percorso; nodo.dataset.tipo = tipo; return nodo; };
const uguali = (x, y) => JSON.stringify(x ?? null) === JSON.stringify(y ?? null);
/** Il setup prima di questo nello stesso giorno (per il segno "=": si calcola, non si salva). */
function precedente(g, s) { let p = null; for (const x of g.setup) if ((x.n || 0) < (s.n || 0) && (!p || x.n > p.n)) p = x; return p; }
/** I valori già usati oggi per un campo, dal più recente: i tasti rapidi del tastierino (al massimo 4). */
function usatiOggi(g, s, percorso, aTesto, extra = []) {
  const v = [];
  for (const x of [...g.setup].sort((a, b) => (b.n || 0) - (a.n || 0))) { if (x.id === s.id) continue; const t = aTesto(leggi(x, percorso)); if (pieno(t) && !v.includes(t)) v.push(t); }
  for (const t of extra.map(String)) if (pieno(t) && !v.includes(t)) v.push(t);
  return v.slice(0, 4);
}
const testoClip = s => (s.clipDa == null ? 'Clip da prendere' : nomeClip(s.rullo, s.clipDa) + (s.clipA != null && s.clipA !== s.clipDa ? ' → C' + pad(s.clipA, 3) : ''));
const intestazione = (testo, aiuto) => el('div', { class: 'nome' }, aiuto ? parola(aiuto, testo) : el('span', { testo }));

// ---------- il foglio aperto ----------
let aperto = null;   // { stato, strato, id, sezione, onsezione, onchiudi, daCodice, smetti, rari, tastierino }
const altroAperto = {};   // sezione -> true: "Altro" resta aperto tornando alla sezione

/** Scrive nel setup del foglio, dentro stato.cambia: fn(setup, giorno, dati). Il setup si cerca ogni volta (i dati possono essere stati ricaricati). */
function scrivi(a, fn, { presto = false } = {}) {
  let trovato = false, r;
  a.stato.cambia(d => { const t = trovaIn(d, a.id); if (!t) return; trovato = true; r = fn(t.s, t.g, d); }, { presto, motivo: 'foglio' });
  if (!trovato) tosta('Questo setup non c\'è più: cestinato, o cambiato da un\'altra scheda.');
  segnaAltro(a);
  return trovato ? r : undefined;
}
const adesso = a => a.stato.trova(a.id);
const salvaSeInAttesa = a => { try { if (a.stato.inAttesa()) a.stato.salva(); } catch (e) { console.error(e); } };

// ---------- i controlli: ognuno scrive un campo e porta data-campo ----------
/** Un testo (tastiera di iOS): salvato 0,4 s dopo l'ultima lettera, e subito quando si lascia il campo. */
function campoTesto(a, { percorso, etichetta, segnaposto, area = false, valore: v, scrivi: fn, modo }) {
  const c = campo({ etichetta, valore: v ?? '', segnaposto, area, modo, oninput: x => scrivi(a, s => (fn ? fn(s, x) : metti(s, percorso, x)), { presto: true }) });
  c.querySelector('input, textarea').addEventListener('blur', () => salvaSeInAttesa(a));
  return marca(c, percorso, 'testo');
}

/** Un numero: il valore si tocca e apre il tastierino nostro. def: { percorso, etichetta, unita, decimali, cifre, aTesto, daTesto, mostra, rapidi, controlla, dopo } */
function campoNumero(a, def) {
  const aTesto = def.aTesto || (v => (pieno(v) ? String(v) : ''));
  const t = adesso(a); if (!t) return el('span');
  const { setup: s, giorno: g } = t, v = leggi(s, def.percorso), prec = precedente(g, s);
  const b = valore({ etichetta: def.etichetta, valore: def.mostra ? def.mostra(v, s) : aTesto(v), unita: def.unita, sezione: a.sezione,
    prima: !!prec && pieno(aTesto(v)) && uguali(leggi(prec, def.percorso), v), onclick: () => chiedi(a, def, b) });
  b.chiedi = () => chiedi(a, def, b);
  return marca(b, def.percorso, 'numero');
}
async function chiedi(a, def, b) {
  const aTesto = def.aTesto || (v => (pieno(v) ? String(v) : ''));
  const daTesto = def.daTesto || (x => x);
  const t = adesso(a); if (!t || a.tastierino) return;
  const { setup: s, giorno: g } = t;
  const dopo = typeof def.dopo === 'function' ? def.dopo(s) : def.dopo;
  a.tastierino = true;
  let r;
  try {
    r = await tastierino(aTesto(leggi(s, def.percorso)), { titolo: def.etichetta, sezione: a.sezione, unita: def.unita, decimali: def.decimali !== false, cifre: def.cifre || 6,
      rapidi: def.rapidi ? def.rapidi(g, s, a) : usatiOggi(g, s, def.percorso, aTesto), avanti: !!dopo });
  } finally { a.tastierino = false; }
  if (r == null) return;   // chiuso senza confermare: non cambia nulla
  const nuovo = daTesto(r);
  const t2 = adesso(a); if (!t2) { tosta('Questo setup non c\'è più.'); return; }
  const frase = def.controlla && def.controlla(t2.setup, nuovo);
  if (frase) { tosta(frase); return; }
  scrivi(a, x => metti(x, def.percorso, nuovo));
  if (b.isConnected) { const n = campoNumero(a, def); b.replaceWith(n); n.focus({ preventScroll: true }); b = n; }
  if (dopo && aperto === a) {   // "Avanti": il valore dopo, senza toccare
    const prossimo = a.strato.el.querySelector(`[data-campo="${dopo}"]`);
    if (prossimo && prossimo.chiedi && !prossimo.closest('[hidden]')) prossimo.chiedi();
  }
}

/** Una scelta sola; con togli, toccare di nuovo quella accesa la toglie (senza, non cambia nulla, come sulla plancia). Un valore fuori elenco resta visibile. */
function campoScelta(a, s, { percorso, valori, togli = true, larghe = true, dopo }) {
  const v = leggi(s, percorso);
  const g = scelte({ valori: pieno(v) && !valori.includes(v) ? [...valori, v] : valori, scelto: v, larghe, sezione: a.sezione, onscegli: val => {
    const ora = leggi(adesso(a)?.setup || {}, percorso);
    if (ora === val && !togli) return;
    const nuovo = ora === val ? '' : val;
    if (!nuovo) for (const x of g.querySelectorAll('.scelta[data-valore]')) accendi(x, false);
    scrivi(a, x => metti(x, percorso, nuovo));
    if (dopo) dopo(nuovo);
  } });
  return marca(g, percorso, 'scelta');
}
/** Più scelte insieme (spunta). I valori già scritti che non sono nell'elenco restano, in coda. */
function campoMultipla(a, s, { percorso, valori, larghe = true }) {
  const v = leggi(s, percorso) || [];
  const g = scelte({ valori: [...valori, ...v.filter(x => !valori.includes(x))], scelto: v, multipla: true, larghe, sezione: a.sezione,
    onscegli: (val, acceso, tutti) => scrivi(a, x => metti(x, percorso, tutti)) });
  return marca(g, percorso, 'multipla');
}

// Posizione come sulla plancia: "Avanti" porta al prossimo valore ancora vuoto; se sono tutti presi, "Fatto".
const POSIZIONE = ['altezza', 'inclinazione', 'distanza'];
const vuotoDopo = (s, k) => POSIZIONE.slice(POSIZIONE.indexOf(k) + 1).find(x => (x === 'inclinazione' ? !inclinazioneBreve(s.inclinazione) : !pieno(s[x]))) || null;
/** L'inclinazione: Su / In bolla / Giù sopra il tastierino, come sulla plancia; "In bolla" conferma subito (0°). Da 0 a 90 gradi. */
function campoInclinazione(a) {
  const t = adesso(a); if (!t) return el('span');
  const { setup: s, giorno: g } = t, prec = precedente(g, s), v = inclinazioneBreve(s.inclinazione);
  const b = valore({ etichetta: 'Inclin.', valore: v, sezione: a.sezione, prima: !!prec && pieno(v) && uguali(prec.inclinazione, s.inclinazione), onclick: () => b.chiedi() });
  b.chiedi = async () => {
    const t1 = adesso(a); if (!t1 || a.tastierino) return;
    const s1 = t1.setup, inc = s1.inclinazione || {}, dopo = vuotoDopo(s1, 'inclinazione');
    let verso = inc.verso || '';
    const sopra = marca(scelte({ valori: [{ valore: 'su', testo: 'Su' }, { valore: 'bolla', testo: 'In bolla' }, { valore: 'giu', testo: 'Giù' }], scelto: verso, sezione: a.sezione, onscegli: x => {
      verso = x; const k = sopra.closest('.tastierino');
      if (x === 'bolla' && k && k.premi) { k.premi('svuota'); k.premi('0'); k.premi('fatto'); }
    } }), 'inclinazione.verso', 'scelta');
    for (;;) {
      a.tastierino = true; let r;
      try {
        r = await tastierino(verso === 'bolla' ? '0' : inc.gradi || '', { titolo: 'Inclinazione', sezione: a.sezione, unita: '°', cifre: 3, avanti: !!dopo, sopra,
          rapidi: usatiOggi(t1.giorno, s1, 'inclinazione', x => (x && x.verso !== 'bolla' ? String(x.gradi ?? '') : '')) });
      } finally { a.tastierino = false; }
      if (r == null || aperto !== a) return;
      const n = Number(r.replace(',', '.'));
      if (r !== '' && verso !== 'bolla' && !(n >= 0 && n <= 90)) { tosta('L\'inclinazione va da 0 a 90 gradi.'); continue; }
      const nuova = verso === 'bolla' ? { verso: 'bolla', gradi: '0' } : { verso, gradi: r };
      scrivi(a, x => { x.inclinazione = nuova; });
      break;
    }
    if (b.isConnected) { const n = campoInclinazione(a); b.replaceWith(n); n.focus({ preventScroll: true }); }
    if (dopo && aperto === a) { const p = a.strato.el.querySelector(`[data-campo="${dopo}"]`); if (p && p.chiedi) p.chiedi(); }
  };
  return marca(b, 'inclinazione', 'numero');
}

// ---------- le otto sezioni: corpo (campi frequenti), altro (rari), rari (il segno su "Altro" quando hanno un valore) ----------
const NUMERI = {
  clipA: { percorso: 'clipA', etichetta: 'Clip fino a', decimali: false, cifre: 3, aTesto: v => (v == null ? '' : String(v)), daTesto: x => (x === '' ? null : Number(x)),
    mostra: v => (v == null ? '' : 'C' + pad(v, 3)), rapidi: () => [],
    controlla: (s, n) => (n != null && s.clipDa != null && n < s.clipDa ? `La clip finale non può venire prima di quella iniziale (C${pad(s.clipDa, 3)}).` : null) },
  altezza: { percorso: 'altezza', etichetta: 'Altezza', unita: 'm', dopo: s => vuotoDopo(s, 'altezza') },
  distanza: { percorso: 'distanza', etichetta: 'Distanza', unita: 'm' },
  diaframma: { percorso: 'resto.diaframma', etichetta: 'Diaframma', dopo: 'resto.fuoco' },
  fuoco: { percorso: 'resto.fuoco', etichetta: 'Fuoco', unita: 'm' },
  fps: { percorso: 'resto.fps', etichetta: 'fps', dopo: 'resto.otturatore' },
  otturatore: { percorso: 'resto.otturatore', etichetta: 'Otturatore', unita: '°', dopo: 'resto.iso',
    aTesto: v => String(v ?? '').replace(/°/g, '').trim(), daTesto: x => (x === '' ? '' : x + '°') },
  iso: { percorso: 'resto.iso', etichetta: 'ISO', decimali: false, dopo: 'resto.bianco' },
  bianco: { percorso: 'resto.bianco', etichetta: 'Bianco', unita: 'K', decimali: false },
  hdriN: { percorso: 'inPiu.hdriN', etichetta: 'HDRI n°', decimali: false, cifre: 4, rapidi: (g, s, a) => [prossimoHdri(a.stato.dati)] },
  witnessLente: { percorso: 'witness.lente', etichetta: 'Lente', unita: 'mm', decimali: false, cifre: 4,
    rapidi: (g, s) => usatiOggi(g, s, 'witness.lente', v => (pieno(v) ? String(v) : ''), g.lenti || []) },
};

const SEZ = {
  scena(a, s, g) {
    const sc = (g.scene || []).find(x => x.etichetta === s.scena);
    const fuori = pieno(s.scena) && !sc;
    const rullo = campoTesto(a, { percorso: 'rullo', etichetta: 'Rullo', segnaposto: 'A001', valore: s.rullo, scrivi: (x, v) => { x.rullo = v.trim().toUpperCase(); } });
    rullo.classList.add('cresce');
    rullo.querySelector('input').setAttribute('autocapitalize', 'characters');   // il rullo si salva in maiuscolo: la tastiera lo propone
    return {
      corpo: [
        el('div', { class: 'nome' }, parola('scena', 'Scena'), el('span', { class: 'a-destra', testo: unisci([s.scena, pieno(s.inquadratura) ? 'inq. ' + s.inquadratura : '']) || 'sulla plancia' })),
        pieno(s.scenaDescrizione) ? el('p', { class: 't3', testo: s.scenaDescrizione }) : null,
        sc && pieno(sc.nota) ? el('p', { class: 'aiuto-riga', testo: 'Nota VFX della scena: ' + sc.nota }) : null,
        el('div', { class: 'nome' }, parola('rullo', 'Rullo e clip'), el('span', { class: 'a-destra', dati: { mostra: 'clip' }, testo: testoClip(s) })),
        el('div', { class: 'fila' }, rullo, marca(tasto({ testo: 'Card nuova', icona: 'piu', classe: 'piano', onclick: () => cardNuova(a) }), 'rullo', 'azione')),
      ],
      altro: [
        el('div', { class: 'fila' }, campoNumero(a, NUMERI.clipA)),
        campoTesto(a, { percorso: 'scenaDescrizione', etichetta: 'Descrizione della scena', area: true, valore: s.scenaDescrizione, segnaposto: 'Cosa succede nell\'inquadratura' }),
        campoTesto(a, { percorso: 'scena', etichetta: 'Scena fuori elenco', valore: fuori ? s.scena : '', segnaposto: 'Etichetta, per esempio 17a', scrivi: (x, v) => { x.scena = v.trim(); } }),
      ],
      rari: [
        x => (x.clipA != null && x.clipA !== x.clipDa ? 'fino a C' + pad(x.clipA, 3) : ''),
        (x, gg) => (pieno(x.scena) && !(gg.scene || []).some(y => y.etichetta === x.scena) ? 'scena ' + x.scena + ' fuori elenco' : ''),
      ],
    };
  },
  lente(a, s, g) {
    const kit = (g.lenti || []).map(String);
    const fuori = pieno(s.lente) && !kit.includes(String(s.lente));
    return {
      corpo: [
        intestazione('Montata (mm)', 'lente'),
        kit.length || fuori
          // tornando al corredo il campo "fuori corredo" in Altro si svuota: non resti col valore vecchio
          ? campoScelta(a, s, { percorso: 'lente', valori: kit, togli: false, larghe: false, dopo: () => {
            const i = a.strato.el.querySelector('[data-campo="lente"][data-tipo="testo"] input'); if (i) i.value = '';
          } })
          : el('p', { class: 't3', testo: 'Nessuna lente nel corredo di oggi: si aggiunge in Giorno, o si scrive in Altro.' }),
        intestazione('Filtri', 'filtri'),
        campoMultipla(a, s, { percorso: 'filtri', valori: g.filtri || [] }),
      ],
      altro: [
        campoTesto(a, { percorso: 'lente', etichetta: 'Lente fuori corredo (mm)', valore: fuori ? s.lente : '', segnaposto: 'Per esempio 28, o 24-70', scrivi: (x, v) => {
          x.lente = v.trim();
          for (const b of a.strato.el.querySelectorAll('.scelte[data-campo="lente"] .scelta[data-valore]')) accendi(b, b.dataset.valore === x.lente);
        } }),
      ],
      rari: [(x, gg) => (pieno(x.lente) && !(gg.lenti || []).map(String).includes(String(x.lente)) ? 'lente ' + x.lente + ' fuori corredo' : '')],
    };
  },
  posizione(a) {
    return {
      corpo: [
        el('div', { class: 'fila' }, campoNumero(a, NUMERI.altezza), campoInclinazione(a), campoNumero(a, NUMERI.distanza)),
        el('p', { class: 't3', testo: 'Il tastierino passa al valore ancora vuoto con Avanti. Sono gli stessi della plancia.' }),
        el('div', { class: 'frasi' }, parola('altezza', 'Altezza'), parola('inclinazione', 'Inclinazione'), parola('distanza', 'Distanza')),
      ],
      altro: [], rari: [],
    };
  },
  movimento(a, s) {
    return {
      corpo: [
        intestazione('Supporto', 'supporto'), campoScelta(a, s, { percorso: 'supporto', valori: CONFIG.supporti }),
        intestazione('Movimento, anche più di uno', 'movimento'), campoMultipla(a, s, { percorso: 'movimenti', valori: CONFIG.movimenti }),
      ],
      altro: [], rari: [],
    };
  },
  macchina(a) {
    return {
      corpo: [
        intestazione('Dal 1° assistente', 'resto'),
        el('div', { class: 'fila' }, campoNumero(a, NUMERI.diaframma), campoNumero(a, NUMERI.fuoco)),
      ],
      altro: [
        el('p', { class: 't3', testo: 'Partono dai valori del giorno e stanno già nei metadati della clip: cambiali solo se sono diversi.' }),
        el('div', { class: 'fila' }, campoNumero(a, NUMERI.fps), campoNumero(a, NUMERI.otturatore)),
        el('div', { class: 'fila' }, campoNumero(a, NUMERI.iso), campoNumero(a, NUMERI.bianco)),
      ],
      rari: [x => { const r = x.resto || {}; return unisci([pieno(r.fps) ? r.fps + ' fps' : '', r.otturatore, pieno(r.iso) ? r.iso + ' ISO' : '', pieno(r.bianco) ? r.bianco + ' K' : '']); }],
    };
  },
  effetti(a, s) {
    const riga = el('div', { class: 'fila', dati: { riga: 'hdri' } });
    const rifaiHdri = () => { const t = adesso(a); riga.replaceChildren(...(t && t.setup.inPiu.hdri ? [campoNumero(a, NUMERI.hdriN)] : [])); riga.hidden = !(t && t.setup.inPiu.hdri); };
    const g = scelte({ valori: CONFIG.inPiu.map(v => ({ valore: v.chiave, testo: v.nome })), scelto: CONFIG.inPiu.filter(v => s.inPiu[v.chiave]).map(v => v.chiave), multipla: true, larghe: true, sezione: a.sezione,
      onscegli: (k, acceso) => {
        scrivi(a, (x, gg, d) => { x.inPiu[k] = acceso; if (k === 'hdri' && acceso && !pieno(x.inPiu.hdriN)) x.inPiu.hdriN = prossimoHdri(d); });
        if (k === 'hdri') rifaiHdri();
      } });
    for (const b of g.querySelectorAll('.scelta[data-valore]')) marca(b, 'inPiu.' + b.dataset.valore, 'interruttore');
    g.style.setProperty('grid-template-columns', 'repeat(2, minmax(0, 1fr))');   // a tre per riga "Misure o schizzo" usciva dal tasto (schermate-5)
    rifaiHdri();
    return {
      corpo: [
        intestazione('Girato in più per gli effetti', 'inPiu'), g, riga,
        el('div', { class: 'frasi' }, parola('cleanPlate', 'Clean plate'), parola('sfere', 'Sfere'), parola('hdri', 'HDRI')),
        CONFIG.inPiu.some(v => v.chiave === 'foto') ? el('p', { class: 't3', testo: 'Foto si accende da sola quando alleghi una foto al setup.' }) : null,
      ],
      altro: [], rari: [],
    };
  },
  witness(a, s) {
    const dentro = el('div', { class: 'gruppo' });
    const rifai = () => {
      const t = adesso(a); if (!t) return; const w = t.setup.witness || {};
      dentro.replaceChildren(...(w.accesa ? [
        campoTesto(a, { percorso: 'witness.posizione', etichetta: 'Dove sta', valore: w.posizione, segnaposto: 'Per esempio alta a sinistra, 4 m' }),
        el('div', { class: 'fila' }, campoNumero(a, NUMERI.witnessLente)),
        campoTesto(a, { percorso: 'witness.file', etichetta: 'File della witness', valore: w.file, segnaposto: 'Per esempio B001C003' }),
      ] : [el('p', { class: 't3', testo: pieno(w.posizione) || pieno(w.lente) || pieno(w.file)
        ? `Spenta. Restano scritti ${unisci([w.posizione, pieno(w.lente) ? w.lente + ' mm' : '', w.file])}: tornano se la riaccendi.`
        : 'Spenta: nessuna seconda camera su questo setup.' })]));
    };
    const acceso = !!(s.witness && s.witness.accesa);
    const b = scelta({ testo: acceso ? 'Accesa' : 'Spenta · tocca per accendere', icona: 'witness', scelto: acceso, sezione: a.sezione, onclick: () => {
      const ora = !(adesso(a)?.setup.witness?.accesa);
      scrivi(a, x => { x.witness = { ...(x.witness || {}), accesa: ora }; });
      accendi(b, ora); b.lastChild.textContent = ora ? 'Accesa' : 'Spenta · tocca per accendere';
      rifai();
    } });
    rifai();
    return {
      corpo: [intestazione('Seconda camera', 'witness'), el('div', { class: 'fila' }, marca(b, 'witness.accesa', 'interruttore')), dentro],
      altro: [], rari: [],
    };
  },
  foto(a, s) {
    const nota = campoTesto(a, { percorso: 'note', etichetta: 'Nota per gli effetti', area: true, valore: s.note, segnaposto: 'L\'effetto previsto, cosa è andato storto' });
    const area = nota.querySelector('textarea');
    const frase = testo => marca(el('button', { type: 'button', class: 'scelta', onclick: () => {
      const v = scrivi(a, x => { const n = String(x.note || ''); x.note = n.trim() ? n.replace(/\s+$/, '') + '\n' + testo : testo; return x.note; });
      if (v != null) area.value = v;
    } }, testo), 'note', 'frase');
    const n = (s.foto || []).length;
    return {
      corpo: [
        intestazione('Nota', 'note'), nota,
        CONFIG.frasi && CONFIG.frasi.length ? el('div', { class: 'frasi', role: 'group', 'aria-label': 'Frasi pronte' }, CONFIG.frasi.map(frase)) : null,
        postoFoto(a, s, n, { scrivi }),
      ],
      altro: [], rari: [],
    };
  },
};

function cardNuova(a) {
  const v = scrivi(a, x => { x.rullo = incrementa(x.rullo || 'A000'); x.clipDa = 1; x.clipA = x.ciakA == null ? null : 1 + x.ciakA - x.ciakDa; return x.rullo; });
  if (v == null || !aperto) return;
  const f = a.strato.el, inp = f.querySelector('[data-campo="rullo"] input'), m = f.querySelector('[data-mostra="clip"]');
  if (inp) inp.value = v;
  if (m) m.textContent = testoClip(adesso(a).setup);
  tosta(`Card nuova: rullo ${v}, la clip riparte da C001.`);
}

// ---------- il contenuto del foglio ----------
function testa(a) {
  const t = adesso(a), e = a.stato.esito();
  const st = !e.ok ? 'errore' : a.stato.inAttesa() ? 'scrive' : 'ok';
  const quando = e.quando ? oraBreve(new Date(e.quando).toISOString()) : '';
  return el('div', { class: 'gruppo dove' }, el('span', { class: 't3', testo: t ? unisci(['Setup ' + (t.setup.n || ''), t.setup.scena]) : 'Setup' }), salvato({ stato: st, ora: quando }));
}
function contenuto(a) {
  const t = adesso(a);
  if (!t) { a.rari = []; return { corpo: [el('p', { class: 't3', testo: 'Questo setup non c\'è più: è stato cestinato, o i dati sono cambiati in un\'altra scheda.' })], altro: [], testa: [testa(a)] }; }
  const fn = SEZ[a.sezione];
  if (!fn) { a.rari = []; return { corpo: [el('p', { class: 't3', testo: 'Sezione sconosciuta.' })], altro: [], testa: [testa(a)] }; }
  const c = fn(a, t.setup, t.giorno);
  a.rari = c.rari || [];
  return { corpo: c.corpo, altro: c.altro, altroAperto: !!altroAperto[a.sezione], testa: [testa(a)] };
}
/** Il segno su "Altro": se un campo raro ha un valore, si legge sul tasto anche con "Altro" chiuso. */
function segnaAltro(a) {
  if (!a.strato || a.strato.chiuso) return;
  const b = a.strato.el.querySelector('.altro-tasto'); if (!b) return;
  const t = adesso(a), parti = t ? a.rari.map(f => f(t.setup, t.giorno)).filter(pieno) : [];
  const span = b.querySelector('span');
  span.textContent = parti.length ? 'Altro · ' + parti.join(' · ') : 'Altro';
  b.classList.toggle('scritto', parti.length > 0);
  span.style.setProperty('white-space', 'normal'); span.style.setProperty('text-align', 'left'); span.style.setProperty('min-width', '0');
  if (parti.length) { span.style.setProperty('color', 'var(--testo)'); span.style.setProperty('font-weight', '650'); }
  else { span.style.removeProperty('color'); span.style.removeProperty('font-weight'); }
  b.dataset.scritti = String(parti.length);
}
function rifai(a) {
  if (!a.strato || a.strato.chiuso) return;
  a.strato.cambia({ sezione: a.sezione, ...contenuto(a) });
  dopoCambio(a);
}
function dopoCambio(a) {
  const f = a.strato.el;
  f.dataset.setup = a.id;
  const b = f.querySelector('.altro-tasto');
  if (b) b.addEventListener('click', () => { altroAperto[a.sezione] = b.getAttribute('aria-expanded') === 'true'; });
  segnaAltro(a);
}
function aggiornaTesta(a) {
  if (!a.strato || a.strato.chiuso) return;
  const vecchia = a.strato.el.querySelector('.foglio-testa .dove');
  if (vecchia) vecchia.replaceWith(testa(a));
}

// ---------- la tastiera di iOS non copre il campo ----------
function visibile(x) {
  if (!x || !x.isConnected) return;
  const vv = window.visualViewport, r = x.getBoundingClientRect(), basso = vv ? vv.offsetTop + vv.height : innerHeight;
  if (r.bottom > basso - 8 || r.top < (vv ? vv.offsetTop : 0)) x.scrollIntoView({ block: 'center' });
}
/** Con la tastiera aperta il foglio sale sopra di lei (la parte visibile dello schermo è visualViewport). */
function sopraTastiera() {
  if (!aperto || !aperto.strato || aperto.strato.chiuso || !window.visualViewport) return;
  const vv = window.visualViewport, f = aperto.strato.el;
  const coperto = Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop));
  if (coperto > 80) { f.style.setProperty('bottom', coperto + 'px'); f.style.setProperty('max-height', Math.round(vv.height - 8) + 'px'); f.style.setProperty('padding-bottom', '10px'); }
  else for (const p of ['bottom', 'max-height', 'padding-bottom']) f.style.removeProperty(p);
  const x = document.activeElement;
  if (x && f.contains(x) && x.matches('input, textarea')) visibile(x);
}
if (window.visualViewport) { visualViewport.addEventListener('resize', sopraTastiera); visualViewport.addEventListener('scroll', sopraTastiera); }

// ---------- il contratto ----------
/** Apre il foglio della sezione `sezione` del setup `id`. Se un foglio è già aperto passa a quella sezione senza chiudere e riaprire.
 *  onsezione(chiave): l'utente ha cambiato sezione da dentro il foglio. onchiudi(motivo): il foglio si è chiuso (Fatto, tocco fuori, Esc),
 *  non quando lo chiude chiudiSezione. Scrive nei dati solo attraverso stato. */
export function apriSezione(stato, { id, sezione, onsezione, onchiudi } = {}) {
  if (aperto && aperto.strato && !aperto.strato.chiuso) {
    const a = aperto;
    a.onsezione = onsezione; a.onchiudi = onchiudi;
    if (a.id === id && a.sezione === sezione && a.stato === stato) return;   // la plancia richiama dopo onsezione: il foglio è già lì
    if (a.tastierino) foglio.chiudi('codice');   // il tastierino sopra si chiude senza scrivere
    salvaSeInAttesa(a);
    a.id = id; a.sezione = sezione; a.stato = stato;
    rifai(a);
    return;
  }
  const a = { stato, id, sezione, onsezione, onchiudi, daCodice: false, rari: [], tastierino: false };
  aperto = a;
  const c = contenuto(a);
  a.strato = foglio.apri({
    sezione, sezioni: true, ...c,
    // il foglio passa subito alla sezione toccata, poi avvisa la plancia (che cambia l'indirizzo e richiama apriSezione: nulla da rifare)
    onsezione: k => { if (k === a.sezione) return; apriSezione(a.stato, { id: a.id, sezione: k, onsezione: a.onsezione, onchiudi: a.onchiudi }); if (a.onsezione) a.onsezione(k); },
    onchiudi: motivo => {
      if (aperto === a) aperto = null;
      if (a.smetti) a.smetti();
      salvaSeInAttesa(a);
      for (const p of ['bottom', 'max-height', 'padding-bottom']) a.strato.el.style.removeProperty(p);
      if (a.daCodice) return;
      const piastrella = document.querySelector(`#schermo .piastrella[data-sezione="${a.sezione}"]`);
      if (piastrella) piastrella.focus({ preventScroll: true });
      if (a.onchiudi) a.onchiudi(motivo);
    },
  });
  a.strato.el.addEventListener('focusin', e => { if (e.target.matches('input, textarea')) setTimeout(() => visibile(e.target), 350); });
  a.smetti = stato.ascolta(ev => {
    if (aperto !== a) return;
    if (ev.motivo === 'ricaricato' || ev.motivo === 'altra-scheda') { if (!a.tastierino) rifai(a); }
    else aggiornaTesta(a);
  });
  dopoCambio(a);
}

/** Chiude il foglio se è aperto (per esempio quando l'indirizzo torna a #setup/<id>), senza chiamare onchiudi. */
export function chiudiSezione() {
  const a = aperto;
  if (!a || !a.strato || a.strato.chiuso) { aperto = null; return; }
  a.daCodice = true;
  if (a.tastierino) foglio.chiudi('codice');   // prima il tastierino, se è sopra
  a.strato.chiudi('codice');
  aperto = null;
}
