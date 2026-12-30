import { useState } from "react";
import { Field, PersonDot } from "@/components/app/basics";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { MemberInfo } from "@/lib/types";

/** Lets someone tap the name they already use, so a new device joins the same person. */
export function NamePicker({
  members,
  busy,
  error,
  onPick,
}: {
  members: MemberInfo[];
  busy: boolean;
  error: string | null;
  onPick: (name: string) => void;
}) {
  const [name, setName] = useState("");
  return (
    <div className="grid gap-5">
      {members.length > 0 ? (
        <div className="grid gap-2">
          <p className="text-sm font-medium text-foreground">Har du vært med før? Trykk på navnet ditt</p>
          <ul className="grid gap-2">
            {members.map((m) => (
              <li key={m.id}>
                <Button
                  type="button"
                  variant="outline"
                  className="h-12 w-full justify-start gap-3 text-base"
                  disabled={busy}
                  onClick={() => onPick(m.name)}
                >
                  <PersonDot name={m.name} color={m.color} />
                  <span className="truncate">{m.name}</span>
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) onPick(name.trim());
        }}
      >
        <Field label={members.length > 0 ? "Eller bli med som ny person" : "Navnet ditt"} htmlFor="member-name">
          <Input id="member-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Fornavn" maxLength={40} className="h-12 text-base" autoComplete="given-name" />
        </Field>
        {error ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        ) : null}
        <Button type="submit" size="lg" disabled={busy || !name.trim()}>
          Bli med
        </Button>
      </form>
    </div>
  );
}
