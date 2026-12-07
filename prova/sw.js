// Dati camera: il service worker tiene in memoria tutti i file della pagina, così si apre senza rete.
// Prima la memoria, mai la rete: una rete lenta sul set non fa aspettare. Una versione nuova cambia solo i file, mai i dati.
// Per pubblicare una versione nuova: cambia VERSIONE qui e in dati.js (le prove controllano che coincidano).
// FILE: tutti i file della cartella tranne sw.js e .nojekyll (funzioni.mjs controlla che coincidano, nei due sensi).
const VERSIONE = '2.0.1';
const PREFISSO = 'prova-dati-camera-';            // su github.io la memoria è condivisa con le altre pagine dello stesso utente
const CACHE = PREFISSO + VERSIONE;
const FILE = ['./', './index.html', './app.js', './campionario.html', './campionario.js', './config.js', './dati.js',
  './esporta.js', './fogli-setup.js', './foto-ui.css', './foto-ui.js', './foto.js', './icone.js',
  './luogo-dati.css', './luogo-dati.js', './luogo-giorno.css', './luogo-giorno.js', './luogo-oggi.css', './luogo-oggi.js',
  './luogo-setup.js', './pdf.js', './sezioni.js', './stato.js', './stile.css', './ui.js', './uscite.js', './zip.js',
  './manifest.webmanifest', './icona-180.png', './icona-192.png', './icona-512.png'];

self.addEventListener('install', ev => {
  // cache: 'reload' scavalca la memoria del browser: i file nuovi arrivano davvero nuovi
  ev.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(FILE.map(f => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', ev => {
  ev.waitUntil(caches.keys()
    .then(nomi => Promise.all(nomi.filter(n => n.startsWith(PREFISSO) && n !== CACHE).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', ev => {
  const req = ev.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    ev.respondWith(caches.open(CACHE).then(c => c.match('./index.html')).then(r => r || fetch(req)));
    return;
  }
  ev.respondWith(caches.open(CACHE).then(c => c.match(req, { ignoreSearch: true })).then(r => r || fetch(req)));
});

// La pagina chiede "sei pronta senza rete?": risponde con la versione e quanti file ha in memoria.
self.addEventListener('message', ev => {
  if (!ev.data || ev.data.tipo !== 'stato') return;
  const porta = ev.ports && ev.ports[0];
  caches.open(CACHE).then(c => Promise.all(FILE.map(f => c.match(f)))).then(r => {
    const risposta = { versione: VERSIONE, pronti: r.filter(Boolean).length, totali: FILE.length };
    if (porta) porta.postMessage(risposta); else if (ev.source) ev.source.postMessage(risposta);
  });
});
