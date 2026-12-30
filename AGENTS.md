<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Self-hosted target: the app must run as a plain Node server (`NITRO_PRESET=node-server`) with no Lovable Cloud, AI Gateway or connectors at runtime. Why: the owner hosts it cheaply on their own server.
- All database access goes through `src/lib/db.server.ts` (`q`), which uses PostgreSQL when `DATABASE_URL` is set and embedded PGlite otherwise; the schema lives there as idempotent `create table if not exists`. Why: one code path for preview and self-hosting, no migration tool.
- SQL must work on both drivers: `$n` parameters, text ids from `newId()`, `count(*)::int`, `double precision` for prices, JSON stored as text. Why: the two drivers decode bigint, numeric and jsonb differently.
- Uploaded files are stored in the `files` table and served through `/api/files/$id` after a session check. Why: one backup covers everything and no extra storage service is needed.
- Several homes share one server; every query is scoped by the member's `homeId`, and a code finds its home through `homes.code_lookup`. Why: households must not reach each other's data.
- AI quota per home and AI codes live only in `src/lib/ai-quota.server.ts`. Why: the owner pays for the AI key.
- `/admin` uses its own password (`ADMIN_PASSWORD`, `admin_sessions`); every admin server function calls `requireAdmin()`, and admin data in `src/lib/admin.server.ts` returns counts only, never member names or content. Why: GDPR and the owner's request.
- Sign-in is app-built: a household code per home (scrypt hash, attempt limits in `sign_in_attempts`) plus a `sessions` table; every server function and API route calls `requireMember()`/`getMember()`. Why: the owner wants sign-in without email or passwords.
- Push is standard Web Push (VAPID keys in the `settings` table, `public/push-sw.js`), never a third-party push service; the worker must not cache the app. Why: owner's choice.
- Who gets a notification is decided only in `src/lib/notify-rules.ts`. Why: the rule is tested there.
- Update `DEPLOY.md` when an environment variable or the start command changes.

- The 3D viewer uses three.js and React Three Fiber with the `3d-game` skill; read it before rendering or performance changes. Why: avoid rendering traps and keep the phone viewer lightweight.
- Load the 3D viewer lazily behind ClientOnly; its geometry rules live in `src/lib/floorplan-geometry.ts`. Why: keep SSR and the 2D app independent of WebGL.
- Scale, ceiling height, wall paint and furniture are stored as one JSON text per home in `floorplan_design` through `src/lib/design.server.ts`; furniture positions are plan percent, sizes are metres from `src/lib/furniture.ts`. Why: furniture follows the rooms when the scale changes, and the catalogue grows without a schema change.
