# Atrium Totorix (`totorix`)

Modul für [Kalypzo Atrium](https://github.com/KalypzoSolutions/kalypzo-atrium): das Totorix-Admin-Dashboard
(vorher eigenständig in [`TotorixGames/admin-dashboard`](https://github.com/TotorixGames/admin-dashboard)), **nur lesend**
über Plugin-DB und Agora-DB.

## Inhalt

- **Übersicht**: online, aktiv (24h), neue Spieler, aktive Strafen, letzte Strafen, Crates & Tebex
- **Spieler-Explorer**: Suche, Sortierung, Rang, Spielzeit, Coins, Aktivitätsstreifen, Markierung aktiver Strafen
- **Spieler** mit Kopfzeile (Status, Spielzeit, Erster Join, Zuletzt, alle Kontostände) und Reitern:
  - *Übersicht*: Kontostand-Verlauf Coins, Kurzprofil (Spielzeit 7/30 Tage, aktive Tage, Sessions, Ø Session, Lieblingsserver, IPs, Tebex-Summe),
    Skin, frühere Namen, Accounts mit gleicher IP, Aktivitätskalender, Wochentag × Stunde, Strafen, Tebex-Bestellungen
  - *Moderation*: erhaltene und vergebene Strafen, LuckPerms-Rang-/Rechte-Verlauf und direkte Rechte (mit Ablauf),
    Chat-Nachrichten des Spielers, HuskSync-Inventar-Snapshots.
  - *Verbindungen*: mögliche Zweitaccounts (geteilte IPs, aktive Strafen), IP-Adressen mit Anzahl Accounts, Hostnames,
    Client-Versionen, gesperrte Adressen
  - *Fortschritt*: Steckbrief (EXP, Level, Daily-Streak, Steuern …), Skills, Gempass, Events, Achievements, Daily-Logins,
    Verkäufe, Homes, Streetshop, Bug-Zertifikate
  - *Sessions*, *Transaktionen* (Verlauf mit Klick auf Buckets), *Belohnungen*, *Records*, *Audit*
- **Gesamt-Log**: alles um einen Zeitpunkt auf einer Zeitachse – Chat, private Nachrichten (/msg, /r), Befehle,
  Login/Logout, Serverwechsel, Strafen, Konto-Buchungen, Rang-Änderungen, Belohnungen, Crates; filterbar nach Spieler und
  Quelle. Jede Zeitangabe im Modul ist anklickbar und springt dorthin (auf Spielerseiten gefiltert auf den Spieler).
- **Für alle verständlich**: technische Werte (Shop-Gründe, LuckPerms-Befehle, Belohnungs-IDs, Status) erscheinen in
  Klartext, jeder Bereich und Spieler-Reiter erklärt sich in einem Satz, die Seite **Hilfe** beschreibt typische
  Support-Aufgaben und Begriffe. Der Schalter **Technische Details** zeigt zusätzlich die Rohwerte für Entwickler.
- **Wirtschaft** (je Währung): Geldmenge und Steuerkasse, Verlauf der Geldmenge (365 Tage), Verteilung nach
  Kontostand-Stufen (Median, Anteil der reichsten 1 %/10 %), reichste Spieler, Quellen und Senken der letzten 30 Tage.
- **Server**: Ränge mit Mitgliederzahl, Warps, Events, LuckPerms-Log.
- **Chat**, **Strafen**, **Crates**, **Item-Preise**, **Suche** über alle IDs (Namen, UUIDs auch ohne Bindestriche,
  Grant-IDs, `tbx-…`, Session-/Strafen-Nummern, Payload-Schnipsel) und Hover-Vorschau
- Spieler und IDs sind auch über die **Atrium-Suche (Strg+K)** zu finden.
- **Website-Endpunkte** (Scope `totorix.website.read`): Spielerzahlen, Ranglisten, Item-Preise, Events, Skins – siehe unten.

Blöcke aus Tabellen, die eine Instanz nicht hat, zeigen „Nicht verfügbar“ statt die Seite abzubrechen.

## Einrichtung

1. Administration → Module → **Installieren** → Link auf dieses Repo (`…/tree/<commit>/modules`) → `totorix` aktivieren.
2. **Einstellungen → Module → Totorix**: beide Connection-Strings eintragen (werden verschlüsselt gespeichert):
   - Plugin-DB: `postgres://dashboard_ro:…@plugin-db:5432/prod`
   - Agora-DB: `postgres://dashboard_ro:…@agora-db:5432/agora`

   Änderungen greifen beim nächsten Seitenaufruf, ohne Neustart.
3. Rollen das Recht **`totorix.dashboard.view`** geben (enthält IP-Adressen!). `totorix.settings.manage` erlaubt das
   Ändern der Verbindungen.

Verbindungen laufen mit `default_transaction_read_only=on` und `statement_timeout=8s`. Trotzdem empfohlen: eigener
DB-User nur mit `SELECT`. Skin-Bilder (mineatar.io, laby.net) lädt der Atrium-Server, weil die CSP keine fremden Bilder erlaubt.

## Website-Endpunkte

Für die öffentliche Website gibt es eigene Endpunkte unter `/api/v1/modules/totorix/website/…` mit dem Recht
**`totorix.website.read`**. Sie liefern nur Daten, die ohnehin öffentlich sind: keine IPs, keinen Chat, keine Strafen. Eine IP darf als Frage
hereinkommen (`website/session`), steht aber nie in einer Antwort.
Ein API-Key **nur** mit diesem Scope bekommt auf alle anderen Endpunkte `403`. Den Key unter Administration → API-Keys
anlegen und nur auf dem Server der Website hinterlegen, nie im Browser (Atrium erlaubt kein CORS).

| Endpunkt | Query | Antwort (`{ data }`) |
|---|---|---|
| `GET website/status` | – | `online`, `players` (registriert), `newPlayers7d`, `activePlayers24h`, `playtimeHours` (gesamt), `updatedAt` |
| `GET website/toplist` | `by` = `playtime` \| `coins`, `limit` 1–50 (10) | `{ by, unit, entries: [{ rank, uuid, name, value }], updatedAt }` – Spielzeit in Stunden; ohne Spieler mit aktivem Bann und ohne Team (LuckPerms-Rang mit Gewicht ≥ 450) |
| `GET website/prices` | – | `{ items: [{ item, category, buy, sell }], updatedAt }` |
| `GET website/events` | – | `[{ key, title, startsAt, endsAt, running }]` (nur aktivierte Events, neueste zuerst) |
| `GET website/player/:name` | – | `{ uuid, name, rank, groups, firstSeen, playtimeHours, coins }` oder `null`, wenn der Name nie auf dem Server war. `rank` = LuckPerms-Gruppe mit dem höchsten Gewicht, `groups` alle aktiven Gruppen danach sortiert |
| `GET website/session` | `ip` | `{ players: [{ uuid, name }] }` – Accounts, die in den letzten 24 h von dieser IP gespielt haben (zuletzt aktiver zuerst); leer bei mehr als 3 Accounts (geteilter Anschluss) |
| `GET website/skin/:kind/:id` | `scale` 1–16 (8) | Bild `face` oder `bust` zur UUID |

- Online gibt es nur als Zahl: Vanish steht nicht in der Datenbank, eine Namensliste würde unsichtbare Teammitglieder verraten.
- Rate-Limit 600/60 s je Key und Endpunkt (Skins 1500/60 s). Antworten auf dem Website-Server etwa 60 s zwischenspeichern.

## Entwickeln

```bash
git clone --recurse-submodules <url> && cd atrium-totorix-module
npm run setup        # Core-Abhängigkeiten, node_modules-Link, Paket `postgres`
npm run check        # Typprüfung (Core + Modul)
npm run lint && npm test && npm run build
```

Core aktualisieren: `git -C .core fetch --tags && git -C .core checkout <tag>`, dann `npm run setup -- --force`.
