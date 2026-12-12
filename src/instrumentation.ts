// Draait één keer bij het opstarten van de server: database bijwerken en standaardrechten zetten.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { runStartupTasks } = await import("./db/startup");
  await runStartupTasks();
}
