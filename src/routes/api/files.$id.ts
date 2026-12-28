import { createFileRoute } from "@tanstack/react-router";
import { getMember } from "@/lib/auth.server";
import { q } from "@/lib/db.server";

const INLINE = /^(image\/(jpeg|png|webp|gif)|application\/pdf)$/;

export const Route = createFileRoute("/api/files/$id")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const me = await getMember();
        if (!me) return new Response("Ikke innlogget", { status: 401 });
        const rows = await q<{ name: string; mime: string; data: Uint8Array }>(
          `select name, mime, data from files where id = $1 and home_id = $2`,
          [params.id, me.homeId],
        );
        const file = rows[0];
        if (!file) return new Response("Finnes ikke", { status: 404 });
        const inline = INLINE.test(file.mime);
        return new Response(new Uint8Array(file.data), {
          headers: {
            "Content-Type": inline ? file.mime : "application/octet-stream",
            "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
            "Cache-Control": "private, max-age=31536000, immutable",
            "X-Content-Type-Options": "nosniff",
          },
        });
      },
    },
  },
});
