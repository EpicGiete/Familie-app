import "server-only";
import postgres from "postgres";
import { db } from "@/db";
import { sql } from "drizzle-orm";

export type LiveTopic = "calendar" | "shopping" | "home";
const CHANNEL = "familie_live";

/** Laat alle open schermen weten dat er iets veranderde. */
export async function notifyChange(topic: LiveTopic) {
  await db.execute(sql`select pg_notify(${CHANNEL}, ${topic})`);
}

type Listener = (topic: string) => void;
const g = globalThis as unknown as { liveListeners?: Set<Listener>; liveStarted?: Promise<void> };
g.liveListeners ??= new Set();

function start() {
  g.liveStarted ??= (async () => {
    const url = process.env.DATABASE_URL ?? "postgres://familie:familie@localhost:4001/familie";
    const client = postgres(url, { max: 1 });
    await client.listen(CHANNEL, (topic) => g.liveListeners!.forEach((l) => l(topic)));
  })().catch((err) => {
    g.liveStarted = undefined;
    throw err;
  });
  return g.liveStarted;
}

export async function subscribe(listener: Listener) {
  await start();
  g.liveListeners!.add(listener);
  return () => g.liveListeners!.delete(listener);
}
