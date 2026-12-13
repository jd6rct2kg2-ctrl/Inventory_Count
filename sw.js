"use strict";

// ==========================================
// INVENTUR PWA
// SERVICE WORKER V2
// ==========================================

// MARK: Bei einer neuen App-Version erhöhen

const APP_VERSION = "0.5";

const CACHE_NAME =
    "inventur-pwa-v" + APP_VERSION;


// ==========================================
// OFFLINE-DATEIEN
// ==========================================

const APP_DATEIEN = [
    "./",
    "./index.html",
    "./style.css",
    "./app.js",
    "./db.js",
    "./manifest.json",
    "./xlsx.full.min.js",
    "./icon-512.png"
];


// ==========================================
// INSTALLATION
// ==========================================

self.addEventListener("install", event => {

    event.waitUntil(

        caches.open(CACHE_NAME).then(cache => {

            return cache.addAll(APP_DATEIEN);

        })
    );

    // Neue Version NICHT automatisch aktivieren.
    // Laufende Inventuren bleiben ungestört.
});


// ==========================================
// AKTIVIERUNG
// ==========================================

self.addEventListener("activate", event => {

    event.waitUntil(

        (async () => {

            const namen = await caches.keys();

            const alteCaches = namen.filter(name => {

                return name.startsWith("inventur-pwa-") &&
                       name !== CACHE_NAME;
            });

            await Promise.all(
                alteCaches.map(name => caches.delete(name))
            );

            await self.clients.claim();

        })()
    );
});


// ==========================================
// KONTROLLIERTE AKTUALISIERUNG
// ==========================================

self.addEventListener("message", event => {

    if (event.data?.type === "SKIP_WAITING") {

        self.skipWaiting();
    }
});


// ==========================================
// OFFLINE-BEREITSTELLUNG
// ==========================================

self.addEventListener("fetch", event => {

    const request = event.request;

    if (request.method !== "GET") {
        return;
    }

    const url = new URL(request.url);

    // Nur eigene App-Dateien behandeln

    if (url.origin !== self.location.origin) {
        return;
    }

    const appPfad = new URL(
        "./",
        self.registration.scope
    );

    if (!url.pathname.startsWith(appPfad.pathname)) {
        return;
    }

    event.respondWith(

        caches.match(request).then(gespeichert => {

            if (gespeichert) {
                return gespeichert;
            }

            return fetch(request);
        })
    );
});
