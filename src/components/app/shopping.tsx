import { useState } from "react";
import { ChevronDown, ExternalLink, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAction } from "@/hooks/use-action";
import { addItem, deleteItem, setItemBought, updateItem } from "@/lib/data.functions";
import { formatKr, shoppingTotals } from "@/lib/shopping-totals";
import type { Room, ShoppingItem } from "@/lib/types";
import { AttachmentView, Field, FormSheet, RoomSelect } from "./basics";

const KEYS = [["shopping"]];

function ItemForm({ item, rooms, defaultRoomId, onDone }: { item: ShoppingItem | null; rooms: Room[]; defaultRoomId: string | null; onDone: () => void }) {
  const [name, setName] = useState(item?.name ?? "");
  const [quantity, setQuantity] = useState(item?.quantity ?? "");
  const [roomId, setRoomId] = useState<string | null>(item ? item.roomId : defaultRoomId);
  const [store, setStore] = useState(item?.store ?? "");
  const [price, setPrice] = useState(item?.price != null ? String(item.price) : "");
  const [url, setUrl] = useState(item?.url ?? "");
  const [note, setNote] = useState(item?.note ?? "");
  const add = useAction(addItem, KEYS);
  const update = useAction(updateItem, KEYS);
  const remove = useAction(deleteItem, KEYS);
  const busy = add.isPending || update.isPending || remove.isPending;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const parsed = Number(price.replace(/\s/g, "").replace(",", "."));
    const data = {
      name: name.trim(),
      quantity: quantity.trim(),
      roomId,
      store: store.trim(),
      price: price.trim() && Number.isFinite(parsed) && parsed >= 0 ? parsed : null,
      url: url.trim(),
      note: note.trim(),
    };
    if (item) update.mutate({ id: item.id, ...data }, { onSuccess: onDone });
    else add.mutate(data, { onSuccess: onDone });
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Field label="Vare" htmlFor="item-name">
        <Input id="item-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="F.eks. Veggmaling, 10 liter" className="h-11 text-base" autoComplete="off" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Antall" htmlFor="item-qty">
          <Input id="item-qty" value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="2 stk" className="h-11 text-base" autoComplete="off" />
        </Field>
        <Field label="Anslått pris (kr)" htmlFor="item-price">
          <Input id="item-price" value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="0" className="h-11 text-base" autoComplete="off" />
        </Field>
      </div>
      <Field label="Butikk" htmlFor="item-store">
        <Input id="item-store" value={store} onChange={(e) => setStore(e.target.value)} placeholder="F.eks. Byggmakker" className="h-11 text-base" autoComplete="off" />
      </Field>
      <Field label="Rom" htmlFor="item-room">
        <RoomSelect id="item-room" rooms={rooms} value={roomId} onChange={setRoomId} />
      </Field>
      <Field label="Lenke" htmlFor="item-url">
        <Input id="item-url" value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" placeholder="https://" className="h-11 text-base" autoComplete="off" />
      </Field>
      <Field label="Notat" htmlFor="item-note">
        <Textarea id="item-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="text-base" />
      </Field>
      <Button type="submit" size="lg" disabled={busy || !name.trim()}>
        {item ? "Lagre" : "Legg til vare"}
      </Button>
      {item ? (
        <Button type="button" variant="ghost" className="text-destructive" disabled={busy} onClick={() => remove.mutate({ id: item.id }, { onSuccess: onDone })}>
          Slett vare
        </Button>
      ) : null}
    </form>
  );
}

function safeUrl(url: string): string | null {
  return /^https?:\/\//i.test(url) ? url : null;
}

function ItemRow({ item, onOpen }: { item: ShoppingItem; onOpen: () => void }) {
  const toggle = useAction(setItemBought, KEYS);
  const link = safeUrl(item.url);
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-3 py-2.5">
      <Checkbox
        checked={item.bought}
        disabled={toggle.isPending}
        onCheckedChange={(v) => toggle.mutate({ id: item.id, bought: v === true })}
        aria-label={`${item.bought ? "Angre kjøp" : "Kjøpt"}: ${item.name}`}
        className="size-6"
      />
      <button type="button" onClick={onOpen} className="min-w-0 text-left">
        <span className={`block truncate text-base ${item.bought ? "text-muted-foreground line-through" : "font-medium text-foreground"}`}>
          {item.name}
        </span>
        <span className="block truncate text-xs text-muted-foreground">
          {[item.quantity, item.price != null ? formatKr(item.price) : "", item.note].filter(Boolean).join(" · ")}
        </span>
      </button>
      <span className="flex items-center gap-2">
        {item.file ? <AttachmentView file={item.file} className="size-10" /> : null}
        {link ? (
          <a href={link} target="_blank" rel="noreferrer" aria-label={`Åpne lenke for ${item.name}`} className="rounded-full p-2 text-primary">
            <ExternalLink className="size-4" />
          </a>
        ) : null}
      </span>
    </li>
  );
}

export function ShoppingSection({
  items,
  rooms,
  groupBy,
  defaultRoomId = null,
}: {
  items: ShoppingItem[];
  rooms: Room[];
  groupBy: "butikk" | "rom" | "ingen";
  defaultRoomId?: string | null;
}) {
  const [editing, setEditing] = useState<ShoppingItem | "new" | null>(null);
  const [showBought, setShowBought] = useState(false);
  const open = items.filter((i) => !i.bought);
  const bought = items.filter((i) => i.bought);
  const totals = shoppingTotals(items);

  const label = (i: ShoppingItem) =>
    groupBy === "butikk" ? i.store.trim() || "Uten butikk" : (rooms.find((r) => r.id === i.roomId)?.name ?? "Uten rom");
  const groups = new Map<string, ShoppingItem[]>();
  if (groupBy === "ingen") groups.set("", open);
  else for (const i of open) groups.set(label(i), [...(groups.get(label(i)) ?? []), i]);
  const sorted = [...groups.entries()].sort(([a], [b]) => (a.startsWith("Uten") ? 1 : b.startsWith("Uten") ? -1 : a.localeCompare(b, "nb")));

  const list = (rows: ShoppingItem[]) => (
    <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      {rows.map((i) => (
        <ItemRow key={i.id} item={i} onOpen={() => setEditing(i)} />
      ))}
    </ul>
  );

  return (
    <div className="grid gap-3 px-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-primary px-4 py-3 text-primary-foreground">
          <p className="text-xs opacity-80">Gjenstår å kjøpe</p>
          <p className="font-display text-xl font-bold" data-testid="total-remaining">{formatKr(totals.remaining)}</p>
        </div>
        <div className="rounded-2xl bg-brand-soft px-4 py-3 text-foreground">
          <p className="text-xs text-muted-foreground">Kjøpt</p>
          <p className="font-display text-xl font-bold" data-testid="total-bought">{formatKr(totals.bought)}</p>
        </div>
      </div>
      <Button variant="outline" className="h-12 justify-start gap-2 border-dashed bg-card text-base" onClick={() => setEditing("new")}>
        <Plus className="size-5 text-brand" /> Ny vare
      </Button>
      {open.length === 0 ? (
        <p className="rounded-2xl bg-card/60 px-4 py-6 text-center text-sm text-muted-foreground">
          {bought.length > 0 ? "Alt på listen er kjøpt." : "Handlelisten er tom."}
        </p>
      ) : (
        sorted.map(([name, rows]) => (
          <section key={name} className="grid gap-1.5">
            {name ? <h2 className="px-1 text-sm font-semibold text-muted-foreground">{name}</h2> : null}
            {list(rows)}
          </section>
        ))
      )}
      {bought.length > 0 ? (
        <section className="grid gap-1.5">
          <button type="button" onClick={() => setShowBought((v) => !v)} className="flex items-center gap-1 px-1 text-sm font-semibold text-muted-foreground" aria-expanded={showBought}>
            <ChevronDown className={`size-4 transition-transform ${showBought ? "" : "-rotate-90"}`} /> Kjøpt ({bought.length})
          </button>
          {showBought ? list(bought) : null}
        </section>
      ) : null}
      <FormSheet open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} title={editing === "new" ? "Ny vare" : "Vare"}>
        {editing !== null ? (
          <ItemForm key={editing === "new" ? "new" : editing.id} item={editing === "new" ? null : editing} rooms={rooms} defaultRoomId={defaultRoomId} onDone={() => setEditing(null)} />
        ) : null}
      </FormSheet>
    </div>
  );
}
