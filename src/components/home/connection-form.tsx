"use client";

import { useActionState, useState } from "react";
import { connectionAction } from "@/app/actions/home";
import { Field } from "@/components/action-form";

type Props = {
  /** Het opgeslagen adres (uit de app of uit .env). */
  url: string;
  /** Laatste tekens van de opgeslagen token, zodat je ziet dat er een is zonder ze te tonen. */
  tokenHint: string | null;
};

/** Adres en token van Home Assistant invullen, testen en opslaan. */
export function ConnectionForm({ url, tokenHint }: Props) {
  const [state, action, pending] = useActionState(connectionAction, undefined);
  // Gecontroleerde velden: React wist een formulier na een action, maar na "Verbinding testen" wil je meteen kunnen opslaan.
  const [urlValue, setUrl] = useState(url);
  const [token, setToken] = useState("");

  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Adres van Home Assistant">
          <input
            className="input"
            name="url"
            type="url"
            inputMode="url"
            required
            value={urlValue}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="http://192.168.1.20:8123"
            autoComplete="off"
          />
        </Field>
        <Field label={tokenHint ? "Long-lived access token (leeg laten = behouden)" : "Long-lived access token"}>
          <input
            className="input"
            name="token"
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            autoComplete="off"
            placeholder={tokenHint ? `opgeslagen, eindigt op …${tokenHint}` : "plak hier de token"}
          />
        </Field>
      </div>
      {state?.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      {state?.ok && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">{state.ok}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" name="intent" value="test" disabled={pending} className="btn-secondary">
          Verbinding testen
        </button>
        <button type="submit" name="intent" value="save" disabled={pending} className="btn-primary">
          {pending ? "Even geduld…" : "Testen en opslaan"}
        </button>
      </div>
    </form>
  );
}

