import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import * as z from "zod";
import { CATEGORIES } from "./shopping";

// Wat we uit een foto van een kasticket halen.
export const ReceiptSchema = z.object({
  is_receipt: z.boolean().describe("false als de foto geen kasticket is of onleesbaar is"),
  store_name: z.string().describe("Naam van de winkelketen, bv. 'Colruyt', 'Delhaize', 'Aldi'. Zonder filiaal."),
  store_location: z.string().nullable().describe("Gemeente of filiaal, als dat op het ticket staat"),
  purchase_date: z.string().nullable().describe("Aankoopdatum als YYYY-MM-DD"),
  total: z.number().describe("Totaal betaald bedrag in euro, na kortingen"),
  payment_method: z.enum(["card", "cash", "other"]).nullable(),
  lines: z.array(
    z.object({
      description: z.string().describe("Productnaam, voluit geschreven waar de afkorting duidelijk is"),
      quantity: z.string().nullable().describe("Aantal of gewicht, bv. '2', '1,25 kg'"),
      amount: z.number().describe("Bedrag van deze lijn in euro (negatief voor korting)"),
      category: z.enum(CATEGORIES.map((c) => c.id) as [string, ...string[]]),
      matched_item: z
        .string()
        .nullable()
        .describe("Exacte naam uit de boodschappenlijst die met dit product overeenkomt, anders null"),
    }),
  ),
});

export type ReceiptData = z.infer<typeof ReceiptSchema>;

function prompt(openItems: string[]) {
  return `Lees dit Belgische kasticket en vul de gevraagde velden in.

- Neem elk aangekocht product op als lijn. Kortingen en statiegeld als aparte lijn met een negatief of positief bedrag.
- Het totaal is wat er effectief betaald werd.
- Kies per lijn de best passende categorie: ${CATEGORIES.map((c) => `${c.id} (${c.label})`).join(", ")}.
- Hieronder staat de open boodschappenlijst van het gezin. Zet bij matched_item de exacte naam uit die lijst als het product overeenkomt (bv. "CL HALFV MELK 1L" hoort bij "Melk"). Gebruik elke naam hoogstens één keer. Geen overeenkomst: null.

Boodschappenlijst:
${openItems.length ? openItems.map((i) => `- ${i}`).join("\n") : "(leeg)"}`;
}

/** Leest een kasticket met de Claude API (standaard) of een lokaal model via Ollama. */
export async function readReceipt(image: Buffer, mediaType: "image/jpeg" | "image/png" | "image/webp", openItems: string[]) {
  const provider = process.env.RECEIPT_PROVIDER ?? "claude";
  if (provider === "ollama") return readWithOllama(image, openItems);
  return readWithClaude(image, mediaType, openItems);
}

async function readWithClaude(image: Buffer, mediaType: "image/jpeg" | "image/png" | "image/webp", openItems: string[]) {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error("Er is nog geen ANTHROPIC_API_KEY ingesteld in .env, dus kasticketten kunnen niet gelezen worden.");
  }
  const client = new Anthropic();
  const response = await client.beta.messages.parse({
    model: process.env.RECEIPT_MODEL ?? "claude-opus-5-5",
    max_tokens: 16000,
    output_config: { effort: "low", format: betaZodOutputFormat(ReceiptSchema) },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: mediaType, data: image.toString("base64") } },
          { type: "text", text: prompt(openItems) },
        ],
      },
    ],
  });
  if (response.stop_reason === "refusal") throw new Error("Het ticket kon niet verwerkt worden.");
  if (!response.parsed_output) throw new Error("Het ticket kon niet gelezen worden. Probeer een scherpere foto.");
  return response.parsed_output;
}

// Lokaal alternatief: een vision-model in Ollama op de homeserver (bv. qwen2.5vl).
async function readWithOllama(image: Buffer, openItems: string[]) {
  const url = process.env.OLLAMA_URL ?? "http://ollama:11434";
  const res = await fetch(`${url}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(180_000),
    body: JSON.stringify({
      model: process.env.RECEIPT_LOCAL_MODEL ?? "qwen2.5vl:7b",
      stream: false,
      format: z.toJSONSchema(ReceiptSchema),
      messages: [{ role: "user", content: prompt(openItems), images: [image.toString("base64")] }],
    }),
  });
  if (!res.ok) throw new Error(`Het lokale model antwoordde met status ${res.status}.`);
  const body = (await res.json()) as { message?: { content?: string } };
  const parsed = ReceiptSchema.safeParse(JSON.parse(body.message?.content ?? "{}"));
  if (!parsed.success) throw new Error("Het lokale model gaf geen bruikbaar resultaat.");
  return parsed.data;
}
