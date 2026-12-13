import Link from "next/link";
import { ActionForm, Field } from "@/components/action-form";
import { DeviceRow } from "@/components/home/device-row";
import { resetEnergyMapping, updateEnergyMapping, updateWeather } from "@/app/actions/home";
import { requireAccess } from "@/lib/auth";
import { getEnergyMapping, getHomeState, getSetting } from "@/lib/home";
import type { WeatherLocation } from "@/lib/weather";

export const metadata = { title: "Huis instellen" };

const ENERGY_FIELDS = [
  ["solar", "Zonnepanelen (vermogen)", "power"],
  ["home", "Verbruik huis (vermogen)", "power"],
  ["grid", "Net: afname/injectie (vermogen, negatief = injectie)", "power"],
  ["battery", "Thuisbatterij (vermogen, negatief = laden)", "power"],
  ["batteryPct", "Thuisbatterij (laadtoestand %)", "battery"],
] as const;

export default async function HomeSettingsPage() {
  await requireAccess("settings", "write");
  const state = await getHomeState();
  const mapping = await getEnergyMapping();
  const weather = await getSetting<WeatherLocation | null>("weather", null);
  const sensors = state.devices.filter((d) => d.kind === "sensor");
  const controllable = state.devices.filter((d) => d.kind !== "sensor");
  const rooms = [...new Set(state.devices.map((d) => d.room).filter((r): r is string => !!r))].sort((a, b) => a.localeCompare(b, "nl"));
  const isSim = state.provider === "Simulator";

  return (
    <div className="space-y-6">
      <div>
        <Link href="/instellingen" className="text-sm text-indigo-700">
          ← Instellingen
        </Link>
        <h1 className="text-2xl font-semibold">Huis en muurscherm</h1>
      </div>

      <section className="card space-y-2">
        <h2 className="text-lg font-semibold">Koppeling</h2>
        <p>
          Bron: <strong>{state.provider}</strong>
          {state.error ? <span className="text-red-700"> · fout: {state.error}</span> : <span className="text-emerald-700"> · {state.devices.length} toestellen gevonden</span>}
        </p>
        {isSim ? (
          <p className="text-sm text-slate-600">
            Tot jullie verhuizen draait een voorbeeldhuis, zodat je alles al kan uitproberen. Zodra Home Assistant draait (met de Qbus-, Sonos- en
            omvormer-integratie), vul je <code>HA_URL</code> en <code>HA_TOKEN</code> in het <code>.env</code>-bestand in en herstart je de app. De
            stappen staan in de README.
          </p>
        ) : (
          <p className="text-sm text-slate-600">Ruimtes komen uit Home Assistant (Areas). Je kan ze hieronder per toestel overschrijven.</p>
        )}
      </section>

      <section className="card space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Energiemeters</h2>
          <p className="text-sm text-slate-500">Kies welke sensoren de energiekaart voeden (omvormer, digitale meter, thuisbatterij).</p>
        </div>
        <ActionForm action={updateEnergyMapping} submitLabel="Energiemeters opslaan">
          <div className="grid gap-3 sm:grid-cols-2">
            {ENERGY_FIELDS.map(([key, label, cls]) => (
              <Field key={key} label={label}>
                <select className="input" name={key} defaultValue={mapping[key] ?? ""}>
                  <option value="">— niet tonen —</option>
                  {sensors
                    .filter((s) => (cls === "battery" ? s.unit === "%" : s.unit === "W"))
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.id})
                      </option>
                    ))}
                </select>
              </Field>
            ))}
          </div>
        </ActionForm>
        <form action={resetEnergyMapping}>
          <button className="text-sm text-slate-500 underline">Standaard herstellen</button>
        </form>
      </section>

      <section className="card space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Weerbericht op het muurscherm</h2>
          <p className="text-sm text-slate-500">
            Gratis via Open-Meteo. Vul de coördinaten van jullie huis in (rechtsklik op de plek in Google Maps toont ze). Leeg laten = geen weer.
          </p>
        </div>
        <ActionForm action={updateWeather} submitLabel="Locatie opslaan">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Plaatsnaam">
              <input className="input" name="place" defaultValue={weather?.place ?? ""} placeholder="bv. Gent" />
            </Field>
            <Field label="Breedtegraad">
              <input className="input" name="lat" inputMode="decimal" defaultValue={weather?.lat ?? ""} placeholder="51.05" />
            </Field>
            <Field label="Lengtegraad">
              <input className="input" name="lon" inputMode="decimal" defaultValue={weather?.lon ?? ""} placeholder="3.72" />
            </Field>
          </div>
        </ActionForm>
      </section>

      <section className="card">
        <h2 className="text-lg font-semibold">Toestellen</h2>
        <p className="mb-2 text-sm text-slate-500">
          Geef toestellen een eigen naam of ruimte, verberg wat niemand nodig heeft en vink &quot;Muur&quot; aan voor de snelknoppen op het muurscherm.
        </p>
        {controllable.map((d) => (
          <DeviceRow key={d.id} device={d} />
        ))}
        <datalist id="ruimtes">
          {rooms.map((r) => (
            <option key={r} value={r} />
          ))}
        </datalist>
      </section>

      <section className="card space-y-2">
        <h2 className="text-lg font-semibold">Muurscherm</h2>
        <p className="text-sm text-slate-600">
          Open <Link href="/muur" className="text-indigo-700 underline">/muur</Link> op het scherm aan de muur. Tip: maak er een apart account voor (rol
          &quot;kind&quot; of &quot;extern&quot;, met de rechten die je wil) zodat niemand er per ongeluk je eigen instellingen kan wijzigen. Zet Chrome in
          volledig scherm (F11) of in kioskmodus; het scherm blijft dan aan zolang de pagina open staat.
        </p>
      </section>
    </div>
  );
}
