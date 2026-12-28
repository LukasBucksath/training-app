'use strict';
/* Legt alle App-Dateien ab, damit die App ohne Netz startet. VERSION setzt tools/version.py. */
const VERSION='b3db0675f3';
const NAME='trainingstracker-'+VERSION;
const FILES=['./','index.html','style.css','manifest.webmanifest','js/store.js','js/kern.js','js/form.js','widget/start.js','widget/anzeige.js','js/abgleich.js','js/ansichten.js','js/formulare.js','js/start.js','fonts/barlow-latin-400-normal.woff2','fonts/barlow-latin-500-normal.woff2','fonts/barlow-latin-600-normal.woff2','fonts/barlow-condensed-latin-500-normal.woff2','fonts/barlow-condensed-latin-600-normal.woff2','icons/icon-180.png','icons/icon-192.png','icons/icon-512.png','icons/maskable-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(NAME).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'}))))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('trainingstracker-')&&n!==NAME).map(n=>caches.delete(n))))));
self.addEventListener('message',e=>{if(e.data==='uebernehmen')self.skipWaiting();if(e.data==='fassung')e.source?.postMessage({fassung:VERSION})});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  e.respondWith(caches.open(NAME).then(c=>c.match(e.request.mode==='navigate'?'./':e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request)))});
