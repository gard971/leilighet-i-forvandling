import { createFileRoute } from "@tanstack/react-router";
import { getMember } from "@/lib/auth.server";
import { newId, q } from "@/lib/db.server";

const MAX_BYTES = 15 * 1024 * 1024;

export const Route = createFileRoute("/api/upload")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const me = await getMember();
        if (!me) return new Response("Ikke innlogget", { status: 401 });
        const form = await request.formData();
        const file = form.get("file");
        if (!(file instanceof File)) return new Response("Mangler fil", { status: 400 });
        if (file.size === 0 || file.size > MAX_BYTES) {
          return new Response("Filen er for stor (maks 15 MB)", { status: 413 });
        }
        const id = newId();
        const data = new Uint8Array(await file.arrayBuffer());
        const fileName = (file.name || "fil").slice(0, 200);
        const mime = (file.type || "application/octet-stream").slice(0, 100);
        await q(
          `insert into files (id, home_id, name, mime, size, data, created_by) values ($1, $2, $3, $4, $5, $6, $7)`,
          [id, me.homeId, fileName, mime, file.size, data, me.id],
        );
        return Response.json({ fileId: id, name: fileName, mime });
      },
    },
  },
});
