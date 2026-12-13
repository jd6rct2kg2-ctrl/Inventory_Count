"use strict";

// Gemeinsame Versionsdatei für App und Service Worker.
importScripts("./version.js");
const APP_VERSION = self.INVENTUR_APP_VERSION;
if (typeof APP_VERSION !== "string" || !APP_VERSION) {
    throw new Error("Keine gültige App-Version gefunden.");
}
const CACHE_PREFIX = "inventur-pwa-v";
const CACHE_NAME = CACHE_PREFIX + APP_VERSION;
const APP_DATEIEN = [
    "./", "./index.html", "./version.js", "./style.css",
    "./app.js", "./db.js", "./manifest.json",
    "./xlsx.full.min.js", "./icon-512.png"
];

self.addEventListener("install", event => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE_NAME);
        try {
            await Promise.all(APP_DATEIEN.map(async pfad => {
                const url = new URL(pfad, self.registration.scope);
                const response = await fetch(new Request(url.href, { cache: "reload" }));
                if (!response.ok || response.type === "opaque") {
                    throw new Error("Offline-Datei fehlt: " + pfad);
                }
                await cache.put(url.href, response);
            }));
        } catch (error) {
            await caches.delete(CACHE_NAME);
            throw error;
        }
        // Aktivierung nur nach Bestätigung im Update-Dialog.
    })());
});

self.addEventListener("activate", event => {
    event.waitUntil((async () => {
        const namen = await caches.keys();
        await Promise.all(namen
            .filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
            .map(name => caches.delete(name)));
        await self.clients.claim();
    })());
});

self.addEventListener("message", event => {
    if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", event => {
    const request = event.request;
    if (request.method !== "GET") return;
    const url = new URL(request.url);
    const scope = new URL(self.registration.scope);
    if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
    event.respondWith((async () => {
        const cache = await caches.open(CACHE_NAME);
        const gespeichert = await cache.match(request);
        return gespeichert || fetch(request);
    })());
});
