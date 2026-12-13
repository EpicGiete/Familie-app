import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { shoppingHistory, shoppingItems, users } from "@/db/schema";
import { requireAccess } from "@/lib/auth";
import { hasAccess } from "@/lib/permissions";
import { LiveRefresh } from "@/components/live-refresh";
import { ShoppingList } from "@/components/shopping/shopping-list";
import { ReceiptCapture } from "@/components/receipt-capture";

export const metadata = { title: "Boodschappen" };

export default async function ShoppingPage() {
  const user = await requireAccess("shopping", "read");
  const items = await db
    .select({
      id: shoppingItems.id,
      name: shoppingItems.name,
      quantity: shoppingItems.quantity,
      category: shoppingItems.category,
      checked: shoppingItems.checked,
      addedBy: users.name,
    })
    .from(shoppingItems)
    .leftJoin(users, eq(users.id, shoppingItems.addedBy))
    .orderBy(asc(shoppingItems.checked), asc(shoppingItems.createdAt));
  const history = await db
    .select({ name: shoppingHistory.name })
    .from(shoppingHistory)
    .orderBy(desc(shoppingHistory.timesAdded), desc(shoppingHistory.lastAddedAt))
    .limit(200);

  return (
    <div className="space-y-6">
      <LiveRefresh topics={["shopping"]} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-2xl font-semibold">Boodschappen</h1>
        {hasAccess(user.permissions, "shopping", "write") && <ReceiptCapture />}
      </div>
      <ShoppingList
        items={items}
        history={history.map((h) => h.name)}
        canWrite={hasAccess(user.permissions, "shopping", "write")}
      />
    </div>
  );
}
