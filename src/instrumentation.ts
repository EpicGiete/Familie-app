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

  // Bankverrichtingen via Enable Banking: 4 keer per dag (de limiet die banken toelaten zonder dat je zelf aanmeldt).
  const { syncAllConnections } = await import("./lib/enable-banking");
  const bank = () => syncAllConnections().catch((err) => console.error("[bank] bijwerken mislukt", err));
  setTimeout(bank, 60_000);
  setInterval(bank, 6 * 60 * 60_000);
}
