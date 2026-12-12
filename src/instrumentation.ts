// Draait één keer bij het opstarten van de server.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { runStartupTasks } = await import("./db/startup");
  await runStartupTasks();

  // Gekoppelde agenda's (Google Agenda) elk kwartier bijwerken.
  const { syncAllExternalCalendars } = await import("./lib/calendar");
  const { notifyChange } = await import("./lib/live");
  const run = async () => {
    try {
      await syncAllExternalCalendars();
      await notifyChange("calendar");
    } catch (err) {
      console.error("[agenda] bijwerken mislukt", err);
    }
  };
  setTimeout(run, 10_000);
  setInterval(run, 15 * 60_000);
}
