"use strict";

// Inventur-PWA: Inventur- und Bereichsverwaltung
const newInventoryButton = document.getElementById("newInventoryButton");
const settingsButton = document.getElementById("settingsButton");
const activeInventories = document.getElementById("activeInventories");
const mainElement = document.querySelector("main");
// Version dieser ausgelieferten Anwendungsdatei (unabhängig von der Cache-Nummer).
const SOFTWARE_VERSION = self.INVENTUR_APP_VERSION;
if (typeof SOFTWARE_VERSION !== "string") {
    console.warn("version.js wurde nicht vor app.js geladen.");
}
const DESIGN_KEY = "inventur_design";
function designLaden() {
    const wert = localStorage.getItem(DESIGN_KEY);
    return ["auto", "light", "dark"].includes(wert) ? wert : "auto";
}
function designAnwenden(wert) {
    document.documentElement.dataset.theme = wert;
    document.documentElement.style.colorScheme = wert === "auto" ? "light dark" : wert;
}
designAnwenden(designLaden());
function versionsanzeigeAktualisieren() {
    const footer = document.querySelector(".app-footer");
    if (footer) footer.textContent = "Inventory Count · v" + (SOFTWARE_VERSION || "unbekannt");
}
if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", versionsanzeigeAktualisieren);
} else {
    versionsanzeigeAktualisieren();
}


const namenGleich = (a, b) => a.trim().toLocaleLowerCase("de-DE") === b.trim().toLocaleLowerCase("de-DE");
const bereicheSortieren = (a, b) => a.name.localeCompare(b.name, "de-DE", { numeric: true });

// ==========================================
// SPERRZEIT AUS EINSTELLUNGEN LADEN
// ==========================================

function sperrzeitEinstellungLaden() {

    const gespeichert = localStorage.getItem(
        "inventur_sperrzeit"
    );

    if (gespeichert === null) {
        return 200;
    }

    const wert = Number(gespeichert);

    if (
        !Number.isInteger(wert) ||
        wert < 0 ||
        wert > 1000 ||
        wert % 50 !== 0
    ) {
        return 200;
    }

    return wert;
}

async function inventurenAnzeigen() {
    try {
        const inventuren = await inventurenLaden();
        const aktive = inventuren.filter(i => i.status === "Aktiv")
            .sort((a, b) => new Date(b.bearbeitetAm) - new Date(a.bearbeitetAm));
        const abgeschlossene = inventuren.filter(i => i.status === "Abgeschlossen")
            .sort((a, b) => new Date(b.bearbeitetAm) - new Date(a.bearbeitetAm));

        // Bereits vorhandene Karten der Startseite verwenden.
        const karten = [...document.querySelectorAll(".card")];
        const abgeschlossenKarte = karten.find(karte =>
            [...karte.querySelectorAll("h2")].some(h => h.textContent.trim() === "Abgeschlossene Inventuren")
        );
        const archivKarte = karten.find(karte =>
            [...karte.querySelectorAll("h2")].some(h => h.textContent.trim() === "Archivierte Inventuren")
        );
        if (archivKarte) archivKarte.remove();

        function listeFuellen(container, daten, leerText) {
            container.replaceChildren();
            if (!daten.length) {
                const leer = document.createElement("div");
                leer.className = "empty-state";
                leer.textContent = leerText;
                container.appendChild(leer);
                return;
            }
            for (const inventur of daten) {
                const eintrag = document.createElement("button");
                eintrag.type = "button";
                eintrag.className = "inventory-entry";
                const info = document.createElement("div");
                const name = document.createElement("strong");
                name.textContent = inventur.name;
                const datum = document.createElement("small");
                datum.textContent = (inventur.status === "Abgeschlossen" ? "Abgeschlossen · " : "") +
                    "Letzte Bearbeitung: " + new Date(inventur.bearbeitetAm).toLocaleString("de-DE");
                info.append(name, datum);
                const pfeil = document.createElement("span");
                pfeil.className = "entry-arrow";
                pfeil.textContent = "›";
                eintrag.append(info, pfeil);
                eintrag.addEventListener("click", () => bereichsverwaltungOeffnen(inventur.id));
                container.appendChild(eintrag);
            }
        }

        listeFuellen(activeInventories, aktive, "Keine aktiven Inventuren.");
        if (abgeschlossenKarte) {
            const ueberschrift = [...abgeschlossenKarte.querySelectorAll("h2")]
                .find(h => h.textContent.trim() === "Abgeschlossene Inventuren");
            // Vorhandenen Platzhalter durch eine eigene Liste ersetzen.
            const liste = document.createElement("div");
            liste.className = "completed-inventories-list";
            abgeschlossenKarte.replaceChildren(ueberschrift, liste);
            listeFuellen(liste, abgeschlossene, "Keine abgeschlossenen Inventuren.");
        }
    } catch (error) {
        console.error(error);
        alert("Die Inventuren konnten nicht geladen werden.");
    }
}

async function neueInventurErstellen() {
    const eingabe = prompt("Name der neuen Inventur:");
    if (eingabe === null) return;
    const name = eingabe.trim();
    if (!name) return alert("Bitte einen Inventurnamen eingeben.");
    try {
        const inventuren = await inventurenLaden();
        if (inventuren.some(i => namenGleich(i.name, name))) {
            return alert("Dieser Inventurname existiert bereits.");
        }
        const zeitpunkt = new Date().toISOString();
        const inventur = {
            id: crypto.randomUUID(), name, status: "Aktiv",
            erstelltAm: zeitpunkt, bearbeitetAm: zeitpunkt, letzterBereichID: null
        };
        await inventurSpeichern(inventur);
        await inventurenAnzeigen();
    } catch (error) {
        console.error(error);
        alert("Die Inventur konnte nicht gespeichert werden.");
    }
}

newInventoryButton.addEventListener("click", neueInventurErstellen);
// ==========================================
// EINSTELLUNGEN
// ==========================================

settingsButton.addEventListener("click", () => {

    const dialog = document.createElement("dialog");
    dialog.className = "edit-dialog settings-dialog";

    // Überschrift

    const titel = document.createElement("h2");
    titel.textContent = "Einstellungen";

    // ======================================
    // GRUPPE: ERFASSUNG
    // ======================================

    const gruppe = document.createElement("section");
    gruppe.className = "settings-group";

    const gruppenTitel = document.createElement("h3");
    gruppenTitel.textContent = "Erfassung";

    const einstellung = document.createElement("div");
    einstellung.className = "settings-item";

    const kopf = document.createElement("div");
    kopf.className = "settings-item-header";

    const beschriftung = document.createElement("label");
    beschriftung.textContent = "Buchungssperrzeit";

    const wertAnzeige = document.createElement("strong");
    wertAnzeige.className = "settings-value";

    kopf.append(beschriftung, wertAnzeige);

    // Schieberegler

    const regler = document.createElement("input");

    regler.type = "range";
    regler.min = "0";
    regler.max = "1000";
    regler.step = "50";

    regler.value = String(
        sperrzeitEinstellungLaden()
    );

    regler.className = "settings-slider";

    regler.setAttribute(
        "aria-label",
        "Buchungssperrzeit in Millisekunden"
    );

    wertAnzeige.textContent = regler.value + " ms";

    // Einstellung speichern

    regler.addEventListener("input", () => {

        const wert = Number(regler.value);

        wertAnzeige.textContent = wert + " ms";

        try {

            localStorage.setItem(
                "inventur_sperrzeit",
                String(wert)
            );

        } catch (error) {

            console.error(error);

            alert(
                "Die Einstellung konnte nicht gespeichert werden."
            );
        }
    });

    // Beschreibung

    const hinweis = document.createElement("p");
    hinweis.className = "settings-hint";

    hinweis.textContent =
        "Verhindert versehentliche Doppelbuchungen " +
        "über die Schnellauswahl.";

    einstellung.append(
        kopf,
        regler,
        hinweis
    );

    gruppe.append(
        gruppenTitel,
        einstellung
    );

    // ======================================
    // GRUPPE: DARSTELLUNG
    // ======================================
    const designGruppe = document.createElement("section");
    designGruppe.className = "settings-group";
    const designTitel = document.createElement("h3");
    designTitel.textContent = "Design";
    const designAuswahl = document.createElement("div");
    designAuswahl.className = "design-choice";
    for (const [wert, text] of [
        ["light", "Hell"], ["dark", "Dunkel"], ["auto", "Automatisch"]
    ]) {
        const label = document.createElement("label");
        const radio = document.createElement("input");
        radio.type = "radio";
        radio.name = "inventur-design";
        radio.value = wert;
        radio.checked = designLaden() === wert;
        const beschriftung = document.createElement("span");
        beschriftung.textContent = text;
        label.append(radio, beschriftung);
        radio.addEventListener("change", () => {
            if (!radio.checked) return;
            try {
                localStorage.setItem(DESIGN_KEY, wert);
                designAnwenden(wert);
            } catch (error) {
                console.error(error);
                alert("Das Design konnte nicht gespeichert werden.");
            }
        });
        designAuswahl.appendChild(label);
    }
    const designHinweis = document.createElement("p");
    designHinweis.className = "settings-hint";
    designHinweis.textContent = "Automatisch folgt der Systemeinstellung.";
    designGruppe.append(designTitel, designAuswahl, designHinweis);

    // ======================================
    // GRUPPE: DATENSICHERUNG
    // ======================================
    const backupGruppe = document.createElement("section");
    backupGruppe.className = "settings-group";
    const backupTitel = document.createElement("h3");
    backupTitel.textContent = "Datensicherung";
    const backupInfo = document.createElement("p");
    backupInfo.className = "settings-hint";
    backupInfo.textContent = "Sichert alle Inventuren, Bereiche, Buchungen und Schnellauswahl-Daten als JSON-Datei.";
    const sichern = document.createElement("button");
    sichern.type = "button";
    sichern.className = "secondary-button";
    sichern.textContent = "Backup erstellen";
    const wiederherstellen = document.createElement("button");
    wiederherstellen.type = "button";
    wiederherstellen.className = "secondary-button";
    wiederherstellen.textContent = "Backup wiederherstellen";
    const dateiEingabe = document.createElement("input");
    dateiEingabe.type = "file";
    dateiEingabe.accept = ".json,application/json";
    dateiEingabe.hidden = true;

    sichern.addEventListener("click", async () => {
        sichern.disabled = true;
        try {
            const backup = await inventurBackupErstellen();
            backup.einstellungen = { sperrzeit: sperrzeitEinstellungLaden(), design: designLaden() };
            const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = "Inventur_Backup_" + new Date().toLocaleDateString("sv-SE") + ".json";
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch (error) {
            console.error(error);
            alert("Backup fehlgeschlagen: " + error.message);
        } finally {
            sichern.disabled = false;
        }
    });
    wiederherstellen.addEventListener("click", () => dateiEingabe.click());
    dateiEingabe.addEventListener("change", async () => {
        const datei = dateiEingabe.files?.[0];
        dateiEingabe.value = "";
        if (!datei) return;
        if (datei.size > 50 * 1024 * 1024) return alert("Backup-Datei ist zu groß (max. 50 MB).");
        wiederherstellen.disabled = true;
        try {
            const backup = JSON.parse(await datei.text());
            const daten = inventurBackupPruefen(backup);
            const anzahl = daten.inventuren.length;
            const bestaetigt = confirm(
                `ACHTUNG: Die Wiederherstellung ersetzt ALLE aktuell auf diesem Gerät gespeicherten Inventuren durch ${anzahl} Inventuren aus dem Backup.\n\nVorhandene Daten, die nicht im Backup stehen, gehen verloren. Fortfahren?`
            );
            if (!bestaetigt) return;
            await inventurBackupWiederherstellen(backup);
            if (Number.isInteger(backup.einstellungen?.sperrzeit) &&
                backup.einstellungen.sperrzeit >= 0 && backup.einstellungen.sperrzeit <= 1000 &&
                backup.einstellungen.sperrzeit % 50 === 0) {
                localStorage.setItem("inventur_sperrzeit", String(backup.einstellungen.sperrzeit));
            }
            if (["auto", "light", "dark"].includes(backup.einstellungen?.design)) {
                localStorage.setItem(DESIGN_KEY, backup.einstellungen.design);
                designAnwenden(backup.einstellungen.design);
            }
            dialog.close();
            window.location.reload();
        } catch (error) {
            console.error(error);
            alert("Wiederherstellung fehlgeschlagen: " + error.message);
        } finally {
            wiederherstellen.disabled = false;
        }
    });
    backupGruppe.append(backupTitel, backupInfo, sichern, wiederherstellen, dateiEingabe);

    // ======================================
    // SCHLIESSEN
    // ======================================

    const fertig = document.createElement("button");

    fertig.type = "button";
    fertig.className = "primary-button";
    fertig.textContent = "Fertig";

    fertig.addEventListener("click", () => {
        dialog.close();
    });

    dialog.addEventListener("close", () => {
        dialog.remove();
    });

    dialog.append(
        titel,
        gruppe,
        designGruppe,
        backupGruppe,
        fertig
    );

    document.body.appendChild(dialog);

    dialog.showModal();
});
document.addEventListener("DOMContentLoaded", inventurenAnzeigen);

// Bereichsverwaltung
async function bereichsverwaltungOeffnen(inventurID) {
    try {
        const inventur = await inventurLaden(inventurID);
        if (!inventur) return alert("Inventur nicht gefunden.");
        const bereiche = (await bereicheLaden(inventurID)).sort(bereicheSortieren);
        mainElement.replaceChildren();
        mainElement.classList.add("area-management-screen");
        document.body.classList.add("area-management-active");
        mainElement.classList.remove("capture-screen");
        document.body.classList.remove("capture-active");
        const appHeader = document.querySelector(".app-header");

        appHeader.appendChild(settingsButton);
        appHeader.hidden = false;

        // In der Bereichsverwaltung bleibt die ursprüngliche Zurück-Schaltfläche erhalten.
        const zurueck = document.createElement("button");
        zurueck.type = "button";
        zurueck.className = "secondary-button";
        zurueck.textContent = "← Inventurübersicht";
        zurueck.addEventListener("click", () => window.location.reload());
        mainElement.appendChild(zurueck);

        const karte = document.createElement("section");
        karte.className = "card";
        const titel = document.createElement("h2");
        titel.textContent = inventur.name;
        const beschreibung = document.createElement("p");
        beschreibung.textContent = inventur.status === "Aktiv" ? "Bereiche verwalten" : "Abgeschlossen · nur lesen";
        karte.append(titel, beschreibung);

        // Inventurnamen bearbeiten, unabhängig vom Abschlussstatus.
        const umbenennen = document.createElement("button");
        umbenennen.type = "button";
        umbenennen.className = "inventory-rename-button";
        umbenennen.textContent = "Name ändern";
        umbenennen.addEventListener("click", async () => {
            const dialog = document.createElement("dialog");
            dialog.className = "edit-dialog";
            const ueberschrift = document.createElement("h2");
            ueberschrift.textContent = "Inventur umbenennen";
            const eingabe = document.createElement("input");
            eingabe.className = "edit-input";
            eingabe.type = "text";
            eingabe.maxLength = 100;
            eingabe.value = inventur.name;
            eingabe.setAttribute("aria-label", "Neuer Inventurname");
            const fehler = document.createElement("p");
            fehler.className = "edit-error";
            fehler.hidden = true;
            const speichern = document.createElement("button");
            speichern.type = "button";
            speichern.className = "primary-button";
            speichern.textContent = "Speichern";
            const abbrechen = document.createElement("button");
            abbrechen.type = "button";
            abbrechen.className = "secondary-button";
            abbrechen.textContent = "Abbrechen";
            abbrechen.addEventListener("click", () => dialog.close());
            dialog.addEventListener("close", () => dialog.remove(), { once: true });
            async function nameSpeichern() {
                const neuerName = eingabe.value.trim();
                if (!neuerName) {
                    fehler.textContent = "Bitte einen Inventurnamen eingeben.";
                    fehler.hidden = false;
                    return;
                }
                speichern.disabled = true;
                try {
                    const alle = await inventurenLaden();
                    if (alle.some(i => i.id !== inventurID && namenGleich(i.name, neuerName))) {
                        fehler.textContent = "Dieser Inventurname existiert bereits.";
                        fehler.hidden = false;
                        return;
                    }
                    const aktuell = await inventurLaden(inventurID);
                    if (!aktuell) throw new Error("Inventur nicht gefunden.");
                    aktuell.name = neuerName;
                    aktuell.bearbeitetAm = new Date().toISOString();
                    await inventurSpeichern(aktuell);
                    dialog.close();
                    await bereichsverwaltungOeffnen(inventurID);
                } catch (error) {
                    console.error(error);
                    fehler.textContent = "Umbenennen fehlgeschlagen: " + error.message;
                    fehler.hidden = false;
                } finally {
                    speichern.disabled = false;
                }
            }
            speichern.addEventListener("click", nameSpeichern);
            eingabe.addEventListener("keydown", event => {
                if (event.key === "Enter") {
                    event.preventDefault();
                    if (!speichern.disabled) nameSpeichern();
                }
            });
            dialog.append(ueberschrift, eingabe, fehler, speichern, abbrechen);
            document.body.appendChild(dialog);
            dialog.showModal();
            eingabe.focus();
            eingabe.select();
        });
        karte.appendChild(umbenennen);
        mainElement.appendChild(karte);

        const statusButton = document.createElement("button");
        statusButton.type = "button";
        statusButton.className = "inventory-status-button " + (inventur.status === "Aktiv" ? "status-close" : "status-reopen");
        statusButton.textContent = inventur.status === "Aktiv" ? "Inventur abschließen" : "Inventur wieder öffnen";
        statusButton.addEventListener("click", async () => {
            const neuerStatus = inventur.status === "Aktiv" ? "Abgeschlossen" : "Aktiv";
            if (!confirm(neuerStatus === "Abgeschlossen"
                ? "Inventur abschließen? Danach sind Buchungen und Bereichsänderungen gesperrt."
                : "Inventur wieder zur Bearbeitung öffnen?")) return;
            statusButton.disabled = true;
            try {
                await inventurStatusSetzen(inventurID, neuerStatus);
                await bereichsverwaltungOeffnen(inventurID);
            } catch (error) {
                console.error(error);
                alert("Status konnte nicht geändert werden: " + error.message);
                statusButton.disabled = false;
            }
        });
        const aktionen = document.createElement("div");
        aktionen.className = "inventory-management-actions";
        aktionen.append(umbenennen, statusButton);
        karte.appendChild(aktionen);

        const loeschButton = document.createElement("button");
        loeschButton.type = "button";
        loeschButton.className = "inventory-delete-button";
        loeschButton.textContent = "Inventur löschen";
        loeschButton.addEventListener("click", () => {
            const dialog = document.createElement("dialog");
            dialog.className = "edit-dialog inventory-delete-dialog";
            const titelLoeschen = document.createElement("h2");
            titelLoeschen.textContent = "Inventur endgültig löschen";
            const warnung = document.createElement("p");
            warnung.textContent = "Alle Bereiche, Buchungen, Rücknahmen und Schnellauswahl-Daten dieser Inventur werden unwiderruflich gelöscht.";
            const anweisung = document.createElement("label");
            anweisung.textContent = "Zur Bestätigung den Inventurnamen exakt eingeben:";
            anweisung.htmlFor = "delete-inventory-confirm";
            const nameHinweis = document.createElement("strong");
            nameHinweis.textContent = inventur.name;
            const eingabe = document.createElement("input");
            eingabe.id = "delete-inventory-confirm";
            eingabe.className = "edit-input";
            eingabe.type = "text";
            eingabe.autocomplete = "off";
            const fehler = document.createElement("p");
            fehler.className = "edit-error";
            fehler.hidden = true;
            const loeschen = document.createElement("button");
            loeschen.type = "button";
            loeschen.className = "danger-button";
            loeschen.textContent = "Endgültig löschen";
            loeschen.disabled = true;
            const abbrechen = document.createElement("button");
            abbrechen.type = "button";
            abbrechen.className = "secondary-button";
            abbrechen.textContent = "Abbrechen";
            eingabe.addEventListener("input", () => {
                loeschen.disabled = eingabe.value !== inventur.name;
                fehler.hidden = true;
            });
            abbrechen.addEventListener("click", () => dialog.close());
            dialog.addEventListener("close", () => dialog.remove(), { once: true });
            loeschen.addEventListener("click", async () => {
                if (eingabe.value !== inventur.name || loeschen.disabled) return;
                loeschen.disabled = true;
                abbrechen.disabled = true;
                try {
                    await inventurVollstaendigLoeschen(inventurID, inventur.name);
                    dialog.close();
                    window.location.reload();
                } catch (error) {
                    console.error(error);
                    fehler.textContent = "Löschen fehlgeschlagen: " + error.message;
                    fehler.hidden = false;
                    abbrechen.disabled = false;
                    loeschen.disabled = eingabe.value !== inventur.name;
                }
            });
            dialog.append(titelLoeschen, warnung, anweisung, nameHinweis,
                eingabe, fehler, loeschen, abbrechen);
            document.body.appendChild(dialog);
            dialog.showModal();
            eingabe.focus();
        });
        const loeschBereich = document.createElement("div");
        loeschBereich.className = "inventory-danger-zone";
        const loeschHinweis = document.createElement("span");
        loeschHinweis.textContent = "Dauerhaft entfernen";
        loeschBereich.append(loeschHinweis, loeschButton);
        karte.appendChild(loeschBereich);

        const eingabeKarte = document.createElement("section");
        eingabeKarte.className = "card";
        const eingabeTitel = document.createElement("h2");
        eingabeTitel.textContent = "Neuen Bereich hinzufügen";
        const formular = document.createElement("form");
        formular.className = "area-form";
        const eingabefeld = document.createElement("input");
        eingabefeld.type = "text";
        eingabefeld.placeholder = "Bereichsname";
        eingabefeld.required = true;
        eingabefeld.maxLength = 100;
        const hinzufuegen = document.createElement("button");
        hinzufuegen.type = "submit";
        hinzufuegen.className = "primary-button";
        hinzufuegen.textContent = "Hinzufügen";
        formular.append(eingabefeld, hinzufuegen);
        formular.addEventListener("submit", async event => {
            event.preventDefault();
            const name = eingabefeld.value.trim();
            if (!name) return alert("Bitte einen Bereichsnamen eingeben.");
            await neuenBereichSpeichern(inventurID, name);
        });
        eingabeKarte.append(eingabeTitel, formular);
        if (inventur.status === "Aktiv") mainElement.appendChild(eingabeKarte);

        const liste = document.createElement("section");
        liste.className = "card area-list-panel";
        const ueberschrift = document.createElement("h2");
        ueberschrift.textContent = "Vorhandene Bereiche";
        liste.appendChild(ueberschrift);
        if (!bereiche.length) {
            const leer = document.createElement("div");
            leer.className = "empty-state";
            leer.textContent = "Noch keine Bereiche vorhanden.";
            liste.appendChild(leer);
        }
        for (const bereich of bereiche) {
            const eintrag = document.createElement("button");
            eintrag.type = "button";
            eintrag.className = "inventory-entry";
            eintrag.textContent = bereich.name;
            if (inventur.status === "Aktiv") {
                eintrag.addEventListener("click", () => bereichBearbeiten(inventurID, bereich.id));
            } else {
                eintrag.disabled = true;
            }
            liste.appendChild(eintrag);
        }
        mainElement.appendChild(liste);
        const fertig = document.createElement("button");
        fertig.type = "button";
        fertig.className = "primary-button";
        fertig.textContent = inventur.status === "Aktiv" ? "Fertig" : "Auswertung und Historie öffnen";
        fertig.disabled = bereiche.length === 0;
        fertig.addEventListener("click", () => erfassungOeffnen(inventurID));
        mainElement.appendChild(fertig);
    } catch (error) {
        console.error(error);
        alert("Die Bereichsverwaltung konnte nicht geladen werden.");
    }
}

async function neuenBereichSpeichern(inventurID, name) {
    try {
        await inventurAktivPruefen(inventurID);
        const bereiche = await bereicheLaden(inventurID);
        if (bereiche.some(b => namenGleich(b.name, name))) return alert("Dieser Bereich existiert bereits.");
        const bereich = { id: crypto.randomUUID(), inventurID, name, erstelltAm: new Date().toISOString() };
        await bereichSpeichern(bereich);
        const inventur = await inventurLaden(inventurID);
        if (inventur) {
            inventur.bearbeitetAm = new Date().toISOString();
            inventur.letzterBereichID = bereich.id;
            await inventurSpeichern(inventur);
        }
        await bereichsverwaltungOeffnen(inventurID);
    } catch (error) {
        console.error(error);
        alert("Der Bereich konnte nicht gespeichert werden.");
    }
}

async function bereichBearbeiten(inventurID, bereichID) {
    try {
        await inventurAktivPruefen(inventurID);
        const bereich = await bereichLaden(bereichID);
        if (!bereich || bereich.inventurID !== inventurID) return;
        const dialog = document.createElement("dialog");
        dialog.className = "edit-dialog";
        const titel = document.createElement("h2");
        titel.textContent = "Bereich bearbeiten";
        const eingabe = document.createElement("input");
        eingabe.type = "text";
        eingabe.value = bereich.name;
        eingabe.maxLength = 100;
        eingabe.className = "edit-input";
        eingabe.setAttribute("aria-label", "Bereichsname");
        const hinweis = document.createElement("p");
        hinweis.className = "edit-error";
        hinweis.hidden = true;
        hinweis.setAttribute("role", "alert");
        const speichern = document.createElement("button");
        speichern.type = "button";
        speichern.className = "primary-button";
        speichern.textContent = "Speichern";
        const loeschen = document.createElement("button");
        loeschen.type = "button";
        loeschen.className = "danger-button";
        loeschen.textContent = "Löschen";
        const abbrechen = document.createElement("button");
        abbrechen.type = "button";
        abbrechen.className = "secondary-button";
        abbrechen.textContent = "Abbrechen";
        speichern.addEventListener("click", async () => {
            const neuerName = eingabe.value.trim();
            if (!neuerName) {
                hinweis.textContent = "Bitte einen Bereichsnamen eingeben.";
                hinweis.hidden = false;
                return;
            }
            try {
                const bereiche = await bereicheLaden(inventurID);
                if (bereiche.some(b => b.id !== bereichID && namenGleich(b.name, neuerName))) {
                    hinweis.textContent = "Dieser Bereichsname existiert bereits.";
                    hinweis.hidden = false;
                    return;
                }
                speichern.disabled = true;
                bereich.name = neuerName;
                await bereichSpeichern(bereich);
                const inventur = await inventurLaden(inventurID);
                if (inventur) {
                    inventur.bearbeitetAm = new Date().toISOString();
                    await inventurSpeichern(inventur);
                }
                dialog.close();
                await bereichsverwaltungOeffnen(inventurID);
            } catch (error) {
                console.error(error);
                hinweis.textContent = "Der Bereich konnte nicht gespeichert werden.";
                hinweis.hidden = false;
            } finally {
                speichern.disabled = false;
            }
        });
        eingabe.addEventListener("keydown", event => {
            if (event.key === "Enter") {
                event.preventDefault();
                if (!speichern.disabled) speichern.click();
            }
        });
        loeschen.addEventListener("click", () => {
            dialog.close();
            bereichMitBestaetigungLoeschen(inventurID, bereichID);
        });
        abbrechen.addEventListener("click", () => dialog.close());
        dialog.addEventListener("close", () => dialog.remove());
        dialog.append(titel, eingabe, hinweis, speichern, loeschen, abbrechen);
        document.body.appendChild(dialog);
        dialog.showModal();
    } catch (error) {
        console.error(error);
        alert("Der Bereich konnte nicht geöffnet werden.");
    }
}

async function bereichMitBestaetigungLoeschen(inventurID, bereichID) {
    try {
        await inventurAktivPruefen(inventurID);
        const bereich = await bereichLaden(bereichID);
        if (!bereich || bereich.inventurID !== inventurID) return;
        if (!confirm(`Möchtest du den Bereich "${bereich.name}" wirklich löschen?\n\nDieser Vorgang kann nicht rückgängig gemacht werden.`)) return;
        await bereichLoeschen(bereichID);
        const inventur = await inventurLaden(inventurID);
        if (inventur) {
            inventur.bearbeitetAm = new Date().toISOString();
            if (inventur.letzterBereichID === bereichID) inventur.letzterBereichID = null;
            await inventurSpeichern(inventur);
        }
        await bereichsverwaltungOeffnen(inventurID);
    } catch (error) {
        console.error(error);
        alert("Der Bereich konnte nicht gelöscht werden.");
    }
}

// Erfassungsmaske: nur die Navigation wird umgebaut.
async function erfassungOeffnen(inventurID) {
    try {
        const inventur = await inventurLaden(inventurID);
        const bereiche = (await bereicheLaden(inventurID)).sort(bereicheSortieren);
        if (!inventur || !bereiche.length) return alert("Bitte zuerst einen Bereich anlegen.");
        const nurLesen = inventur.status !== "Aktiv";
        mainElement.replaceChildren();
        mainElement.classList.remove("area-management-screen");
        document.body.classList.remove("area-management-active");
        document.querySelector(".app-header").hidden = true;
        mainElement.classList.add("capture-screen");
        document.body.classList.add("capture-active");

        const zurueck = document.createElement("button");
        zurueck.type = "button";
        zurueck.className = "capture-back";
        zurueck.textContent = "‹";
        zurueck.title = "Bereiche verwalten";
        zurueck.setAttribute("aria-label", "Zurück zur Bereichsverwaltung");
        zurueck.addEventListener("click", () => bereichsverwaltungOeffnen(inventurID));

        const karte = document.createElement("section");
        karte.className = "card capture-navigation-card";
        const kopf = document.createElement("div");
        kopf.className = "capture-navigation";
        const titel = document.createElement("h2");
        titel.textContent = "Inventur";
        const auswahl = document.createElement("select");
        auswahl.setAttribute("aria-label", "Bereich auswählen");
        for (const bereich of bereiche) {
            const option = document.createElement("option");
            option.value = bereich.id;
            option.textContent = bereich.name;
            auswahl.appendChild(option);
        }
        const letzter = bereiche.find(b => b.id === inventur.letzterBereichID);
        auswahl.value = letzter ? letzter.id : bereiche[0].id;
        auswahl.addEventListener("change", async () => {
            inventur.letzterBereichID = auswahl.value;
            try { await inventurSpeichern(inventur); }
            catch (error) { console.error(error); alert("Die Bereichsauswahl konnte nicht gespeichert werden."); }
        });
        const rueckgaengigButton = document.createElement("button");
        rueckgaengigButton.type = "button";
        rueckgaengigButton.className = "undo-button";
        rueckgaengigButton.innerHTML = '<span class="undo-icon" aria-hidden="true">↩</span><span>Rückgängig</span>';
        rueckgaengigButton.title = "Letzte Buchung rückgängig";
        rueckgaengigButton.setAttribute("aria-label", "Letzte Buchung rückgängig machen");
        kopf.append(
            zurueck,
            titel,
            auswahl,
            settingsButton
        );
        karte.appendChild(kopf);
        mainElement.appendChild(karte);

        // Behälter-Schnellauswahl: bisherige sechs sichtbare Positionen beibehalten.
        const schnellwahlKarte = document.createElement("section");
        schnellwahlKarte.className = "card capture-quick-panel";
        const schnellwahlKopf = document.createElement("div");
        schnellwahlKopf.className = "quick-header";
        const schnellwahlTitel = document.createElement("h2");
        schnellwahlTitel.textContent = "Behälter-Schnellauswahl";
        const modusBereich = document.createElement("label");
        modusBereich.className = "quick-mode";
        const modusText = document.createElement("span");
        modusText.textContent = "Letzte";
        const modusSchalter = document.createElement("input");
        modusSchalter.type = "checkbox";
        modusSchalter.setAttribute("aria-label", "Modus Größte Mengen aktivieren");
        modusBereich.append(modusText, modusSchalter);
        const refreshButton = document.createElement("button");
        refreshButton.type = "button";
        refreshButton.className = "quick-refresh";
        refreshButton.textContent = "↻";
        refreshButton.title = "Schnellauswahl aktualisieren";
        refreshButton.setAttribute("aria-label", "Schnellauswahl aktualisieren");
        const schnellwahlRaster = document.createElement("div");
        schnellwahlRaster.className = "quick-grid";
        schnellwahlKopf.append(schnellwahlTitel, modusBereich, refreshButton);
        schnellwahlKarte.append(schnellwahlKopf, schnellwahlRaster);
        mainElement.appendChild(schnellwahlKarte);

        // ==========================================
        // MARK: MENGEN-SCHNELLAUSWAHL
        // ==========================================

        // Aktuelle Auswahl
        let schnellMenge = 1;
        let schnellMinus = false;

        // Container erstellen
        const mengenKarte = document.createElement("section");
        mengenKarte.className = "capture-quantity-panel";

        // Minus-Schaltfläche
        const schnellMinusButton = document.createElement("button");

        schnellMinusButton.type = "button";
        schnellMinusButton.className = "quantity-minus";
        schnellMinusButton.textContent = "−";
        schnellMinusButton.setAttribute(
            "aria-label",
            "Minus-Modus umschalten"
        );
        schnellMinusButton.setAttribute(
            "aria-pressed",
            "false"
        );

        // Raster für die zehn Mengen
        const mengenRaster = document.createElement("div");
        mengenRaster.className = "quantity-grid";

        // Mengen-Schaltflächen erstellen
        const mengenButtons = [];

        for (let wert = 1; wert <= 10; wert++) {

            const button = document.createElement("button");

            button.type = "button";
            button.className = "quantity-button";
            button.dataset.menge = String(wert);

            button.addEventListener("click", () => {

                schnellMenge = wert;

                mengenAuswahlAktualisieren();
            });

            mengenButtons.push(button);
            mengenRaster.appendChild(button);
        }

        // Minus-Modus umschalten
        schnellMinusButton.addEventListener("click", () => {

            schnellMinus = !schnellMinus;

            mengenAuswahlAktualisieren();
        });

        // Darstellung aktualisieren
        function mengenAuswahlAktualisieren() {

            schnellMinusButton.classList.toggle(
                "active",
                schnellMinus
            );

            schnellMinusButton.setAttribute(
                "aria-pressed",
                String(schnellMinus)
            );

            mengenButtons.forEach(button => {

                const wert = Number(button.dataset.menge);

                button.textContent =
                    (schnellMinus ? "−" : "+") + wert;

                const ausgewaehlt = wert === schnellMenge;

                button.classList.toggle(
                    "selected",
                    ausgewaehlt
                );

                button.setAttribute(
                    "aria-pressed",
                    String(ausgewaehlt)
                );
            });
        }

        // Elemente zusammensetzen
        mengenKarte.append(
            schnellMinusButton,
            mengenRaster
        );

        // Direkt unter der Behälter-Schnellauswahl einfügen
        mainElement.appendChild(mengenKarte);

        // Standardauswahl anzeigen
        mengenAuswahlAktualisieren();
        
        // ==========================================
        // DIREKTE SCHNELLAUSWAHL-BUCHUNG
        // ==========================================

        // ==========================================
        // SCHNELLAUSWAHL-SPERRZEIT
        // ==========================================

        let schnellBuchungLaeuft = false;

        // Gespeicherte Sperrzeit laden
        // Standardwert: 200 ms

        function sperrzeitLaden() {

            const gespeichert = localStorage.getItem(
                "inventur_sperrzeit"
            );

            if (gespeichert === null) {
                return 200;
            }

            const wert = Number(gespeichert);

            if (
                !Number.isInteger(wert) ||
                wert < 0 ||
                wert > 1000 ||
                wert % 50 !== 0
            ) {
                return 200;
            }

            return wert;
        }

        let schnellSperrzeit = sperrzeitLaden();
        let schnellGesperrtBis = 0;
        let schnellSperrTimer = null;

        function schnellSperreBeenden() {

            if (schnellSperrTimer !== null) {
                clearTimeout(schnellSperrTimer);
                schnellSperrTimer = null;
            }

            schnellGesperrtBis = 0;

            schnellwahlRaster.classList.remove("quick-locked");

            refreshButton.disabled = false;
        }

        function schnellSperreStarten() {

            // Aktuelle Einstellung vor jeder neuen Sperrzeit laden
            schnellSperrzeit = sperrzeitEinstellungLaden();
            
            if (schnellSperrzeit === 0) {
                return;
            }

            schnellGesperrtBis = performance.now() + schnellSperrzeit;

            schnellwahlRaster.classList.add("quick-locked");

            refreshButton.disabled = true;

            schnellSperrTimer = setTimeout(() => {
                schnellSperreBeenden();
            }, schnellSperrzeit);
        }
        async function schnellBuchen(behaelterNummer, button) {

            if (
                schnellBuchungLaeuft ||
                performance.now() < schnellGesperrtBis
            ) {
                return;
            }

            schnellBuchungLaeuft = true;

            const bereichID = auswahl.value;

            const menge = schnellMinus
                ? -schnellMenge
                : schnellMenge;

            const alleButtons =
                schnellwahlRaster.querySelectorAll(".quick-button");

            alleButtons.forEach(element => {
                element.disabled = true;
            });

            try {

                await buchungDurchfuehren(
                    inventurID,
                    bereichID,
                    behaelterNummer,
                    menge
                );

                // Erfolgreiche Buchung

                button.classList.add("booking-success");
                schnellSperreStarten();
                
                await historieAktualisieren(
                    inventurID,
                    bereichID,
                    historieInhalt,
                    true
                );

                // Nach erfolgreicher negativer Buchung
                // wieder in den Plus-Modus wechseln

                if (schnellMinus) {
                    schnellMinus = false;
                    mengenAuswahlAktualisieren();
                }

            } catch (error) {

                console.error(error);

                button.classList.add("booking-error");

                alert(error.message);

            } finally {

                setTimeout(() => {

                    button.classList.remove(
                        "booking-success",
                        "booking-error"
                    );

                }, 300);

                alleButtons.forEach(element => {

                    if (!element.classList.contains("quick-empty")) {
                        element.disabled = false;
                    }
                });

                schnellBuchungLaeuft = false;
            }
        }
        
        async function schnellwahlAnzeigen(bereichID) {
            const gespeichert = await schnellauswahlLaden(bereichID);
            const positionen = gespeichert?.positionen ?? Array(15).fill(null);
            const modus = gespeichert?.modus ?? "Letzte";
            modusSchalter.checked = modus === "Top";
            modusText.textContent = modus;
            schnellwahlRaster.replaceChildren();
            for (let index = 0; index < 15; index++) {
                const behaelter = positionen[index];
                const button = document.createElement("button");
                button.type = "button";
                button.className = "quick-button";
                if (behaelter) {

                    button.textContent = behaelter;

                    button.addEventListener("click", async () => {

                        await schnellBuchen(behaelter, button);

                    });

                } else {
                    button.textContent = "";
                    button.disabled = true;
                    button.classList.add("quick-empty");
                }
                schnellwahlRaster.appendChild(button);
            }
        }
        modusSchalter.addEventListener("change", async () => {
            const bereichID = auswahl.value;
            const neuerModus = modusSchalter.checked ? "Top" : "Letzte";
            try {
                const gespeichert = await schnellauswahlLaden(bereichID);
                await schnellauswahlSpeichern(inventurID, bereichID,
                    gespeichert?.positionen ?? Array(15).fill(null), neuerModus);
                modusText.textContent = neuerModus;
            } catch (error) {
                console.error(error);
                alert("Der Modus konnte nicht gespeichert werden.");
                await schnellwahlAnzeigen(bereichID);
            }
        });
        refreshButton.addEventListener("click", async () => {
            const bereichID = auswahl.value;
            refreshButton.disabled = true;
            modusSchalter.disabled = true;
            try {
                const gespeichert = await schnellauswahlLaden(bereichID);
                const modus = gespeichert?.modus ?? "Letzte";
                const buchungen = (await bereichBuchungenLaden(bereichID))
                    .filter(b => b.inventurID === inventurID && !b.istRueckgaengig);
                const map = new Map();
                for (const buchung of buchungen) {
                    const nummer = buchung.behaelterNummer;
                    if (!map.has(nummer)) map.set(nummer, { nummer, bestand: 0, letzteBuchung: 0 });
                    const eintrag = map.get(nummer);
                    eintrag.bestand += buchung.menge;
                    eintrag.letzteBuchung = Math.max(eintrag.letzteBuchung, buchung.buchungsNummer);
                }
                const liste = [...map.values()];
                if (modus === "Letzte") {
                    liste.sort((a, b) => b.letzteBuchung - a.letzteBuchung);
                } else {
                    liste.sort((a, b) => b.bestand - a.bestand ||
                        a.nummer.localeCompare(b.nummer, "de-DE", { numeric: true }));
                }
                const positionen = Array.from({ length: 15 }, (_, i) => liste[i]?.nummer ?? null);
                await schnellauswahlSpeichern(inventurID, bereichID, positionen, modus);
                await schnellwahlAnzeigen(bereichID);
            } catch (error) {
                console.error(error);
                alert("Die Schnellauswahl konnte nicht aktualisiert werden.");
            } finally {
                refreshButton.disabled = false;
                modusSchalter.disabled = false;
            }
        });
        await schnellwahlAnzeigen(auswahl.value);

        // Manuelle Erfassung
        const erfassungsKarte = document.createElement("section");
        erfassungsKarte.className = "card capture-manual-panel";
        const erfassungsTitel = document.createElement("h2");
        erfassungsTitel.textContent = "Manuelle Erfassung";
        const formular = document.createElement("form");
        formular.className = "booking-form";
        const behaelterFeld = document.createElement("input");
        behaelterFeld.type = "text";
        behaelterFeld.inputMode = "numeric";
        behaelterFeld.placeholder = "Behälternummer";
        behaelterFeld.maxLength = 6;
        behaelterFeld.autocomplete = "off";
        behaelterFeld.required = true;
        behaelterFeld.addEventListener("input", () => {
            behaelterFeld.value = behaelterFeld.value.replace(/\D/g, "").slice(0, 6);
        });
        // Behälternummer beim Anwählen vollständig markieren
        behaelterFeld.addEventListener("focus", () => {
            behaelterFeld.select();
        });
        const mengenFeld = document.createElement("input");
        mengenFeld.type = "text";
        mengenFeld.inputMode = "numeric";
        mengenFeld.value = "1";
        mengenFeld.autocomplete = "off";
        mengenFeld.required = true;
        // Menge beim Anwählen vollständig markieren
        mengenFeld.addEventListener("focus", () => {
            mengenFeld.select();
        });
        const minusButton = document.createElement("button");
        minusButton.type = "button";
        minusButton.className = "secondary-button";
        minusButton.textContent = "±";
        minusButton.addEventListener("click", () => {

            const istNegativ = mengenFeld.value.startsWith("-");

            if (istNegativ) {
                mengenFeld.value = mengenFeld.value.slice(1);
            } else {
                mengenFeld.value = "-" + mengenFeld.value;
            }

            vorzeichenAktualisieren();
        });

        function vorzeichenAktualisieren() {

            const istNegativ = mengenFeld.value.startsWith("-");

            minusButton.classList.toggle(
                "manual-minus-active",
                istNegativ
            );

            minusButton.setAttribute(
                "aria-pressed",
                String(istNegativ)
            );
        }

        // Auch bei manueller Änderung aktualisieren
        mengenFeld.addEventListener(
            "input",
            vorzeichenAktualisieren
        );

        // Ausgangszustand
        vorzeichenAktualisieren();
        const buchenButton = document.createElement("button");
        buchenButton.type = "submit";
        buchenButton.className = "primary-button";
        buchenButton.textContent = "Buchen";
        // Kompakte Eingabe: Rückgängig direkt neben dem Vorzeichen.
        // Beide Schaltflächen behalten ihre vorhandenen Event-Listener.
        formular.append(behaelterFeld, mengenFeld, minusButton, rueckgaengigButton, buchenButton);
        const manuellerKopf = document.createElement("div");
        manuellerKopf.className = "manual-entry-header";
        manuellerKopf.append(erfassungsTitel);
        erfassungsKarte.append(manuellerKopf, formular);
        mainElement.appendChild(erfassungsKarte);

        const historieKarte = document.createElement("section");
        historieKarte.className = "card capture-history-panel";
        const historieTitel = document.createElement("h2");
        historieTitel.textContent = "Letzte Buchungen";
        const historieInhalt = document.createElement("div");
        historieInhalt.className = "booking-history";
        historieKarte.append(historieTitel, historieInhalt);
        mainElement.appendChild(historieKarte);

        // ==========================================
        // IOS NAVIGATION UNTEN
        // ==========================================

        const untereNavigation = document.createElement("nav");
        untereNavigation.className = "bottom-navigation";

        const erfassungTab = document.createElement("button");
        erfassungTab.type = "button";
        erfassungTab.className = "bottom-tab active";
        erfassungTab.innerHTML = `
            <span class="tab-icon">▦</span>
            <span>Erfassung</span>
        `;

        const historieTab = document.createElement("button");
        historieTab.type = "button";
        historieTab.className = "bottom-tab";
        historieTab.innerHTML = `
            <span class="tab-icon">◷</span>
            <span>Historie</span>
        `;

        const auswertungTab = document.createElement("button");
        auswertungTab.type = "button";
        auswertungTab.className = "bottom-tab";
        auswertungTab.innerHTML = `
            <span class="tab-icon">▥</span>
            <span>Auswertung</span>
        `;

        // Bestandsauswertung: getrennte Ansicht, keine Buchungen verändern.
        const auswertungKarte = document.createElement("section");
        auswertungKarte.className = "card capture-evaluation-panel";
        auswertungKarte.hidden = true;
        const auswertungTitel = document.createElement("h2");
        auswertungTitel.textContent = "Bestandsauswertung";
        // ==========================================
        // AUSWERTUNG: FILTER
        // ==========================================

        const filterBereich = document.createElement("div");
        filterBereich.className = "evaluation-filters";

        // Bereichsauswahl

        const bereichFilter = document.createElement("select");
        bereichFilter.setAttribute(
            "aria-label",
            "Auswertungsbereich auswählen"
        );

        const alleOption = document.createElement("option");
        alleOption.value = "";
        alleOption.textContent = "Alle Bereiche";

        bereichFilter.appendChild(alleOption);

        for (const bereich of bereiche) {

            const option = document.createElement("option");

            option.value = bereich.id;
            option.textContent = bereich.name;

            bereichFilter.appendChild(option);
        }

        // Behältersuche

        const behaelterSuche = document.createElement("input");

        behaelterSuche.type = "search";
        // Numerische Tastatur auf dem iPhone
        behaelterSuche.inputMode = "numeric";

        // Nur Ziffern für Behälternummern
        behaelterSuche.pattern = "[0-9]*";
        behaelterSuche.placeholder = "Behälter suchen";
        behaelterSuche.setAttribute(
            "aria-label",
            "Nach Behälternummer suchen"
        );

        behaelterSuche.autocomplete = "off";

        behaelterSuche.addEventListener("input", () => {
            const bereinigt = behaelterSuche.value.replace(/\D/g, "");

            if (behaelterSuche.value !== bereinigt) {
                behaelterSuche.value = bereinigt;
            }
        });
        
        filterBereich.append(
            bereichFilter,
            behaelterSuche
        );
        
        // ==========================================
        // MARK: CSV-EXPORT SCHALTFLÄCHE
        // ==========================================

        const csvExportButton = document.createElement("button");

        csvExportButton.type = "button";
        csvExportButton.className = "primary-button";
        csvExportButton.textContent = "CSV exportieren";

        // ==========================================
        // EXCEL-EXPORT SCHALTFLÄCHE
        // ==========================================

        const excelExportButton = document.createElement("button");

        excelExportButton.type = "button";
        excelExportButton.className = "primary-button";
        excelExportButton.textContent = "Excel exportieren";

        excelExportButton.style.marginBottom = "10px";
        
        csvExportButton.style.marginBottom = "10px";
        
        const auswertungInfo = document.createElement("p");
        auswertungInfo.className = "evaluation-summary";
        const auswertungInhalt = document.createElement("div");
        auswertungInhalt.className = "evaluation-content";
        // Export-Schaltflächen gruppieren

        const exportButtons = document.createElement("div");
        exportButtons.className = "export-buttons";

        exportButtons.append(
            csvExportButton,
            excelExportButton
        );

        auswertungKarte.append(
            auswertungTitel,
            filterBereich,
            auswertungInfo,
            exportButtons,
            auswertungInhalt
        );
        mainElement.appendChild(auswertungKarte);

        let aktuelleExportZeilen = [];
        
        async function auswertungAktualisieren() {
            const buchungen = await buchungenLaden(inventurID);
            const bestaende = new Map();
            const bereichNamen = new Map(bereiche.map(b => [b.id, b.name]));
            for (const buchung of buchungen) {
                if (buchung.istRueckgaengig || !bereichNamen.has(buchung.bereichID)) continue;
                const key = JSON.stringify([buchung.bereichID, buchung.behaelterNummer]);
                if (!bestaende.has(key)) {
                    bestaende.set(key, {
                        bereichID: buchung.bereichID,
                        bereich: bereichNamen.get(buchung.bereichID),
                        nummer: buchung.behaelterNummer,
                        bestand: 0
                    });
                }
                const eintrag = bestaende.get(key);
                const neuerBestand = eintrag.bestand + buchung.menge;
                if (!Number.isSafeInteger(neuerBestand)) throw new Error("Zahlenüberlauf bei der Auswertung.");
                eintrag.bestand = neuerBestand;
            }
            const ausgewaehlterBereich = bereichFilter.value;

            const suchtext = behaelterSuche.value.trim();

            const zeilen = [...bestaende.values()]

                .filter(eintrag => {

                    const bereichPasst =
                        !ausgewaehlterBereich ||
                        eintrag.bereichID === ausgewaehlterBereich;

                    const behaelterPasst =
                        !suchtext ||
                        eintrag.nummer.includes(suchtext);

                    return bereichPasst && behaelterPasst;
                })

                .sort((a, b) => {

                    return a.bereich.localeCompare(
                        b.bereich,
                        "de-DE",
                        { numeric: true }
                    ) ||

                    a.nummer.localeCompare(
                        b.nummer,
                        "de-DE",
                        { numeric: true }
                    );
                });
            
            aktuelleExportZeilen = zeilen.map(eintrag => ({
                bereich: eintrag.bereich,
                nummer: eintrag.nummer,
                bestand: eintrag.bestand
            }));
            
            const gesamt = zeilen.reduce((summe, zeile) => summe + zeile.bestand, 0);
            if (!Number.isSafeInteger(gesamt)) throw new Error("Zahlenüberlauf bei der Gesamtsumme.");
            auswertungInfo.textContent = `${zeilen.length} Behälterpositionen · Gesamtbestand: ${gesamt}`;
            auswertungInhalt.replaceChildren();
            if (!zeilen.length) {
                const leer = document.createElement("div");
                leer.className = "empty-state";
                leer.textContent = "Noch keine aktiven Buchungen vorhanden.";
                auswertungInhalt.appendChild(leer);
                return;
            }
            const tabelle = document.createElement("table");
            tabelle.className = "history-table evaluation-table";
            const thead = document.createElement("thead");
            const kopfzeile = document.createElement("tr");
            for (const text of ["Bereich", "Behälter", "Bestand"]) {
                const th = document.createElement("th");
                th.textContent = text;
                kopfzeile.appendChild(th);
            }
            thead.appendChild(kopfzeile);
            const tbody = document.createElement("tbody");
            for (const eintrag of zeilen) {
                const tr = document.createElement("tr");
                for (const wert of [eintrag.bereich, eintrag.nummer, String(eintrag.bestand)]) {
                    const td = document.createElement("td");
                    td.textContent = wert;
                    tr.appendChild(td);
                }
                tbody.appendChild(tr);
            }
            tabelle.append(thead, tbody);
            auswertungInhalt.appendChild(tabelle);
        }

        // ==========================================
        // AUSWERTUNGSFILTER AKTUALISIEREN
        // ==========================================

        bereichFilter.addEventListener("change", async () => {

            try {
                await auswertungAktualisieren();
            } catch (error) {
                console.error(error);
                alert("Die Auswertung konnte nicht aktualisiert werden.");
            }
        });

        behaelterSuche.addEventListener("input", async () => {

            try {
                await auswertungAktualisieren();
            } catch (error) {
                console.error(error);
            }
        });
        
        // Schritt 46.1: Exportbereich unabhängig von Auswertungsfiltern wählen.
        function exportBereichWaehlen() {
            return new Promise(resolve => {
                const dialog = document.createElement("dialog");
                dialog.className = "edit-dialog export-dialog";
                const titel = document.createElement("h2");
                titel.textContent = "Exportumfang auswählen";
                const label = document.createElement("label");
                label.textContent = "Welche Daten exportieren?";
                label.className = "export-scope-label";
                const auswahlExport = document.createElement("select");
                auswahlExport.className = "export-scope-select";
                auswahlExport.setAttribute("aria-label", "Exportumfang");
                const alle = document.createElement("option");
                alle.value = "";
                alle.textContent = "Gesamte Inventur";
                auswahlExport.appendChild(alle);
                for (const bereich of bereiche) {
                    const option = document.createElement("option");
                    option.value = bereich.id;
                    option.textContent = bereich.name;
                    auswahlExport.appendChild(option);
                }
                const hinweis = document.createElement("p");
                hinweis.className = "settings-hint";
                hinweis.textContent = "Die Filter und die Suche der Auswertung beeinflussen den Export nicht.";
                const starten = document.createElement("button");
                starten.type = "button";
                starten.className = "primary-button";
                starten.textContent = "Export starten";
                const abbrechen = document.createElement("button");
                abbrechen.type = "button";
                abbrechen.className = "secondary-button";
                abbrechen.textContent = "Abbrechen";
                let ergebnis = null;
                starten.addEventListener("click", () => {
                    ergebnis = auswahlExport.value;
                    dialog.close();
                });
                abbrechen.addEventListener("click", () => dialog.close());
                dialog.addEventListener("close", () => {
                    dialog.remove();
                    resolve(ergebnis);
                }, { once: true });
                dialog.append(titel, label, auswahlExport, hinweis, starten, abbrechen);
                document.body.appendChild(dialog);
                dialog.showModal();
            });
        }

        async function exportBestaendeLaden(bereichID) {
            const buchungen = await buchungenLaden(inventurID);
            const namen = new Map(bereiche.map(b => [b.id, b.name]));
            const map = new Map();
            for (const buchung of buchungen) {
                if (buchung.istRueckgaengig || !namen.has(buchung.bereichID)) continue;
                if (bereichID && buchung.bereichID !== bereichID) continue;
                const key = JSON.stringify([buchung.bereichID, buchung.behaelterNummer]);
                if (!map.has(key)) {
                    map.set(key, {
                        bereich: namen.get(buchung.bereichID),
                        nummer: buchung.behaelterNummer,
                        bestand: 0
                    });
                }
                const eintrag = map.get(key);
                eintrag.bestand += buchung.menge;
                if (!Number.isSafeInteger(eintrag.bestand)) throw new Error("Zahlenüberlauf beim Export.");
            }
            return [...map.values()].sort((a, b) =>
                a.bereich.localeCompare(b.bereich, "de-DE", { numeric: true }) ||
                a.nummer.localeCompare(b.nummer, "de-DE", { numeric: true })
            );
        }

        // Gemeinsame Historienbasis für CSV und Excel.
        async function exportHistorieLaden(bereichID) {
            const buchungen = await buchungenLaden(inventurID);
            const namen = new Map(bereiche.map(b => [b.id, b.name]));
            return buchungen
                .filter(b => namen.has(b.bereichID) && (!bereichID || b.bereichID === bereichID))
                .map(b => ({
                    bereich: namen.get(b.bereichID),
                    nummer: String(b.behaelterNummer),
                    menge: b.menge,
                    buchungsNummer: b.buchungsNummer,
                    zeitpunkt: b.zeitpunkt,
                    status: b.istRueckgaengig ? "Zurückgenommen" : "Aktiv",
                    rueckgaengigAm: b.rueckgaengigAm || ""
                }))
                .sort((a, b) =>
                    a.bereich.localeCompare(b.bereich, "de-DE", { numeric: true }) ||
                    a.nummer.localeCompare(b.nummer, "de-DE", { numeric: true }) ||
                    a.buchungsNummer - b.buchungsNummer
                );
        }

        function exportZeitFormatieren(iso) {
            if (!iso) return "";
            const datum = new Date(iso);
            if (Number.isNaN(datum.getTime())) return "";
            return datum.toLocaleString("de-DE", { hour12: false });
        }

        function exportDateiName(typ, bereichID, endung) {
            const bereich = bereiche.find(b => b.id === bereichID);
            const umfang = bereich ? bereich.name : "Gesamte_Inventur";
            const sicher = umfang.normalize("NFKD").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 50);
            const datum = new Date().toLocaleDateString("sv-SE");
            return `Inventur_${typ}_${sicher}_${datum}.${endung}`;
        }

        // ==========================================
        // EXCEL-EXPORT
        // ==========================================

        excelExportButton.addEventListener("click", async () => {
            const bereichID = await exportBereichWaehlen();
            if (bereichID === null) return;
            try {
                if (typeof XLSX === "undefined") throw new Error("Die Excel-Bibliothek wurde nicht geladen.");
                const [ergebnisse, historie] = await Promise.all([
                    exportBestaendeLaden(bereichID), exportHistorieLaden(bereichID)
                ]);
                const bestandsDaten = [["Bereich", "Behälternummer", "Bestand"]];
                for (const e of ergebnisse) bestandsDaten.push([e.bereich, String(e.nummer), e.bestand]);
                const summe = ergebnisse.reduce((sum, e) => sum + e.bestand, 0);
                if (!Number.isSafeInteger(summe)) throw new Error("Ungültige Gesamtsumme.");
                bestandsDaten.push(["Gesamtsumme", "", summe]);
                const bestandsBlatt = XLSX.utils.aoa_to_sheet(bestandsDaten);
                for (let i = 0; i < ergebnisse.length; i++) {
                    bestandsBlatt[`B${i + 2}`] = { t: "s", v: String(ergebnisse[i].nummer) };
                }
                bestandsBlatt["!cols"] = [{ wch: 28 }, { wch: 22 }, { wch: 16 }];
                bestandsBlatt["!autofilter"] = { ref: `A1:C${ergebnisse.length + 1}` };

                const historieDaten = [[
                    "Bereich", "Behälternummer", "Menge", "Buchungsnummer",
                    "Buchungszeitpunkt", "Status", "Rücknahmezeitpunkt"
                ]];
                for (const h of historie) {
                    historieDaten.push([
                        h.bereich, h.nummer, h.menge, h.buchungsNummer,
                        exportZeitFormatieren(h.zeitpunkt), h.status,
                        exportZeitFormatieren(h.rueckgaengigAm)
                    ]);
                }
                const historieBlatt = XLSX.utils.aoa_to_sheet(historieDaten);
                for (let i = 0; i < historie.length; i++) {
                    historieBlatt[`B${i + 2}`] = { t: "s", v: historie[i].nummer };
                }
                historieBlatt["!cols"] = [
                    { wch: 28 }, { wch: 22 }, { wch: 12 }, { wch: 18 },
                    { wch: 23 }, { wch: 20 }, { wch: 23 }
                ];
                historieBlatt["!autofilter"] = { ref: `A1:G${historie.length + 1}` };

                const mappe = XLSX.utils.book_new();
                XLSX.utils.book_append_sheet(mappe, bestandsBlatt, "Inventurergebnis");
                XLSX.utils.book_append_sheet(mappe, historieBlatt, "Buchungshistorie");
                XLSX.writeFile(mappe, exportDateiName("Export", bereichID, "xlsx"), { bookType: "xlsx" });
            } catch (error) {
                console.error(error);
                alert("Der Excel-Export konnte nicht erstellt werden: " + error.message);
            }
        });

        function ansichtWechseln(ziel) {
            erfassungTab.classList.toggle("active", ziel === "erfassung");
            historieTab.classList.toggle("active", ziel === "historie");
            auswertungTab.classList.toggle("active", ziel === "auswertung");
            schnellwahlKarte.hidden = ziel !== "erfassung";
            erfassungsKarte.hidden = ziel !== "erfassung";
            mengenKarte.hidden = ziel !== "erfassung";
            historieKarte.hidden = ziel === "auswertung";
            historieKarte.classList.toggle("history-fullscreen", ziel === "historie");
            auswertungKarte.hidden = ziel !== "auswertung";
        }


        historieTab.addEventListener("click", () => ansichtWechseln("historie"));
        erfassungTab.addEventListener("click", () => ansichtWechseln("erfassung"));
        auswertungTab.addEventListener("click", async () => {
            try {
                await auswertungAktualisieren();
                ansichtWechseln("auswertung");
            } catch (error) {
                console.error(error);
                alert("Die Bestandsauswertung konnte nicht geladen werden: " + error.message);
            }
        });
        
        // ==========================================
        // CSV-EXPORT
        // ==========================================

        csvExportButton.addEventListener("click", async () => {
            const bereichID = await exportBereichWaehlen();
            if (bereichID === null) return;
            try {
                const [ergebnisse, historie] = await Promise.all([
                    exportBestaendeLaden(bereichID), exportHistorieLaden(bereichID)
                ]);
                // CSV-Formeln verhindern, ohne führende Nullen zu verändern.
                function csvZelle(wert) {
                    let text = String(wert ?? "");
                    if (/^[\s]*[=+\-@]/.test(text)) text = "'" + text;
                    return '"' + text.replace(/"/g, '""') + '"';
                }
                function csvText(zeilen) {
                    return "\uFEFF" + zeilen.map(z => z.map(csvZelle).join(";")).join("\r\n");
                }
                function downloadCsv(zeilen, name) {
                    const url = URL.createObjectURL(new Blob([csvText(zeilen)], {
                        type: "text/csv;charset=utf-8"
                    }));
                    const link = document.createElement("a");
                    link.href = url;
                    link.download = name;
                    document.body.appendChild(link);
                    link.click();
                    link.remove();
                    setTimeout(() => URL.revokeObjectURL(url), 60000);
                }
                const bestandZeilen = [["Bereich", "Behälternummer", "Bestand"]];
                for (const e of ergebnisse) bestandZeilen.push([e.bereich, e.nummer, e.bestand]);
                const historieZeilen = [[
                    "Bereich", "Behälternummer", "Menge", "Buchungsnummer",
                    "Buchungszeitpunkt", "Status", "Rücknahmezeitpunkt"
                ]];
                for (const h of historie) historieZeilen.push([
                    h.bereich, h.nummer, h.menge, h.buchungsNummer,
                    exportZeitFormatieren(h.zeitpunkt), h.status,
                    exportZeitFormatieren(h.rueckgaengigAm)
                ]);
                downloadCsv(bestandZeilen, exportDateiName("Inventurergebnis", bereichID, "csv"));
                downloadCsv(historieZeilen, exportDateiName("Buchungshistorie", bereichID, "csv"));
            } catch (error) {
                console.error(error);
                alert("Der CSV-Export konnte nicht erstellt werden: " + error.message);
            }
        });

        untereNavigation.append(
            erfassungTab,
            historieTab,
            auswertungTab
        );

        mainElement.appendChild(untereNavigation);
        if (nurLesen) {
            schnellwahlKarte.hidden = true;
            mengenKarte.hidden = true;
            erfassungsKarte.hidden = true;
            rueckgaengigButton.disabled = true;
            refreshButton.disabled = true;
            modusSchalter.disabled = true;
            erfassungTab.disabled = true;
            const statusHinweis = document.createElement("p");
            statusHinweis.className = "empty-state";
            statusHinweis.textContent = "Diese Inventur ist abgeschlossen. Historie und Auswertung sind verfügbar.";
            auswertungKarte.appendChild(statusHinweis);
            // Auswertung als Startansicht für abgeschlossene Inventuren.
            await auswertungAktualisieren();
            ansichtWechseln("auswertung");
        }
        
        // ==========================================
        // MARK: MANUELLE BUCHUNG MIT VISUELLER RÜCKMELDUNG
        // ==========================================

        formular.addEventListener("submit", async event => {

            event.preventDefault();

            const behaelterNummer = behaelterFeld.value.trim();
            const menge = Number(mengenFeld.value);

            // Behälternummer prüfen

            if (!/^\d{1,6}$/.test(behaelterNummer)) {
                alert("Bitte eine gültige Behälternummer eingeben.");
                return;
            }

            // Menge prüfen

            if (!Number.isSafeInteger(menge) || menge === 0) {
                alert("Bitte eine gültige Ganzzahl eingeben.");
                return;
            }

            // Gleichzeitige Buchungen verhindern

            if (buchenButton.disabled) {
                return;
            }

            buchenButton.disabled = true;

            try {

                // Buchung dauerhaft speichern

                await buchungDurchfuehren(
                    inventurID,
                    auswahl.value,
                    behaelterNummer,
                    menge
                );

                // Erfolgreiche Buchung grün hervorheben

                buchenButton.classList.remove("booking-error");
                buchenButton.classList.add("booking-success");

                setTimeout(() => {
                    buchenButton.classList.remove("booking-success");
                }, 350);

                // Manuelle Menge zurücksetzen

                mengenFeld.value = "1";
                
                vorzeichenAktualisieren();


                // Historie aktualisieren

                await historieAktualisieren(
                    inventurID,
                    auswahl.value,
                    historieInhalt,
                    true
                );

            } catch (error) {

                console.error(error);

                // Fehlgeschlagene Buchung rot hervorheben

                buchenButton.classList.remove("booking-success");
                buchenButton.classList.add("booking-error");

                setTimeout(() => {
                    buchenButton.classList.remove("booking-error");
                }, 350);

                alert(error.message);

            } finally {

                buchenButton.disabled = false;
            }
        });
        rueckgaengigButton.addEventListener("click", async () => {
            if (rueckgaengigButton.disabled) return;
            rueckgaengigButton.disabled = true;
            buchenButton.disabled = true;
            try {
                schnellSperreBeenden();
                await letzteBuchungRueckgaengig(inventurID, auswahl.value);
                await historieAktualisieren(inventurID, auswahl.value, historieInhalt, true);
                rueckgaengigButton.classList.add("undo-success");
                setTimeout(() => rueckgaengigButton.classList.remove("undo-success"), 300);
            } catch (error) {
                console.error(error);
                rueckgaengigButton.classList.add("undo-error");
                setTimeout(() => rueckgaengigButton.classList.remove("undo-error"), 450);
                alert(error.message);
            } finally {
                rueckgaengigButton.disabled = nurLesen;

                buchenButton.disabled = false;
            }
        });
        await historieAktualisieren(inventurID, auswahl.value, historieInhalt);
        auswahl.addEventListener("change", async () => {
            
            schnellSperreBeenden();
            
            behaelterFeld.value = "";
            mengenFeld.value = "1";
            await schnellwahlAnzeigen(auswahl.value);
            await historieAktualisieren(inventurID, auswahl.value, historieInhalt);
        });
    } catch (error) {
        console.error(error);
        alert("Die Erfassungsmaske konnte nicht geöffnet werden.");
    }
}

async function historieAktualisieren(inventurID, bereichID, container, zumNeuesten = false) {
    const buchungen = await bereichBuchungenLaden(bereichID);
    const gefiltert = buchungen.filter(b => b.inventurID === inventurID)
        .sort((a, b) => b.buchungsNummer - a.buchungsNummer);
    container.replaceChildren();
    if (!gefiltert.length) {
        const leer = document.createElement("div");
        leer.className = "empty-state";
        leer.textContent = "Noch keine Buchungen vorhanden.";
        container.appendChild(leer);
        return;
    }
    const tabelle = document.createElement("table");
    tabelle.className = "history-table";
    const kopf = document.createElement("thead");
    const kopfZeile = document.createElement("tr");
    for (const text of ["Behälter", "Änderung", "Gesamt", "Uhrzeit"]) {
        const th = document.createElement("th");
        th.textContent = text;
        kopfZeile.appendChild(th);
    }
    kopf.appendChild(kopfZeile);
    const body = document.createElement("tbody");
    for (const buchung of gefiltert) {
        const zeile = document.createElement("tr");
        if (buchung.menge < 0 && !buchung.istRueckgaengig) {
            zeile.classList.add("negative-booking-row");
        }
        const werte = [
            buchung.behaelterNummer,
            buchung.menge > 0 ? "+" + buchung.menge : String(buchung.menge),
            String(buchung.gesamtbestandDanach),
            new Date(buchung.zeitpunkt).toLocaleTimeString("de-DE", { hour12: false })
        ];
        werte.forEach((wert, index) => {
            const zelle = document.createElement("td");
            zelle.textContent = wert;
            if (index === 1 && buchung.menge < 0) zelle.className = "negative-value";
            zeile.appendChild(zelle);
        });
        if (buchung.istRueckgaengig) zeile.className = "undone-booking";
        body.appendChild(zeile);
    }
    tabelle.append(kopf, body);
    container.appendChild(tabelle);
    // Neueste Buchung steht in der absteigend sortierten Historie oben.
    // Nur nach erfolgreicher Buchung/Rücknahme zurückspringen, nicht beim Lesen.
    if (zumNeuesten) container.scrollTop = 0;
}
