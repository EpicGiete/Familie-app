// Alles hangt af van de aangemelde gebruiker: nooit vooraf renderen.
export const dynamic = "force-dynamic";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <div className="card w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="text-4xl">🏡</div>
          <h1 className="mt-2 text-2xl font-semibold">Familie</h1>
        </div>
        {children}
      </div>
    </main>
  );
}
