"use strict";

// Inventur-PWA: Inventur- und Bereichsverwaltung
const newInventoryButton = document.getElementById("newInventoryButton");
const settingsButton = document.getElementById("settingsButton");
const activeInventories = document.getElementById("activeInventories");
const mainElement = document.querySelector("main");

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
        activeInventories.replaceChildren();
        if (!aktive.length) {
            const leer = document.createElement("div");
            leer.className = "empty-state";
            leer.textContent = "Noch keine Inventuren vorhanden.";
            activeInventories.appendChild(leer);
            return;
        }
        for (const inventur of aktive) {
            const eintrag = document.createElement("button");
            eintrag.type = "button";
            eintrag.className = "inventory-entry";
            const info = document.createElement("div");
            const name = document.createElement("strong");
            name.textContent = inventur.name;
            const datum = document.createElement("small");
            datum.textContent = "Letzte Bearbeitung: " + new Date(inventur.bearbeitetAm).toLocaleString("de-DE");
            info.append(name, datum);
            const pfeil = document.createElement("span");
            pfeil.className = "entry-arrow";
            pfeil.textContent = "›";
            eintrag.append(info, pfeil);
            eintrag.addEventListener("click", () => bereichsverwaltungOeffnen(inventur.id));
            activeInventories.appendChild(eintrag);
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
settingsButton.addEventListener("click", () => {

    // Einstellungsdialog erstellen

    const dialog = document.createElement("dialog");
    dialog.className = "edit-dialog settings-dialog";

    const titel = document.createElement("h2");
    titel.textContent = "Einstellungen";

    // Sperrzeit

    const beschriftung = document.createElement("label");
    beschriftung.className = "settings-label";
    beschriftung.textContent = "Buchungssperrzeit";

    const wertAnzeige = document.createElement("strong");
    wertAnzeige.className = "settings-value";

    const regler = document.createElement("input");

    regler.type = "range";
    regler.min = "0";
    regler.max = "1000";
    regler.step = "50";

    regler.value = String(sperrzeitEinstellungLaden());

    regler.className = "settings-slider";

    wertAnzeige.textContent = regler.value + " ms";

    regler.addEventListener("input", () => {

        const wert = Number(regler.value);

        wertAnzeige.textContent = wert + " ms";

        // Sofort dauerhaft speichern

        try {
            localStorage.setItem(
                "inventur_sperrzeit",
                String(wert)
            );
        } catch (error) {
            console.error(error);
            alert("Die Einstellung konnte nicht gespeichert werden.");
        }
    });

    // Beschreibung

    const hinweis = document.createElement("p");

    hinweis.className = "settings-hint";

    hinweis.textContent =
        "Verhindert versehentliche Doppelbuchungen " +
        "über die Behälter-Schnellauswahl.";

    // Schließen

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

    // Elemente zusammensetzen

    dialog.append(
        titel,
        beschriftung,
        wertAnzeige,
        regler,
        hinweis,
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
        beschreibung.textContent = "Bereiche verwalten";
        karte.append(titel, beschreibung);
        mainElement.appendChild(karte);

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
        mainElement.appendChild(eingabeKarte);

        const liste = document.createElement("section");
        liste.className = "card";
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
            eintrag.addEventListener("click", () => bereichBearbeiten(inventurID, bereich.id));
            liste.appendChild(eintrag);
        }
        mainElement.appendChild(liste);
        const fertig = document.createElement("button");
        fertig.type = "button";
        fertig.className = "primary-button";
        fertig.textContent = "Fertig";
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
        mainElement.replaceChildren();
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
        rueckgaengigButton.textContent = "↶";
        rueckgaengigButton.title = "Letzte Buchung rückgängig";
        rueckgaengigButton.setAttribute("aria-label", "Letzte Buchung rückgängig machen");
        kopf.append(
            zurueck,
            titel,
            rueckgaengigButton,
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
                    historieInhalt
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
            const positionen = gespeichert?.positionen ?? Array(12).fill(null);
            const modus = gespeichert?.modus ?? "Letzte";
            modusSchalter.checked = modus === "Top";
            modusText.textContent = modus;
            schnellwahlRaster.replaceChildren();
            for (let index = 0; index < 12; index++) {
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
                    gespeichert?.positionen ?? Array(12).fill(null), neuerModus);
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
                const positionen = Array.from({ length: 12 }, (_, i) => liste[i]?.nummer ?? null);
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
        const mengenFeld = document.createElement("input");
        mengenFeld.type = "text";
        mengenFeld.inputMode = "numeric";
        mengenFeld.value = "1";
        mengenFeld.autocomplete = "off";
        mengenFeld.required = true;
        const minusButton = document.createElement("button");
        minusButton.type = "button";
        minusButton.className = "secondary-button";
        minusButton.textContent = "±";
        minusButton.addEventListener("click", () => {
            mengenFeld.value = mengenFeld.value.startsWith("-") ? mengenFeld.value.slice(1) : "-" + mengenFeld.value;
        });
        const buchenButton = document.createElement("button");
        buchenButton.type = "submit";
        buchenButton.className = "primary-button";
        buchenButton.textContent = "Buchen";
        formular.append(behaelterFeld, mengenFeld, minusButton, buchenButton);
        erfassungsKarte.append(erfassungsTitel, formular);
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

        auswertungTab.disabled = true;
        auswertungTab.title = "Auswertung folgt später";

        // Historie im Vollbild öffnen

        historieTab.addEventListener("click", () => {

            erfassungTab.classList.remove("active");
            historieTab.classList.add("active");

            schnellwahlKarte.hidden = true;
            erfassungsKarte.hidden = true;
            mengenKarte.hidden = true;

            historieKarte.classList.add("history-fullscreen");

            historieKarte.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });
        });

        // Zur Erfassung zurückkehren

        erfassungTab.addEventListener("click", () => {

            historieTab.classList.remove("active");
            erfassungTab.classList.add("active");

            schnellwahlKarte.hidden = false;
            erfassungsKarte.hidden = false;
            mengenKarte.hidden = false;


            historieKarte.classList.remove("history-fullscreen");
        });

        untereNavigation.append(
            erfassungTab,
            historieTab,
            auswertungTab
        );

        mainElement.appendChild(untereNavigation);
        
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

                // Historie aktualisieren

                await historieAktualisieren(
                    inventurID,
                    auswahl.value,
                    historieInhalt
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
                await historieAktualisieren(inventurID, auswahl.value, historieInhalt);
                rueckgaengigButton.classList.add("undo-success");
                setTimeout(() => rueckgaengigButton.classList.remove("undo-success"), 300);
            } catch (error) {
                console.error(error);
                alert(error.message);
            } finally {
                rueckgaengigButton.disabled = false;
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

async function historieAktualisieren(inventurID, bereichID, container) {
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
}
