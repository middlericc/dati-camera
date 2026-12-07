// Dati camera: gli elenchi dello strumento, in un posto solo.
// Si cambiano qui a mano: ogni voce diventa un tasto, nell'ordine scritto.
// Lenti, filtri e scene del giorno invece si scrivono sul telefono, in "Giorno e dati".

export const CONFIG = {
  // Su cosa sta la camera (un tasto solo)
  supporti: ['Cavalletto', 'Carrello', 'Mano', 'Spalla', 'Gimbal', 'Steadicam', 'Gru', 'Drone'],

  // Cosa fa la camera nel ciak (più tasti insieme)
  movimenti: ['Fissa', 'Panoramica', 'Tilt', 'Avanti', 'Indietro', 'Laterale', 'Sale', 'Scende', 'Segue', 'Zoom'],

  // Filtri proposti al primo giorno; poi si cambiano in "Giorno e dati"
  filtri: ['ND .3', 'ND .6', 'ND .9', 'ND 1.2', 'Diff 1/8', 'Diff 1/4', 'Pola'],

  // Lenti proposte al primo giorno (focale in mm); poi si cambiano in "Giorno e dati"
  lenti: ['18', '25', '35', '50', '75', '100'],

  // Materiale girato in più per gli effetti: chiave interna e nome sul tasto.
  // La chiave 'hdri' chiede anche il numero della serie.
  inPiu: [
    { chiave: 'cleanPlate', nome: 'Clean plate' },
    { chiave: 'sfere', nome: 'Sfere e checker' },
    { chiave: 'hdri', nome: 'HDRI' },
    { chiave: 'misure', nome: 'Misure o schizzo' },
    { chiave: 'foto', nome: 'Foto' },
  ],

  // Valori del primo giorno; poi passano da un giorno al successivo
  valori: { fps: '24', otturatore: '180°', iso: '800', bianco: '5600', diaframma: '', fuoco: '' },

  // Frasi pronte per le note: un tocco le aggiunge al testo, nell'ordine scritto. Di esempio: si cambiano qui.
  frasi: ["Clean plate dopo l'ultimo ciak", 'Marker coperto in un ciak', 'Riflesso da togliere', 'La luce cambia durante il ciak'],

  // Foto allegate ai setup: ridotte a "lato" pixel sul lato lungo, JPEG con "qualita" (da 0 a 1);
  // "miniatura" è il lato lungo delle anteprime negli elenchi. Provvisorio: si decide quando si vede quanto pesano.
  foto: { lato: 1600, qualita: 0.8, miniatura: 240 },
};
