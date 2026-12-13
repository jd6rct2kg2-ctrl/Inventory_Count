"use strict";

// ==========================================
// INVENTUR PWA
// Lokale IndexedDB-Datenbank
// ==========================================

const DB_NAME = "InventurPWA";

// Version 2: Bereichsverwaltung hinzugefügt
const DB_VERSION = 4;


// ==========================================
// MARK: DATENBANK ÖFFNEN
// ==========================================

function datenbankOeffnen() {

    return new Promise((resolve, reject) => {

        const request = indexedDB.open(
            DB_NAME,
            DB_VERSION
        );

        request.onupgradeneeded = (event) => {

            const db = event.target.result;

            // Inventuren
            // Bereits vorhandene Daten bleiben erhalten.

            if (!db.objectStoreNames.contains("inventuren")) {

                db.createObjectStore(
                    "inventuren",
                    {
                        keyPath: "id"
                    }
                );
            }

            // Bereiche

            if (!db.objectStoreNames.contains("bereiche")) {

                const store = db.createObjectStore(
                    "bereiche",
                    {
                        keyPath: "id"
                    }
                );

                // Bereiche nach Inventur suchen
                store.createIndex(
                    "inventurID",
                    "inventurID",
                    {
                        unique: false
                    }
                );
            }

            // ==========================================
            // BUCHUNGEN
            // ==========================================

            if (!db.objectStoreNames.contains("buchungen")) {

                const store = db.createObjectStore(
                    "buchungen",
                    {
                        keyPath: "id"
                    }
                );

                store.createIndex(
                    "inventurID",
                    "inventurID",
                    {
                        unique: false
                    }
                );

                store.createIndex(
                    "bereichID",
                    "bereichID",
                    {
                        unique: false
                    }
                );

                store.createIndex(
                    "buchungsNummer",
                    "buchungsNummer",
                    {
                        unique: false
                    }
                );
            }
            // ==========================================
            // SCHNELLAUSWAHL
            // ==========================================

            if (!db.objectStoreNames.contains("schnellauswahl")) {

                const store = db.createObjectStore(
                    "schnellauswahl",
                    {
                        keyPath: "bereichID"
                    }
                );

                store.createIndex(
                    "inventurID",
                    "inventurID",
                    {
                        unique: false
                    }
                );
            }
        };

        request.onsuccess = () => {

            const db = request.result;

            db.onversionchange = () => {
                db.close();
            };

            resolve(db);
        };

        request.onerror = () => {
            reject(request.error);
        };

        request.onblocked = () => {

            reject(
                new Error(
                    "Die Datenbank ist durch eine andere Sitzung blockiert."
                )
            );
        };
    });
}


// ==========================================
// MARK: ALLGEMEINE DATENBANKFUNKTION
// ==========================================

async function datenbankAktion(
    tabellenName,
    modus,
    aktion
) {

    const db = await datenbankOeffnen();

    return new Promise((resolve, reject) => {

        let ergebnis;

        let transaction;

        try {

            transaction = db.transaction(
                tabellenName,
                modus
            );

            const store = transaction.objectStore(
                tabellenName
            );

            const request = aktion(store);

            request.onsuccess = () => {
                ergebnis = request.result;
            };

            transaction.oncomplete = () => {

                db.close();

                resolve(ergebnis);
            };

            transaction.onerror = () => {

                const fehler = transaction.error;

                db.close();

                reject(fehler);
            };

            transaction.onabort = () => {

                const fehler = transaction.error;

                db.close();

                reject(fehler);
            };

        } catch (error) {

            db.close();

            reject(error);
        }
    });
}


// ==========================================
// MARK: INVENTUREN
// ==========================================

// Inventur speichern

async function inventurSpeichern(inventur) {

    return datenbankAktion(
        "inventuren",
        "readwrite",
        store => store.put(inventur)
    );
}


// Alle Inventuren laden

async function inventurenLaden() {

    return datenbankAktion(
        "inventuren",
        "readonly",
        store => store.getAll()
    );
}


// Einzelne Inventur laden

async function inventurLaden(id) {

    return datenbankAktion(
        "inventuren",
        "readonly",
        store => store.get(id)
    );
}


// Vollständige lokale Sicherung und atomare Wiederherstellung.
const BACKUP_STORES = ["inventuren", "bereiche", "buchungen", "schnellauswahl"];

async function inventurBackupErstellen() {
    const db = await datenbankOeffnen();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(BACKUP_STORES, "readonly");
        const daten = {};
        for (const name of BACKUP_STORES) {
            const anfrage = tx.objectStore(name).getAll();
            anfrage.onsuccess = () => { daten[name] = anfrage.result; };
        }
        tx.oncomplete = () => { db.close(); resolve({
            format: "InventurPWA-Backup", version: 1,
            erstelltAm: new Date().toISOString(),
            daten
        }); };
        tx.onabort = () => { db.close(); reject(tx.error || new Error("Sicherung fehlgeschlagen.")); };
        tx.onerror = () => { /* onabort meldet Fehler */ };
    });
}

function inventurBackupPruefen(backup) {
    if (!backup || backup.format !== "InventurPWA-Backup" || backup.version !== 1 ||
        !backup.daten || typeof backup.daten !== "object") {
        throw new Error("Ungültiges oder nicht unterstütztes Backupformat.");
    }
    const daten = backup.daten;
    for (const name of BACKUP_STORES) {
        if (!Array.isArray(daten[name]) || daten[name].length > 1000000) {
            throw new Error("Ungültige Daten in " + name);
        }
    }
    function eindeutigeIds(zeilen, feld) {
        const ids = new Set();
        for (const eintrag of zeilen) {
            if (!eintrag || typeof eintrag !== "object" || Array.isArray(eintrag) ||
                typeof eintrag[feld] !== "string" || !eintrag[feld] || ids.has(eintrag[feld])) {
                throw new Error("Ungültige oder doppelte Kennung in " + feld);
            }
            ids.add(eintrag[feld]);
        }
        return ids;
    }
    const inventuren = eindeutigeIds(daten.inventuren, "id");
    const bereiche = eindeutigeIds(daten.bereiche, "id");
    eindeutigeIds(daten.buchungen, "id");
    eindeutigeIds(daten.schnellauswahl, "bereichID");
    for (const i of daten.inventuren) {
        if (typeof i.name !== "string" || !i.name.trim() ||
            !["Aktiv", "Abgeschlossen"].includes(i.status)) throw new Error("Ungültige Inventur.");
    }
    for (const b of daten.bereiche) {
        if (!inventuren.has(b.inventurID) || typeof b.name !== "string") throw new Error("Ungültiger Bereichsbezug.");
    }
    for (const b of daten.buchungen) {
        if (!inventuren.has(b.inventurID) || !bereiche.has(b.bereichID) ||
            typeof b.behaelterNummer !== "string" || !Number.isSafeInteger(b.menge) ||
            !Number.isSafeInteger(b.buchungsNummer)) throw new Error("Ungültige Buchung.");
    }
    for (const w of daten.schnellauswahl) {
        if (!inventuren.has(w.inventurID) || !bereiche.has(w.bereichID) ||
            !Array.isArray(w.positionen)) throw new Error("Ungültige Schnellauswahl.");
    }
    return daten;
}

async function inventurBackupWiederherstellen(backup) {
    const daten = inventurBackupPruefen(backup);
    const db = await datenbankOeffnen();
    return new Promise((resolve, reject) => {
        let tx;
        try {
            tx = db.transaction(BACKUP_STORES, "readwrite");
            for (const name of BACKUP_STORES) {
                const store = tx.objectStore(name);
                store.clear();
                for (const eintrag of daten[name]) store.put(eintrag);
            }
            tx.oncomplete = () => { db.close(); resolve(); };
            tx.onabort = () => { db.close(); reject(tx.error || new Error("Wiederherstellung fehlgeschlagen.")); };
            tx.onerror = () => { /* onabort meldet Fehler */ };
        } catch (error) {
            if (tx) tx.abort();
            db.close();
            reject(error);
        }
    });
}

// Gesamte Inventur samt abhängigen Daten in EINER Transaktion löschen.
async function inventurVollstaendigLoeschen(inventurID, erwarteterName) {
    const db = await datenbankOeffnen();
    return new Promise((resolve, reject) => {
        let tx;
        try {
            tx = db.transaction(
                ["inventuren", "bereiche", "buchungen", "schnellauswahl"],
                "readwrite"
            );
            const inventuren = tx.objectStore("inventuren");
            const pruefung = inventuren.get(inventurID);
            pruefung.onsuccess = () => {
                const inventur = pruefung.result;
                if (!inventur || inventur.name !== erwarteterName) {
                    tx.abort();
                    return;
                }
                // IndexedDB-Transaktion: Alle Löschungen erfolgreich oder keine.
                for (const name of ["bereiche", "buchungen", "schnellauswahl"]) {
                    const store = tx.objectStore(name);
                    const cursorAnfrage = store.index("inventurID")
                        .openKeyCursor(IDBKeyRange.only(inventurID));
                    cursorAnfrage.onsuccess = () => {
                        const cursor = cursorAnfrage.result;
                        if (!cursor) return;
                        store.delete(cursor.primaryKey);
                        cursor.continue();
                    };
                }
                inventuren.delete(inventurID);
            };
            tx.oncomplete = () => { db.close(); resolve(); };
            tx.onabort = () => { db.close(); reject(tx.error || new Error("Inventur nicht gefunden oder Name verändert.")); };
            tx.onerror = () => { /* onabort liefert die Fehlermeldung */ };
        } catch (error) {
            db.close();
            reject(error);
        }
    });
}

// Inventurstatus ändern, ohne eine neue Datenbankversion zu benötigen.
async function inventurStatusSetzen(inventurID, neuerStatus) {
    if (!["Aktiv", "Abgeschlossen"].includes(neuerStatus)) {
        throw new Error("Ungültiger Inventurstatus.");
    }
    const db = await datenbankOeffnen();
    return new Promise((resolve, reject) => {
        const tx = db.transaction("inventuren", "readwrite");
        const store = tx.objectStore("inventuren");
        const request = store.get(inventurID);
        let aktualisiert;
        request.onsuccess = () => {
            const inventur = request.result;
            if (!inventur) { tx.abort(); return; }
            if (inventur.status !== (neuerStatus === "Aktiv" ? "Abgeschlossen" : "Aktiv")) {
                tx.abort(); return;
            }
            inventur.status = neuerStatus;
            inventur.bearbeitetAm = new Date().toISOString();
            if (neuerStatus === "Abgeschlossen") inventur.abgeschlossenAm = inventur.bearbeitetAm;
            else inventur.abgeschlossenAm = null;
            aktualisiert = inventur;
            store.put(inventur);
        };
        tx.oncomplete = () => { db.close(); resolve(aktualisiert); };
        tx.onabort = () => { db.close(); reject(tx.error || new Error("Statusänderung nicht möglich.")); };
        tx.onerror = () => { db.close(); reject(tx.error); };
    });
}

async function inventurAktivPruefen(inventurID) {
    const inventur = await inventurLaden(inventurID);
    if (!inventur || inventur.status !== "Aktiv") {
        throw new Error("Diese Inventur ist abgeschlossen und kann nicht verändert werden.");
    }
    return inventur;
}

// ==========================================
// MARK: BEREICHE
// ==========================================

// Neuen Bereich speichern

async function bereichSpeichern(bereich) {
    await inventurAktivPruefen(bereich.inventurID);

    return datenbankAktion(
        "bereiche",
        "readwrite",
        store => store.put(bereich)
    );
}


// Alle Bereiche einer Inventur laden

async function bereicheLaden(inventurID) {

    return datenbankAktion(
        "bereiche",
        "readonly",
        store => {

            const index = store.index("inventurID");

            return index.getAll(inventurID);
        }
    );
}


// Einzelnen Bereich laden

async function bereichLaden(id) {

    return datenbankAktion(
        "bereiche",
        "readonly",
        store => store.get(id)
    );
}


// Bereich löschen

async function bereichLoeschen(id) {
    const bereich = await bereichLaden(id);
    if (!bereich) return;
    await inventurAktivPruefen(bereich.inventurID);

    return datenbankAktion(
        "bereiche",
        "readwrite",
        store => store.delete(id)
    );
}
// ==========================================
// MARK: BUCHUNGEN
// ==========================================

// Neue Buchung speichern

async function buchungSpeichern(buchung) {

    return datenbankAktion(
        "buchungen",
        "readwrite",
        store => store.put(buchung)
    );
}


// Alle Buchungen einer Inventur laden

async function buchungenLaden(inventurID) {

    return datenbankAktion(
        "buchungen",
        "readonly",
        store => {

            const index = store.index("inventurID");

            return index.getAll(inventurID);
        }
    );
}


// Buchungen eines Bereichs laden

async function bereichBuchungenLaden(bereichID) {

    return datenbankAktion(
        "buchungen",
        "readonly",
        store => {

            const index = store.index("bereichID");

            return index.getAll(bereichID);
        }
    );
}


// Einzelne Buchung laden

async function buchungLaden(id) {

    return datenbankAktion(
        "buchungen",
        "readonly",
        store => store.get(id)
    );
}
// ==========================================
// MARK: BUCHUNG DURCHFÜHREN
// ==========================================

async function buchungDurchfuehren(
    inventurID,
    bereichID,
    behaelterNummer,
    menge
) {

    // Behälternummer prüfen

    if (!/^\d{1,10}$/.test(behaelterNummer)) {
        throw new Error("Ungültige Behälternummer.");
    }

    // Menge prüfen

    if (!Number.isSafeInteger(menge) || menge === 0) {
        throw new Error("Bitte eine gültige Ganzzahl eingeben.");
    }

    // Inventur und Bereich prüfen

    const inventur = await inventurLaden(inventurID);
    const bereich = await bereichLaden(bereichID);

    if (!inventur || inventur.status !== "Aktiv") {
        throw new Error("Diese Inventur ist nicht aktiv.");
    }

    if (!bereich || bereich.inventurID !== inventurID) {
        throw new Error("Ungültiger Bereich.");
    }

    // Bisherige Buchungen laden

    const buchungen = await buchungenLaden(inventurID);

    // Aktuellen Bestand berechnen

    let bestand = 0;

    for (const buchung of buchungen) {

        if (
            buchung.bereichID === bereichID &&
            buchung.behaelterNummer === behaelterNummer &&
            !buchung.istRueckgaengig
        ) {

            bestand += buchung.menge;
        }
    }

    // Neuen Bestand prüfen

    const neuerBestand = bestand + menge;

    if (!Number.isSafeInteger(neuerBestand)) {
        throw new Error("Zahlenüberlauf bei der Bestandsberechnung.");
    }

    if (neuerBestand < 0) {
        throw new Error(
            "Die Buchung würde zu einem negativen Bestand führen."
        );
    }

    // Fortlaufende Buchungsnummer

    const letzteNummer = buchungen.reduce(
        (max, buchung) =>
            Math.max(max, buchung.buchungsNummer),
        0
    );

    const buchungsNummer = letzteNummer + 1;

    if (!Number.isSafeInteger(buchungsNummer)) {
        throw new Error("Die Buchungsnummer ist zu groß.");
    }

    // Buchung erstellen

    const buchung = {

        id: crypto.randomUUID(),

        inventurID: inventurID,
        bereichID: bereichID,

        behaelterNummer: behaelterNummer,

        menge: menge,

        gesamtbestandDanach: neuerBestand,

        buchungsNummer: buchungsNummer,

        zeitpunkt: new Date().toISOString(),

        istRueckgaengig: false,

        rueckgaengigAm: null
    };

    // Dauerhaft speichern

    await buchungSpeichern(buchung);

    // Letzte Bearbeitung aktualisieren

    inventur.bearbeitetAm = new Date().toISOString();

    await inventurSpeichern(inventur);

    return buchung;
}
// ==========================================
// MARK: LETZTE BUCHUNG RÜCKGÄNGIG MACHEN
// ==========================================

async function letzteBuchungRueckgaengig(
    inventurID,
    bereichID
) {

    await inventurAktivPruefen(inventurID);

    // Buchungen des Bereichs laden

    const buchungen = await bereichBuchungenLaden(bereichID);

    // Letzte aktive Buchung ermitteln

    const aktiveBuchungen = buchungen
        .filter(buchung =>
            buchung.inventurID === inventurID &&
            !buchung.istRueckgaengig
        )
        .sort((a, b) =>
            b.buchungsNummer - a.buchungsNummer
        );

    if (aktiveBuchungen.length === 0) {
        throw new Error(
            "Keine aktive Buchung zum Rückgängigmachen vorhanden."
        );
    }

    const letzteBuchung = aktiveBuchungen[0];

    // Rücknahme vorbereiten

    letzteBuchung.istRueckgaengig = true;
    letzteBuchung.rueckgaengigAm =
        new Date().toISOString();

    // Dauerhaft speichern

    await buchungSpeichern(letzteBuchung);

    // Inventur aktualisieren

    const inventur = await inventurLaden(inventurID);

    if (inventur) {

        inventur.bearbeitetAm =
            new Date().toISOString();

        await inventurSpeichern(inventur);
    }

    return letzteBuchung;
}
// ==========================================
// SCHNELLAUSWAHL LADEN
// ==========================================

async function schnellauswahlLaden(bereichID) {

    return datenbankAktion(
        "schnellauswahl",
        "readonly",
        store => store.get(bereichID)
    );
}


// ==========================================
// SCHNELLAUSWAHL SPEICHERN
// ==========================================

async function schnellauswahlSpeichern(
    inventurID,
    bereichID,
    positionen,
    modus
) {

    await inventurAktivPruefen(inventurID);
    // Immer genau 12 Positionen speichern

    const gespeichertePositionen =
        Array.from({ length: 15 }, (_, index) => {
            return positionen[index] ?? null;
        });

    const daten = {

        inventurID: inventurID,

        bereichID: bereichID,

        positionen: gespeichertePositionen,

        modus: modus,

        aktualisiertAm: new Date().toISOString()
    };

    return datenbankAktion(
        "schnellauswahl",
        "readwrite",
        store => store.put(daten)
    );
}
