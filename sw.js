"use strict";

// INVENTUR PWA - KONTROLLIERTE OFFLINE-AKTUALISIERUNG
// Bei jeder neuen Veröffentlichung APP_VERSION erhöhen.
// Falls deine aktuelle Version bereits höher ist, die nächsthöhere Zahl verwenden.
const APP_VERSION = "0.8";
const CACHE_PREFIX = "inventur-pwa-v";
const CACHE_NAME = CACHE_PREFIX + APP_VERSION;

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

self.addEventListener("install", event => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE_NAME);
        try {
            // Alle Dateien frisch vom Server laden, nicht aus dem HTTP-Cache.
            // Erst wenn alle erfolgreich gespeichert wurden, gilt die Installation als erfolgreich.
            await Promise.all(APP_DATEIEN.map(async pfad => {
                const url = new URL(pfad, self.registration.scope);
                const request = new Request(url.href, { cache: "reload" });
                const response = await fetch(request);
                if (!response.ok || response.type === "opaque") {
                    throw new Error("Offline-Datei nicht verfügbar: " + pfad);
                }
                await cache.put(url.href, response);
            }));
        } catch (error) {
            // Eine unvollständige Version darf nicht als Update bereitstehen.
            await caches.delete(CACHE_NAME);
            throw error;
        }
        // Bewusst KEIN skipWaiting(): Update-Dialog entscheidet.
    })());
});

self.addEventListener("activate", event => {
    event.waitUntil((async () => {
        // Nur eigene, veraltete App-Caches löschen. Niemals IndexedDB/localStorage.
        const namen = await caches.keys();
        await Promise.all(namen
            .filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
            .map(name => caches.delete(name)));
        await self.clients.claim();
    })());
});

self.addEventListener("message", event => {
    if (event.data && event.data.type === "SKIP_WAITING") {
        self.skipWaiting();
    }
});

self.addEventListener("fetch", event => {
    const request = event.request;
    if (request.method !== "GET") return;

    const url = new URL(request.url);
    const scope = new URL(self.registration.scope);
    if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;

    event.respondWith((async () => {
        // Ausschließlich die aktive Cache-Version verwenden.
        const cache = await caches.open(CACHE_NAME);
        const treffer = await cache.match(request);
        if (treffer) return treffer;

        // Für nicht vorab gespeicherte Ressourcen normale Netzwerkanfrage.
        return fetch(request);
    })());
});
