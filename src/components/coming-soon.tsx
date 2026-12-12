export function ComingSoon({ title, step, canWrite }: { title: string; step: string; canWrite: boolean }) {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <div className="card text-slate-600">
        <p>Deze module komt in {step}.</p>
        <p className="mt-2 text-sm">
          Jouw rechten hier: <strong>{canWrite ? "lezen en wijzigen" : "alleen lezen"}</strong>.
        </p>
      </div>
    </div>
  );
}
