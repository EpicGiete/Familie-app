# Familie

Eén app voor alle praktische zaken van ons gezin: agenda, boodschappen, financiën, to-do's en later
ook domotica (Qbus), energiebeheer en Sonos. De app draait in de browser (Chrome) op telefoon, tablet,
computer en het muurscherm, en is te installeren als app.

## Lokaal starten met Docker

```bash
cp .env.example .env      # pas het databasewachtwoord aan
docker compose up -d --build
```

Surf in Chrome naar <http://localhost:4000>. De database luistert lokaal op poort 4001. Andere poorten kies je met `APP_PORT` en `DB_PORT` in `.env`. Bij de eerste keer maak je het eerste ouderaccount aan.
De andere gezinsleden voeg je toe via **Instellingen → Gebruikers**.

Installeren als app: open de pagina in Chrome en kies in het menu **Installeren** (of **Toevoegen aan
startscherm** op Android). Op een andere computer dan localhost vraagt Chrome hiervoor https.

## Rollen en rechten

| Rol    | Standaard                                                       |
| ------ | --------------------------------------------------------------- |
| Ouder  | Alles lezen en wijzigen, gebruikers en rechten beheren (vast)   |
| Kind   | Agenda en boodschappen wijzigen, huis lezen, geen financiën     |
| Extern | Agenda en boodschappen lezen, verder niets                      |

Ouders passen de rechten van kinderen en externen aan via **Instellingen → Toegangsrechten**. Er blijft
altijd minstens één actieve ouder over, zodat niemand zichzelf kan buitensluiten.

## Ontwikkelen zonder Docker voor de app

```bash
npm install
npm run db:up             # alleen PostgreSQL in Docker
npm run dev               # http://localhost:4000, DATABASE_URL uit .env
```

Na een wijziging in `src/db/schema.ts`: `npm run db:generate`. Migraties lopen automatisch bij het
opstarten van de app.

## Google Agenda en Outlook / Office 365

Via **Agenda → Agenda's koppelen**:

- **Google- of Outlook-agenda tonen in de app**: een ouder plakt het iCal-adres (Google: *geheim adres in iCal-indeling*; Outlook: *Instellingen → Agenda → Gedeelde agenda's → Een agenda publiceren*, de ICS-link).
  De app haalt die afspraken elk kwartier op (alleen lezen).
- **Gezinsagenda tonen in Google Agenda**: elke gebruiker maakt een persoonlijk adres en voegt dat in Google
  Agenda toe via *Andere agenda's → Via URL*. Dat werkt pas als de app via internet bereikbaar is.

Een volledige tweerichtingskoppeling (afspraken in Google aanmaken vanuit de app) kan later met de Google
Calendar API.

## Financiën

- **CSV-import**: download in Easy Banking Web een CSV en upload die via *Financiën → Bankafschrift importeren*.
  Dubbele verrichtingen worden herkend, dus overlappende periodes mogen.
- **Automatische bankkoppeling** via [Enable Banking](https://enablebanking.com) (gratis voor je eigen rekeningen):
  1. Maak een account aan, en een applicatie in de omgeving *Production* met redirect URL
     `<PUBLIC_URL>/api/bank/callback` (lokaal: `http://localhost:4000/api/bank/callback`).
  2. Koppel je rekeningen in het Control Panel ("Activate by linking accounts").
  3. Bewaar het gedownloade .pem-bestand als `secrets/enablebanking.pem`, voer `chmod 644 secrets/enablebanking.pem`
     uit en vul `ENABLEBANKING_APP_ID` in `.env` in.
  4. Herstart en klik in *Financiën → Bankkoppeling* op *Verbinden*. Bevestig met itsme.
  De app haalt daarna 4 keer per dag de nieuwe verrichtingen op. Om de paar maanden vraagt de bank opnieuw toestemming.
- **Kasticketten**: neem in de boodschappenlijst een foto. De app leest winkel, datum, producten en totaal, vinkt de
  gekochte producten af en koppelt het ticket later aan de bankbetaling (zelfde bedrag, tot 5 dagen na aankoop).
  - Standaard via de Claude API: zet `ANTHROPIC_API_KEY` in `.env` (maak een sleutel op console.anthropic.com).
  - Lokaal: `docker compose --profile lokaal up -d`, dan `docker compose exec ollama ollama pull qwen2.5vl:7b`
    en `RECEIPT_PROVIDER=ollama` in `.env`. Vraagt een stevige server, liefst met GPU.

## Huis, domotica en muurscherm

De app praat niet rechtstreeks met elk toestel, maar met **Home Assistant** als centrale hub. Home Assistant heeft
officiële integraties voor alles wat in het nieuwe huis komt:

- **Qbus**: integratie *Qbus* (sinds Home Assistant 2025.2). Vraagt de Qbus MQTT-gateway en een MQTT-broker
  (bv. de Mosquitto add-on). Lichten, dimmers, rolluiken, thermostaten en scènes verschijnen dan vanzelf.
- **Sonos**: integratie *Sonos*, wordt meestal automatisch gevonden.
- **EMS / energie**: de integratie van jullie omvormer en thuisbatterij, plus de digitale meter (P1-poort).

Zolang Home Assistant er nog niet is, draait er een **voorbeeldhuis (simulator)** zodat je alles kan uitproberen.

Overschakelen naar Home Assistant:

1. Maak in Home Assistant onder *Profiel → Beveiliging* een *Long-lived access token* aan.
2. Ga naar *Instellingen → Huis en muurscherm*, vul bij *Home Assistant* het adres in (bv. `http://192.168.1.20:8123`)
   en plak de token. Met *Verbinding testen* zie je meteen of het lukt; *Testen en opslaan* bewaart enkel als de test
   slaagt. De token wordt daarna nooit meer getoond. Herstarten is niet nodig.
   (Alternatief: `HA_URL` en `HA_TOKEN` in `.env`. Wat je in de app opslaat, gaat daarvoor. *Koppeling wissen* valt
   terug op `.env` of, als die leeg is, op het voorbeeldhuis.)
3. Kies op dezelfde pagina welke sensoren de energiekaart voeden, geef toestellen een
   eigen naam of ruimte, verberg wat niet nodig is en duid de favorieten voor het muurscherm aan.

Ruimtes komen uit de *Areas* van Home Assistant. Wie mag bedienen bepaal je met het recht *Huis* (lezen of schrijven)
bij *Instellingen → Toegangsrechten*.

**Muurscherm**: open `/muur` in Chrome op het scherm aan de muur (F11 of kioskmodus:
`chrome --kiosk http://<server>:4000/muur`). Je ziet klok, weer, de agenda van vandaag en morgen, de
boodschappenlijst, energie, scènes en favoriete toestellen. Het scherm blijft aan zolang de pagina open staat.
Tip: maak een apart account voor het muurscherm met enkel de rechten die het nodig heeft. Het weerbericht
(Open-Meteo, gratis) zet je aan door de coördinaten van het huis in te vullen bij *Instellingen → Huis en muurscherm*.

## Thema's

Vier thema's, te kiezen per account in **Instellingen › Weergave**:

- **Landelijk Noord** (standaard licht): linnen, Turner Oak, recupsteen en zwarte Brugse pannen
- **Brugse Avond** (standaard donker): donker als het pannendak, met warm eikenhout
- **Fjord**: koel Scandinavisch, kalkwit en blauwgrijs
- **Boomgaard**: speels voor de kinderen, ronde vormen, appelgroen en oker

Per account kies je hoe het thema wisselt: **met de zon mee** (licht overdag, donker na zonsondergang, berekend met
de coördinaten van het huis uit *Instellingen → Huis en muurscherm*), **zoals je gsm of pc** (lichte of donkere modus
van het toestel), of **altijd hetzelfde thema**. Ouders kunnen dit ook voor andere accounts instellen, bv. het account
van het muurscherm.

Voor ontwikkelaars: de kleuren zijn design tokens (`--tk-*`) per `[data-theme]` in `src/app/globals.css`. De bestaande
Tailwind-klassen wijzen naar die tokens (`slate-*` = neutraal, `indigo-*` = hoofdkleur, `white` = oppervlak). Gebruik
`text-on-primary` op een vlak in de hoofdkleur en `text-snow` voor tekst die altijd wit blijft. Een nieuw thema = één
blok in `globals.css` plus een regel in `src/lib/themes.ts`.

## Techniek

- Next.js (App Router, TypeScript) met Tailwind CSS
- PostgreSQL met Drizzle ORM
- Eigen login met sessies in de database (wachtwoorden met bcrypt)
- Docker Compose: `app` en `db`, data in het volume `db-data`

## Plan

1. **Basis**: login, rollen, instellingen, Docker ✅
2. **Agenda en boodschappen**: gedeelde agenda met Google Agenda-koppeling, boodschappenlijst, live bijwerken ✅
3. **Financiën**: CSV-import, automatische bankkoppeling (Enable Banking), kasticketten scannen, overzicht per categorie en winkel ✅
4. **Huis en muurscherm**: koppeling met Qbus, Sonos en energie via Home Assistant (met simulator tot de verhuis), muurscherm ✅
