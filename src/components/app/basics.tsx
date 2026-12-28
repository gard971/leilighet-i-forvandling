import { useRef, useState, type ReactNode } from "react";
import { FileText, ImagePlus, Loader2, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { fileUrl, isImage, uploadFile } from "@/lib/upload";
import type { Attachment, Room } from "@/lib/types";
import { cn } from "@/lib/utils";

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <header className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 px-4 pt-6 pb-3">
      <div className="min-w-0">
        <h1 className="truncate text-3xl font-bold text-foreground">{title}</h1>
        {subtitle ? <p className="mt-0.5 truncate text-sm text-muted-foreground">{subtitle}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}

export function FormSheet({
  open,
  onOpenChange,
  title,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
}) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange} shouldScaleBackground={false} repositionInputs={false}>
      <DrawerContent className="mx-auto max-h-[92dvh] max-w-lg rounded-t-3xl">
        <DrawerHeader className="text-left">
          <DrawerTitle className="font-display text-xl">{title}</DrawerTitle>
          <DrawerDescription className="sr-only">{title}</DrawerDescription>
        </DrawerHeader>
        <div className="overflow-y-auto px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">{children}</div>
      </DrawerContent>
    </Drawer>
  );
}

export function Field({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium text-foreground">
        {label}
      </label>
      {children}
    </div>
  );
}

const NO_ROOM = "__none__";

export function RoomSelect({
  rooms,
  value,
  onChange,
  id,
}: {
  rooms: Room[];
  value: string | null;
  onChange: (roomId: string | null) => void;
  id?: string;
}) {
  return (
    <Select value={value ?? NO_ROOM} onValueChange={(v) => onChange(v === NO_ROOM ? null : v)}>
      <SelectTrigger id={id} className="h-11 w-full text-base" aria-label="Rom">
        <SelectValue placeholder="Velg rom" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NO_ROOM}>Ingen rom</SelectItem>
        {rooms.map((r) => (
          <SelectItem key={r.id} value={r.id}>
            {r.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function RoomChip({ room }: { room: Room | undefined }) {
  if (!room) return null;
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
      <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: room.color }} />
      <span className="truncate">{room.name}</span>
    </span>
  );
}

export function PersonDot({ name, color }: { name: string; color: string | null }) {
  return (
    <span
      className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-brand-foreground"
      style={{ backgroundColor: color ?? "var(--muted-foreground)" }}
      aria-hidden
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function FilePicker({
  value,
  onChange,
  imagesOnly = false,
  label,
}: {
  value: Attachment | null;
  onChange: (file: Attachment | null) => void;
  imagesOnly?: boolean;
  label: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      onChange(await uploadFile(file));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Opplastingen feilet");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="grid gap-2">
      <input
        ref={input}
        type="file"
        className="sr-only"
        aria-hidden
        tabIndex={-1}
        data-testid="file-input"
        accept={imagesOnly ? "image/*" : undefined}
        onChange={(e) => void pick(e.target.files?.[0])}
      />
      {value ? (
        <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-2">
          <AttachmentView file={value} className="size-16" />
          <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{value.name}</span>
          <Button type="button" variant="ghost" size="icon" aria-label="Fjern vedlegg" onClick={() => onChange(null)}>
            <X className="size-4" />
          </Button>
        </div>
      ) : (
        <Button type="button" variant="outline" className="h-11 justify-start gap-2" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : imagesOnly ? <ImagePlus className="size-4" /> : <Paperclip className="size-4" />}
          {busy ? "Laster opp …" : label}
        </Button>
      )}
    </div>
  );
}

export function AttachmentView({ file, className }: { file: Attachment; className?: string }) {
  const [open, setOpen] = useState(false);
  if (!isImage(file.mime)) {
    return (
      <a
        href={fileUrl(file.fileId)}
        target="_blank"
        rel="noreferrer"
        className="inline-flex max-w-full items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm font-medium text-foreground"
      >
        <FileText className="size-4 shrink-0 text-brand" />
        <span className="truncate">{file.name}</span>
      </a>
    );
  }
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Vis bilde: ${file.name}`}
        className={cn("shrink-0 overflow-hidden rounded-xl border border-border bg-muted", className)}
      >
        <img src={fileUrl(file.fileId)} alt={file.name} loading="lazy" className="size-full object-cover" />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-[95vw] border-0 bg-transparent p-0 shadow-none sm:max-w-3xl">
          <DialogTitle className="sr-only">{file.name}</DialogTitle>
          <DialogDescription className="sr-only">Bilde i full størrelse</DialogDescription>
          <img src={fileUrl(file.fileId)} alt={file.name} className="max-h-[85dvh] w-full rounded-2xl object-contain" />
        </DialogContent>
      </Dialog>
    </>
  );
}

export function EmptyState({ title, text }: { title: string; text: string }) {
  return (
    <div className="mx-4 rounded-2xl border border-dashed border-border bg-card/60 px-5 py-10 text-center">
      <p className="font-display text-lg font-semibold text-foreground">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{text}</p>
    </div>
  );
}
