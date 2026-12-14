import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const roleEnum = pgEnum("role", ["parent", "child", "external"]);
export const accessLevelEnum = pgEnum("access_level", ["none", "read", "write"]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: roleEnum("role").notNull(),
  color: text("color").notNull().default("#4f46e5"),
  active: boolean("active").notNull().default(true),
  // Geheim token voor de persoonlijke agenda-feed (abonneren vanuit Google Agenda).
  icalToken: text("ical_token").unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable(
  "sessions",
  {
    // SHA-256 hash van het token in de cookie; het token zelf staat nergens in de database.
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const rolePermissions = pgTable(
  "role_permissions",
  {
    role: roleEnum("role").notNull(),
    module: text("module").notNull(),
    level: accessLevelEnum("level").notNull(),
  },
  (t) => [primaryKey({ columns: [t.role, t.module] })],
);

// ---------- Weergave ----------

// Themakeuze per account. Geen rij = standaardwaarden (zie src/lib/themes.ts).
export const userPreferences = pgTable("user_preferences", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  // sun = met de zon mee, system = zoals het toestel, fixed = altijd hetzelfde thema
  themeMode: text("theme_mode").notNull().default("sun"),
  themeLight: text("theme_light").notNull().default("landelijk-noord"),
  themeDark: text("theme_dark").notNull().default("brugse-avond"),
  themeFixed: text("theme_fixed").notNull().default("landelijk-noord"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---------- Agenda ----------

export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    startAt: timestamp("start_at", { withTimezone: true }).notNull(),
    // Exclusief einde. Bij een hele-dag-afspraak: middernacht van de dag na de laatste dag.
    endAt: timestamp("end_at", { withTimezone: true }).notNull(),
    allDay: boolean("all_day").notNull().default(false),
    location: text("location"),
    notes: text("notes"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("events_range_idx").on(t.startAt, t.endAt)],
);

// Voor wie is de afspraak? Geen rijen betekent: het hele gezin.
export const eventMembers = pgTable(
  "event_members",
  {
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.eventId, t.userId] })],
);

// Externe agenda's (bijvoorbeeld Google Agenda via het geheime iCal-adres), alleen lezen.
export const externalCalendars = pgTable("external_calendars", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  url: text("url").notNull(),
  color: text("color").notNull().default("#64748b"),
  ownerId: uuid("owner_id").references(() => users.id, { onDelete: "set null" }),
  lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
  lastError: text("last_error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const externalEvents = pgTable(
  "external_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    calendarId: uuid("calendar_id")
      .notNull()
      .references(() => externalCalendars.id, { onDelete: "cascade" }),
    uid: text("uid").notNull(),
    title: text("title").notNull(),
    startAt: timestamp("start_at", { withTimezone: true }).notNull(),
    endAt: timestamp("end_at", { withTimezone: true }).notNull(),
    allDay: boolean("all_day").notNull().default(false),
    location: text("location"),
  },
  (t) => [index("external_events_range_idx").on(t.startAt, t.endAt)],
);

// ---------- Boodschappen ----------

export const shoppingItems = pgTable("shopping_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  quantity: text("quantity"),
  category: text("category").notNull().default("andere"),
  storeId: uuid("store_id").references(() => stores.id, { onDelete: "set null" }),
  checked: boolean("checked").notNull().default(false),
  checkedAt: timestamp("checked_at", { withTimezone: true }),
  addedBy: uuid("added_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Wat we vroeger kochten: voor suggesties en om de categorie te onthouden.
export const shoppingHistory = pgTable("shopping_history", {
  key: text("key").primaryKey(), // naam in kleine letters
  name: text("name").notNull(),
  category: text("category").notNull(),
  storeId: uuid("store_id").references(() => stores.id, { onDelete: "set null" }),
  timesAdded: integer("times_added").notNull().default(1),
  lastAddedAt: timestamp("last_added_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---------- Financiën ----------
// Bedragen in eurocent (geheel getal): negatief = uitgave, positief = inkomst.

// Automatische koppeling met de bank via Enable Banking (PSD2).
export const bankConnections = pgTable("bank_connections", {
  id: uuid("id").primaryKey().defaultRandom(),
  aspspName: text("aspsp_name").notNull(),
  aspspCountry: text("aspsp_country").notNull(),
  sessionId: text("session_id").notNull(),
  validUntil: timestamp("valid_until", { withTimezone: true }).notNull(),
  lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
  lastError: text("last_error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const bankAccounts = pgTable("bank_accounts", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  iban: text("iban").unique(),
  source: text("source").notNull().default("csv"), // csv | enablebanking | manual
  externalId: text("external_id"),
  connectionId: uuid("connection_id").references(() => bankConnections.id, { onDelete: "set null" }),
  balanceCents: integer("balance_cents"),
  balanceAt: timestamp("balance_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const financeCategories = pgTable("finance_categories", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  icon: text("icon").notNull().default("📁"),
  kind: text("kind").notNull().default("expense"), // expense | income | transfer
  sort: integer("sort").notNull().default(100),
});

export const stores = pgTable("stores", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  key: text("key").notNull().unique(), // genormaliseerde naam, bv. "colruyt"
  categoryId: text("category_id").references(() => financeCategories.id, { onDelete: "set null" }),
  // Tonen als keuze bij de boodschappenlijst.
  forShopping: boolean("for_shopping").notNull().default(false),
  sort: integer("sort").notNull().default(100),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const transactions = pgTable(
  "transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => bankAccounts.id, { onDelete: "cascade" }),
    bookingDate: date("booking_date").notNull(),
    amountCents: integer("amount_cents").notNull(),
    counterparty: text("counterparty"),
    counterpartyIban: text("counterparty_iban"),
    description: text("description"),
    categoryId: text("category_id").references(() => financeCategories.id, { onDelete: "set null" }),
    storeId: uuid("store_id").references(() => stores.id, { onDelete: "set null" }),
    // Unieke vingerafdruk om dubbele import te vermijden.
    externalRef: text("external_ref").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("transactions_ref_idx").on(t.accountId, t.externalRef),
    index("transactions_date_idx").on(t.bookingDate),
  ],
);

// Regels om verrichtingen automatisch in te delen, bv. "colruyt" -> Boodschappen + winkel Colruyt.
export const categoryRules = pgTable("category_rules", {
  id: uuid("id").primaryKey().defaultRandom(),
  pattern: text("pattern").notNull().unique(), // kleine letters, wordt gezocht in tegenpartij + mededeling
  categoryId: text("category_id").references(() => financeCategories.id, { onDelete: "cascade" }),
  storeId: uuid("store_id").references(() => stores.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const receipts = pgTable(
  "receipts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    storeId: uuid("store_id").references(() => stores.id, { onDelete: "set null" }),
    purchasedOn: date("purchased_on"),
    totalCents: integer("total_cents"),
    imagePath: text("image_path"),
    status: text("status").notNull().default("pending"), // pending | done | failed
    error: text("error"),
    raw: jsonb("raw"),
    transactionId: uuid("transaction_id").references(() => transactions.id, { onDelete: "set null" }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("receipts_date_idx").on(t.purchasedOn)],
);

export const receiptLines = pgTable("receipt_lines", {
  id: uuid("id").primaryKey().defaultRandom(),
  receiptId: uuid("receipt_id")
    .notNull()
    .references(() => receipts.id, { onDelete: "cascade" }),
  description: text("description").notNull(),
  quantity: text("quantity"),
  amountCents: integer("amount_cents").notNull(),
  shoppingCategory: text("shopping_category"),
  // Naam van het boodschappenitem dat met dit lijntje werd afgevinkt.
  matchedItem: text("matched_item"),
});

// ---------- Huis & domotica ----------

// Instellingen per toestel: naam, kamer, zichtbaarheid. Het toestel zelf leeft in Home Assistant of de simulator.
export const homeDevices = pgTable("home_devices", {
  id: text("id").primaryKey(), // bv. "light.woonkamer" (Home Assistant entity_id)
  name: text("name"),
  room: text("room"),
  hidden: boolean("hidden").notNull().default(false),
  favorite: boolean("favorite").notNull().default(false), // tonen op het muurscherm
  sort: integer("sort").notNull().default(100),
});

// Vrije instellingen, bv. welke sensoren de energiestromen meten.
export const homeSettings = pgTable("home_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});

export type User = typeof users.$inferSelect;
export type Role = (typeof roleEnum.enumValues)[number];
export type AccessLevel = (typeof accessLevelEnum.enumValues)[number];
