"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { processReceipt, type ReceiptResult } from "@/app/actions/receipts";

const euro = (c: number) => new Intl.NumberFormat("nl-BE", { style: "currency", currency: "EUR" }).format(c / 100);

/** Verkleint de foto in de browser (max. 2000 px, JPEG), zodat het uploaden snel gaat. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Foto kon niet verwerkt worden"))), "image/jpeg", 0.85),
  );
}

export function ReceiptCapture({ label = "📷 Kasticket scannen" }: { label?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<ReceiptResult | null>(null);

  function onFile(file: File | undefined) {
    if (!file) return;
    setResult(null);
    startTransition(async () => {
      try {
        const fd = new FormData();
        fd.append("photo", new File([await shrink(file)], "ticket.jpg", { type: "image/jpeg" }));
        setResult(await processReceipt(fd));
      } catch (err) {
        setResult({ ok: false, error: err instanceof Error ? err.message : "Er ging iets mis." });
      } finally {
        if (input.current) input.current.value = "";
      }
    });
  }

  return (
    <div className="space-y-2">
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => onFile(e.target.files?.[0])}
        data-testid="receipt-input"
      />
      <button type="button" className="btn-secondary" disabled={pending} onClick={() => input.current?.click()}>
        {pending ? "⏳ Ticket wordt gelezen…" : label}
      </button>
      {result && !result.ok && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{result.error}</p>}
      {result?.ok && (
        <div className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">
          <p>
            <strong>{result.store}</strong> · {euro(result.totalCents)} · {result.lines} producten
            {result.linkedToBank && " · gekoppeld aan de bankverrichting"}
          </p>
          {result.checked.length > 0 ? (
            <p>Afgevinkt: {result.checked.join(", ")}</p>
          ) : (
            <p>Geen producten van de lijst herkend.</p>
          )}
          {result.id && (
            <Link href={`/financien/kasticketten/${result.id}`} className="underline">
              Ticket bekijken
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
