import JSZip from 'jszip'

interface KeepNoteJSON {
  title?: string
  textContent?: string
  listContent?: { text: string; isChecked: boolean }[]
  color?: string
  isPinned?: boolean
  isArchived?: boolean
  isTrashed?: boolean
  annotations?: { title?: string; url?: string; description?: string; source?: string }[]
  createdTimestampUsec?: number
  userEditedTimestampUsec?: number
}

export interface ImportedNote {
  title: string
  content: string
  type: 'note' | 'checklist'
  color: string
  isPinned: boolean
  isArchived: boolean
  isTrashed: boolean
  trashedAt: string | null
  position: number
  createdAt: string
  updatedAt: string
  checklistItems: { text: string; isChecked: boolean; position: number }[]
}

// A Keep JSON file that could not be read or parsed, with the reason.
export interface SkippedKeepFile {
  path: string
  error: string
}

export interface KeepParseResult {
  notes: ImportedNote[]
  skipped: SkippedKeepFile[]
}

const COLOR_MAP: Record<string, string> = {
  DEFAULT: 'default',
  RED: 'red',
  ORANGE: 'orange',
  YELLOW: 'yellow',
  GREEN: 'green',
  TEAL: 'teal',
  BROWN: 'brown',
  PINK: 'pink',
  GRAY: 'gray',
  CERULEAN: 'blue',
}

function usecToISO(usec: number | undefined): string {
  if (!usec) return new Date().toISOString()
  return new Date(usec / 1000).toISOString()
}

// Keep stores links as annotations; append them to the content as a markdown "Links:" section.
function appendAnnotationLinks(content: string, annotations: KeepNoteJSON['annotations']): string {
  if (!annotations || annotations.length === 0) return content
  const links = annotations
    .filter((a) => a.url)
    .map((a) => (a.title ? `- [${a.title}](${a.url})` : `- ${a.url}`))
  if (links.length === 0) return content
  return content ? `${content}\n\n---\nLinks:\n${links.join('\n')}` : `Links:\n${links.join('\n')}`
}

function mapKeepNote(raw: KeepNoteJSON): ImportedNote {
  const isChecklist = Array.isArray(raw.listContent) && raw.listContent.length > 0
  const color = COLOR_MAP[raw.color || 'DEFAULT'] || 'default'

  const content = appendAnnotationLinks(raw.textContent || '', raw.annotations)

  const checklistItems = isChecklist
    ? raw.listContent!.map((item, i) => ({
        text: item.text,
        isChecked: item.isChecked,
        position: i,
      }))
    : []

  const isTrashed = raw.isTrashed || false

  return {
    title: raw.title || '',
    content: isChecklist ? '' : content,
    type: isChecklist ? 'checklist' : 'note',
    color,
    isPinned: raw.isPinned || false,
    isArchived: raw.isArchived || false,
    isTrashed,
    trashedAt: isTrashed ? usecToISO(raw.userEditedTimestampUsec) : null,
    position: 0, // assigned after sorting
    createdAt: usecToISO(raw.createdTimestampUsec),
    updatedAt: usecToISO(raw.userEditedTimestampUsec),
    checklistItems,
  }
}

// Parses a Takeout ZIP and reports the Keep files that could not be parsed.
export async function parseKeepZipWithReport(file: File): Promise<KeepParseResult> {
  const zip = await JSZip.loadAsync(file)
  const notes: ImportedNote[] = []
  const skipped: SkippedKeepFile[] = []

  const jsonFiles = Object.keys(zip.files).filter(
    (path) => path.endsWith('.json') && path.includes('Keep/')
  )

  for (const path of jsonFiles) {
    try {
      const text = await zip.files[path].async('text')
      const raw: KeepNoteJSON = JSON.parse(text)
      const note = mapKeepNote(raw)

      // Skip blank notes
      if (!note.title && !note.content && note.checklistItems.length === 0) {
        continue
      }

      notes.push(note)
    } catch (error) {
      skipped.push({ path, error: error instanceof Error ? error.message : String(error) })
    }
  }

  // Sort by edited timestamp descending (most recent first), assign positions
  notes.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
  notes.forEach((note, i) => {
    note.position = i
  })

  return { notes, skipped }
}

export async function parseKeepZip(file: File): Promise<ImportedNote[]> {
  return (await parseKeepZipWithReport(file)).notes
}
