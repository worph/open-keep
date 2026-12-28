# OpenKeep - Specification Document

A simple, open-source Google Keep alternative for personal note management.

---

## 1. Overview

**OpenKeep** is a self-hosted, single-user note-taking application that replicates the core functionality and layout of Google Keep. It provides a fast, intuitive interface for capturing and organizing notes and checklists.

### Goals
- Simple, distraction-free note-taking
- Familiar Google Keep-style masonry grid layout
- Self-hosted and privacy-focused
- Lightweight and fast

### Non-Goals
- Multi-user/collaboration features
- Real-time sync across devices (out of initial scope)
- Mobile native apps (web-responsive only)

---

## 2. Core Features

### 2.1 Notes

| Feature | Description |
|---------|-------------|
| Create note | Quick-add input at top |
| Title | Optional note title (text) |
| Content | Note body (text) |
| Color | 12 background color options |
| Pin | Pin notes to top of the grid |
| Archive | Move notes to archive (hidden from main view) |
| Delete | Move to trash (kept there until permanently deleted) |
| Import | Import notes from a Google Keep Takeout ZIP (replaces all existing notes; existing labels are deleted) |

### 2.2 Checklists

| Feature | Description |
|---------|-------------|
| Checkbox items | Add multiple checkbox items to a note |
| Check/uncheck | Toggle item completion |
| Hide completed | Option to collapse checked items |
| Convert | Toggle between text note and checklist |

### 2.3 Labels

| Feature | Description |
|---------|-------------|
| Create label | Create named labels for organization |
| Assign labels | Add one or more labels to a note |
| Filter by label | View all notes with a specific label |
| Edit label | Rename existing labels |
| Delete label | Remove label (unassigns from all notes) |

### 2.4 Search

| Feature | Description |
|---------|-------------|
| Full-text search | Search across titles and content |
| Filter by label | Combine with label filtering |

---

## 3. User Interface Layout

### 3.1 Overall Structure

```
┌─────────────────────────────────────────────────────────────────┐
│  HEADER                                                         │
│  [☰] [Logo] [━━━━━━ Search Bar ━━━━━━] [Grid/List] [🌙]        │
├────────────┬────────────────────────────────────────────────────┤
│            │                                                    │
│  SIDEBAR   │  MAIN CONTENT AREA                                 │
│            │                                                    │
│  • Notes   │  ┌─────────────────────────────────────────────┐   │
│  ─────────│  │  Take a note...              [✓] [🎨] [📌]  │   │
│  Labels    │  └─────────────────────────────────────────────┘   │
│            │                                                    │
│  • Work    │   PINNED                                           │
│  • Personal│  ┌─────────┐ ┌─────────┐ ┌─────────┐              │
│  • Ideas   │  │ Note 1  │ │ Note 2  │ │ Note 3  │              │
│  ─────────│  └─────────┘ └─────────┘ └─────────┘              │
│  • Edit    │                                                    │
│  ─────────│   OTHERS                                           │
│  • Archive │  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐  │
│  • Trash   │  │ Note 4  │ │ Note 5  │ │ Note 6  │ │ Note 7  │  │
│            │  │         │ └─────────┘ └─────────┘ │         │  │
│            │  │         │ ┌─────────┐ ┌─────────┐ └─────────┘  │
│            │  └─────────┘ │ Note 8  │ │ Note 9  │              │
│            │              └─────────┘ └─────────┘              │
└────────────┴────────────────────────────────────────────────────┘
```

### 3.2 Header Components

| Component | Description |
|-----------|-------------|
| Hamburger menu | Toggle sidebar collapse |
| Logo/Title | App branding |
| Search bar | Search input |
| View toggle | Switch between grid and list view |
| Theme toggle | Light/dark mode switch |

### 3.3 Sidebar Navigation

| Section | Items |
|---------|-------|
| Primary | Notes |
| Labels | Dynamic list of user labels + "Edit labels" |
| Secondary | Archive, Trash |

### 3.4 Note Card Components

```
┌──────────────────────────────────┐
│ Note Title                        │  ← Optional title
├──────────────────────────────────┤
│ Note content preview text here    │  ← Content (truncated)
│ that can span multiple lines...   │
├──────────────────────────────────┤
│ [Label1] [Label2]                 │  ← Labels chips
├──────────────────────────────────┤
│ [📌] [🎨] [🏷️] [📁] [🗑️]          │  ← Action bar (on hover)
└──────────────────────────────────┘
```

### 3.5 Note Card Actions (Hover Toolbar)

| Icon | Action |
|------|--------|
| 📌 | Pin/unpin note |
| 🎨 | Change background color |
| 🏷️ | Add label |
| 📁 | Archive/unarchive note |
| 🗑️ | Delete note (move to trash) |

Notes in the trash show only two actions: Restore and Delete forever.

---

## 4. Color Palette

### 4.1 Note Colors (12 options)

| ID | Name | Light Mode | Dark Mode |
|----|------|------------|-----------|
| `default` | Default | `#ffffff` | `#202124` |
| `red` | Red | `#f28b82` | `#5c2b29` |
| `orange` | Orange | `#fbbc04` | `#614a19` |
| `yellow` | Yellow | `#fff475` | `#635d19` |
| `green` | Green | `#ccff90` | `#345920` |
| `teal` | Teal | `#a7ffeb` | `#16504b` |
| `blue` | Blue | `#cbf0f8` | `#2d555e` |
| `darkblue` | Dark Blue | `#aecbfa` | `#1e3a5f` |
| `purple` | Purple | `#d7aefb` | `#42275e` |
| `pink` | Pink | `#fdcfe8` | `#5b2245` |
| `brown` | Brown | `#e6c9a8` | `#442f19` |
| `gray` | Gray | `#e8eaed` | `#3c3f43` |

---

## 5. Data Models

### 5.1 Note

```typescript
interface Note {
  id: string;              // UUID
  title: string;           // Optional
  content: string;
  type: 'note' | 'checklist';
  color: NoteColor;        // Enum of 12 colors
  isPinned: boolean;
  isArchived: boolean;
  isTrashed: boolean;
  trashedAt: Date | null;  // When the note was moved to trash
  labels: string[];        // Array of label IDs
  checklistItems: ChecklistItem[];
  createdAt: Date;
  updatedAt: Date;
  position: number;        // For manual ordering
}
```

### 5.2 ChecklistItem

```typescript
interface ChecklistItem {
  id: string;
  text: string;
  isChecked: boolean;
  position: number;        // For ordering within note
}
```

### 5.3 Label

```typescript
interface Label {
  id: string;
  name: string;            // Unique
  createdAt: Date;
}
```

---

## 6. Views & Routes

| Route | View | Description |
|-------|------|-------------|
| `/` | Home | All active notes (not archived/trashed) |
| `/label/:id` | Label | Notes filtered by specific label |
| `/archive` | Archive | Archived notes |
| `/trash` | Trash | Trashed notes (kept until permanently deleted) |

---

## 7. Interactions

### 7.1 Note Creation
1. Click on "Take a note..." input area
2. Input expands to show title field and toolbar
3. Type title (optional) and content
4. Click outside or press Close to save
5. Empty notes are discarded

### 7.2 Note Editing
1. Click on any note card to open expanded editor
2. Modal/overlay displays full note
3. All fields are editable inline
4. Click outside or press Close to save and close
5. Archiving or trashing the note from the editor also saves the changes

### 7.3 Drag and Drop
- Notes can be reordered via drag and drop
- The dragged card is dimmed in place while a copy follows the pointer; the new order is applied on drop
- Order persists across sessions

---

## 8. Technical Stack (Recommended)

### Frontend
- **Framework**: React 18+ or Vue 3+
- **State**: Zustand or Pinia
- **Styling**: Tailwind CSS
- **Drag & Drop**: @dnd-kit or vue-draggable
- **Icons**: Lucide Icons

### Backend
- **Runtime**: Node.js with Express or Fastify
- **Database**: SQLite (simple) or PostgreSQL
- **ORM**: Prisma or Drizzle

### Alternative: Full-Stack
- **Next.js** or **Nuxt.js** for SSR/SSG
- **SQLite** with file-based storage for simplicity

---

## 9. API Endpoints

### Notes
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/notes` | List notes (filters: `archived`, `trashed`, `labelId`, `q`) |
| POST | `/api/notes` | Create a note |
| PUT | `/api/notes` | Reorder notes (`noteIds` array in the new order) |
| GET | `/api/notes/:id` | Get single note |
| PATCH | `/api/notes/:id` | Update a note (archive/unarchive with `isArchived`, trash/restore with `isTrashed`) |
| DELETE | `/api/notes/:id` | Permanently delete |

### Labels
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/labels` | List all labels |
| POST | `/api/labels` | Create a label |
| PATCH | `/api/labels/:id` | Update label name |
| DELETE | `/api/labels/:id` | Delete a label |

### Search
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/notes?q=` | Search notes |

### Import
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/import` | Replace all notes with an imported Google Keep set (existing labels are deleted) |

### MCP
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/mcp` | Open an SSE session |
| POST | `/api/mcp` | Send a JSON-RPC request |

---

## 10. Settings

| Setting | Options | Default |
|---------|---------|---------|
| Theme | Light / Dark | Light |
| Default view | Grid / List | Grid |

---

## 11. Future Considerations (Out of Scope v1)

- Reminders (date/time notifications)
- Image attachments
- Drawing/handwriting
- Voice notes
- Collaboration/sharing
- Export (JSON, Markdown)
- Mobile apps (PWA first)
- Browser extension
- Sync across devices

---

## 12. File Structure (Suggested)

```
open-keep/
├── src/
│   ├── components/
│   │   ├── Header/
│   │   ├── Sidebar/
│   │   ├── NoteCard/
│   │   ├── NoteEditor/
│   │   ├── NoteGrid/
│   │   ├── ColorPicker/
│   │   ├── LabelPicker/
│   │   └── SearchBar/
│   ├── pages/
│   │   ├── Home/
│   │   ├── Archive/
│   │   ├── Trash/
│   │   └── Label/
│   ├── stores/
│   │   ├── noteStore.ts
│   │   ├── labelStore.ts
│   │   └── uiStore.ts
│   ├── api/
│   │   ├── notes.ts
│   │   ├── labels.ts
│   │   └── search.ts
│   ├── types/
│   │   └── index.ts
│   ├── utils/
│   │   └── helpers.ts
│   └── styles/
│       └── globals.css
├── server/
│   ├── routes/
│   ├── models/
│   ├── controllers/
│   └── db/
├── prisma/
│   └── schema.prisma
└── package.json
```

---

## 13. Success Metrics

- Page load time < 1s
- Note save latency < 100ms
- Supports 10,000+ notes without performance degradation
- Lighthouse score > 90 on all categories
- Works offline (PWA)

---

*Version: 1.0*
*Last Updated: 2026-02-08*
