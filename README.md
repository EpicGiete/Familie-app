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

## Google Agenda

Via **Agenda → Google Agenda**:

- **Google Agenda tonen in de app**: een ouder plakt het *geheime adres in iCal-indeling* van een Google-agenda.
  De app haalt die afspraken elk kwartier op (alleen lezen).
- **Gezinsagenda tonen in Google Agenda**: elke gebruiker maakt een persoonlijk adres en voegt dat in Google
  Agenda toe via *Andere agenda's → Via URL*. Dat werkt pas als de app via internet bereikbaar is.

Een volledige tweerichtingskoppeling (afspraken in Google aanmaken vanuit de app) kan later met de Google
Calendar API.

## Techniek

- Next.js (App Router, TypeScript) met Tailwind CSS
- PostgreSQL met Drizzle ORM
- Eigen login met sessies in de database (wachtwoorden met bcrypt)
- Docker Compose: `app` en `db`, data in het volume `db-data`

## Plan

1. **Basis**: login, rollen, instellingen, Docker ✅
2. **Agenda en boodschappen**: gedeelde agenda met Google Agenda-koppeling, boodschappenlijst, live bijwerken ✅
3. Gezinsfinanciën (import van bankafschriften, budgetten)
4. Muurscherm en koppeling met Qbus, EMS en Sonos
