import type { ReactNode } from "react";

export function AuthShell({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-10">
      <img src="/icon-192.png" alt="" width={72} height={72} className="size-18 rounded-2xl shadow-card" />
      <h1 className="mt-6 text-4xl font-bold text-foreground">{title}</h1>
      <p className="mt-2 text-base text-muted-foreground">{text}</p>
      <div className="mt-8">{children}</div>
    </div>
  );
}
