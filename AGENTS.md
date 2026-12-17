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

- The garden studio page (`src/components/GardenStudio.tsx`) is inline-styled and rendered inside `.garden-studio-frame`, where `src/styles.css` rolls back the Tailwind reset. Why: it was migrated from a plain Vite app written against browser defaults; removing the rollback shifts its layout.
- Garden object images live in `public/garden-objects/` and are referenced by path from `src/lib/gardenLibrary.ts`. Why: the catalog maps one file per item by name.
- The AI garden transformation runs only in `src/lib/gardenDesign.server.ts`, called through the `designGarden` server function, and makes exactly one image-model call per submission. Why: the owner must approve any additional paid image operation.
- Every AI design request first reserves a slot with the `claim_design_slot` database function (service role only) keyed by a salted hash of the visitor's IP; limits live in `src/lib/gardenDesign.ts`. Why: guests are not signed in, so limits must be enforced server-side and atomically, without storing raw IP addresses.
- The browser resizes the photograph with `designSizeFor` before upload and the model is asked for that same size. Why: the original and the AI design must align pixel for pixel for later element editing.
