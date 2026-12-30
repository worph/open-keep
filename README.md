# OpenKeep

A self-hosted note-taking app inspired by Google Keep, built with Next.js 15, Prisma (SQLite), Zustand, and Tailwind CSS.

## Local Development with Docker

The `docker-compose.yml` is configured for local development with hot reload. It attaches the container to an external `mcp-net` network, which you must create once per machine:

```bash
docker network create mcp-net   # First time only (once per machine)
```

Then:

```bash
docker compose up -d      # Start the dev server (port 9847)
docker compose logs -f     # Follow logs
docker compose down        # Stop
```

The container mounts your source code so changes are reflected immediately via Next.js hot reload. SQLite data persists in `./data/openkeep.db` (bind-mounted into the container).

## Local Development without Docker

```bash
pnpm install
export DATABASE_URL=file:../data/openkeep.db   # path is relative to prisma/schema.prisma
npx prisma migrate dev
pnpm dev -p 9847
```

The dev server runs at http://localhost:9847 (the `openkeep` hostname only resolves inside the Docker network).

## Importing from Google Keep

The import dialog accepts a Google Takeout ZIP of your Keep notes. Importing **replaces all existing data**: every note and label is deleted before the imported notes and checklist items are created. Labels from the export are not recreated.

## Production Deployment

Build the production image:

```bash
docker build -t openkeep .
```

Example `docker-compose.prod.yml`:

```yaml
services:
  openkeep:
    image: openkeep
    user: "1000:1000"   # optional, this is the default
    ports:
      - "9847:9847"
    volumes:
      - ./data:/app/data
    restart: unless-stopped
```

The image runs as the unprivileged `node` user (UID/GID 1000) by default. The
`user:` directive is only needed to run it as a different UID:GID. Ensure the
host data directory is writable by the user the container runs as:

```bash
mkdir -p ./data && sudo chown -R 1000:1000 ./data
```

### Allowed hostnames

To block DNS rebinding attacks, the API only answers requests whose `Host` is
`localhost`, `openkeep` or an IP address, and returns 403 for any other name. If
you reach OpenKeep under another name (a reverse proxy domain, a LAN hostname),
list it in `OPENKEEP_ALLOWED_HOSTS`, comma-separated. Ports are ignored and
wildcards are not supported:

```yaml
    environment:
      - OPENKEEP_ALLOWED_HOSTS=notes.example.com,nas.local
```

### Upgrading from an image that ran as root

Earlier images ran as root unless `user:` was set, so an existing database may be
owned by root, and the new image cannot write to it. Stop the container and
change the owner once before starting the new image (use your own UID:GID if you
set `user:`):

```bash
# Bind mount
sudo chown -R 1000:1000 ./data

# Named volume (replace openkeep_data with your volume name)
docker run --rm --user root --entrypoint chown -v openkeep_data:/app/data openkeep -R 1000:1000 /app/data
```

## MCP Integration

OpenKeep exposes an [MCP (Model Context Protocol)](https://modelcontextprotocol.io) endpoint at `/api/mcp`, allowing AI agents to manage notes and labels via JSON-RPC 2.0.

### Available Tools

| Tool | Description |
|------|-------------|
| `list_notes` | List notes with optional filters (archived, trashed, labelId, search) |
| `get_note` | Get a single note by ID |
| `create_note` | Create a new note or checklist |
| `update_note` | Update an existing note |
| `delete_note` | Permanently delete a note |
| `archive_note` | Archive or unarchive a note |
| `trash_note` | Move a note to trash or restore it |
| `list_labels` | List all labels |
| `create_label` | Create a new label |
| `delete_label` | Delete a label |

### Discovery Sidecar

Both the dev and production containers also start `mcp-announce-start.js`, a Beacon discovery sidecar. It listens on UDP port `DISCOVERY_PORT` (default `9099`) and announces the MCP endpoint on port `MCP_PORT` (default `9847`). If you publish the HTTP port under a different number, set `MCP_PORT` to match. The sidecar keeps its own copy of the tool list, so update it whenever `src/app/api/mcp/tools.ts` changes.

### Register with Claude Code

These commands are for Claude Code running on the host. From a container on the same Docker network, use `http://openkeep:9847/api/mcp` instead.

```bash
# Per-project
claude mcp add -t http open-keep http://localhost:9847/api/mcp

# Global (all projects)
claude mcp add -s user -t http open-keep http://localhost:9847/api/mcp
```
