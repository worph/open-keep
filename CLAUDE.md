# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

OpenKeep is a self-hosted note-taking app inspired by Google Keep, built with Next.js 15, Prisma (SQLite), Zustand, and Tailwind CSS. It supports notes, checklists, labels, colors, drag-and-drop reordering, archive/trash, dark mode, and import from a Google Keep Takeout ZIP (`src/components/ImportModal.tsx`, `src/lib/importKeep.ts`).

## Development

Development always uses the Docker dev stack — never run `pnpm dev` directly on the host.

```bash
# First time only (once per machine):
docker network create mcp-net     # Create shared MCP discovery network

# Development:
docker compose up -d              # Start dev container (http://localhost:9847, or http://openkeep:9847 from containers on mcp-net)
docker compose logs -f            # Follow logs
docker compose restart            # Restart after config changes
docker compose down               # Stop
docker compose up -d --build      # Rebuild after dependency changes
```

Source files are volume-mounted, so code changes hot-reload automatically. If the UI breaks (e.g. unstyled page), clear the Next.js cache and restart:
```bash
rm -rf .next && docker compose restart
```

### Tests & Linting (run on host)

```bash
pnpm test                 # Run all tests once (vitest run)
pnpm test:watch           # Watch mode
pnpm test:ui              # Browser-based test UI
pnpm test:coverage        # Coverage report (v8 provider)
pnpm lint                 # next lint — not set up yet (no ESLint config or eslint dependency): opens the ESLint setup prompt, exits 1 without a TTY
```

Run a single test file:
```bash
pnpm vitest run src/stores/__tests__/noteStore.test.ts
```

### Database

```bash
# These run inside the container automatically on startup.
# To run manually on the host, set DATABASE_URL first (path is relative to prisma/schema.prisma):
export DATABASE_URL=file:../data/openkeep.db
npx prisma migrate dev    # Apply migrations in development
npx prisma generate       # Regenerate Prisma client
npx prisma studio         # Visual database browser
```

## MCP Server

OpenKeep exposes a built-in [Model Context Protocol](https://modelcontextprotocol.io) server at `/api/mcp` (Streamable HTTP transport). It provides tools for full note and label CRUD:

- `list_notes`, `get_note`, `create_note`, `update_note`, `delete_note`
- `archive_note`, `trash_note`
- `list_labels`, `create_label`, `delete_label`

Source: `src/app/api/mcp/` (route.ts, tools.ts, handlers.ts, errors.ts)

## Architecture

**Data flow:** Component → Zustand store action → `fetch()` to API route → Prisma query → SQLite → response → store state update → re-render.

### API Routes (`src/app/api/`)

- `notes/route.ts` — GET (list with filters: archived, trashed, labelId, q (search)), POST (create), PUT (batch reorder)
- `notes/[id]/route.ts` — GET, PATCH, DELETE
- `labels/route.ts` — GET (list), POST (create)
- `labels/[id]/route.ts` — PATCH, DELETE
- `import/route.ts` — POST (replace all notes with an imported Google Keep set; deletes existing notes and labels, labels are not recreated)
- `mcp/route.ts` — GET (SSE session), POST (JSON-RPC) — MCP server endpoint

All `/api/*` routes (including import and mcp) pass through `src/middleware.ts`, a host allowlist and CSRF check: any request (GET included) whose `Host` is not `localhost`, `openkeep`, an IP address or a name listed in `OPENKEEP_ALLOWED_HOSTS` (comma-separated) gets 403, POST/PUT/PATCH without `Content-Type: application/json` get 415, and any non-GET/HEAD/OPTIONS request whose `Origin` header doesn't match the host gets 403. Requests with no `Origin` header (e.g. MCP clients) skip the origin check.

### State Management (`src/stores/`)

Three Zustand stores:
- **noteStore** — note CRUD, search query, reordering
- **labelStore** — label CRUD
- **uiStore** — sidebar, dark mode, grid/list view (persisted to localStorage)

### Database (`prisma/schema.prisma`)

SQLite with four models: **Note**, **ChecklistItem**, **Label**, **NoteLabel** (junction table). Notes use soft delete via `isTrashed`/`trashedAt` fields. UUID primary keys. Position field enables drag-and-drop ordering.

### Key Files

- `src/middleware.ts` — host allowlist and CSRF protection for `/api/*` (unknown Host rejected, JSON Content-Type required, foreign Origin rejected)
- `src/lib/prisma.ts` — singleton Prisma client (avoids hot-reload connection exhaustion)
- `src/lib/utils.ts` — `noteColors` array (12 colors)
- `src/types/index.ts` — shared TypeScript interfaces
- `src/test/setup.ts` — mocks `next/navigation` for tests
- `src/test/mocks/prisma.ts` — mock Prisma client for unit tests

## Testing

Tests use Vitest with jsdom environment and `globals: true` (no need to import `describe`/`it`/`expect`). API tests mock Prisma via `src/test/mocks/prisma.ts`; store tests stub the global `fetch`. Component tests use React Testing Library. Next.js navigation hooks are mocked in the setup file.

Path alias `@/*` maps to `src/*` in both tsconfig and vitest config.

## Docker

- **Dev**: `docker compose up -d` mounts source and runs `pnpm dev` on port 9847. Hot-reload enabled.
- **Production**: Multi-stage Dockerfile produces a standalone Next.js build. The container runs Prisma migrations on startup, then serves on port 9847. SQLite database lives at `/app/data/openkeep.db`, persisted via a Docker volume.
