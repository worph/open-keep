import { describe, it, expect } from 'vitest'
import JSZip from 'jszip'
import { parseKeepZipWithReport } from '../importKeep'

async function buildZip(entries: Record<string, string | object>): Promise<File> {
  const zip = new JSZip()
  for (const [path, value] of Object.entries(entries)) {
    zip.file(path, typeof value === 'string' ? value : JSON.stringify(value))
  }
  const data = await zip.generateAsync({ type: 'uint8array' })
  return new File([data], 'takeout.zip', { type: 'application/zip' })
}

// 2023-11-14T22:13:20.000Z
const EDITED_USEC = 1700000000000000
// 2023-01-01T00:00:00.000Z
const CREATED_USEC = 1672531200000000

describe('parseKeepZipWithReport', () => {
  it('maps a text note with color and timestamps', async () => {
    const file = await buildZip({
      'Takeout/Keep/text.json': {
        title: 'Hello',
        textContent: 'World',
        color: 'CERULEAN',
        isPinned: true,
        isArchived: true,
        isTrashed: false,
        createdTimestampUsec: CREATED_USEC,
        userEditedTimestampUsec: EDITED_USEC,
      },
    })

    const { notes } = await parseKeepZipWithReport(file)

    expect(notes).toEqual([
      {
        title: 'Hello',
        content: 'World',
        type: 'note',
        color: 'blue',
        isPinned: true,
        isArchived: true,
        isTrashed: false,
        trashedAt: null,
        position: 0,
        createdAt: '2023-01-01T00:00:00.000Z',
        updatedAt: '2023-11-14T22:13:20.000Z',
        checklistItems: [],
      },
    ])
  })

  it('maps unknown colors to default and sets trashedAt for trashed notes', async () => {
    const file = await buildZip({
      'Takeout/Keep/trashed.json': {
        title: 'Gone',
        color: 'PURPLE_SPARKLE',
        isTrashed: true,
        createdTimestampUsec: CREATED_USEC,
        userEditedTimestampUsec: EDITED_USEC,
      },
    })

    const { notes: [note] } = await parseKeepZipWithReport(file)

    expect(note.color).toBe('default')
    expect(note.isTrashed).toBe(true)
    expect(note.trashedAt).toBe('2023-11-14T22:13:20.000Z')
  })

  it('turns listContent into checklist items and clears content', async () => {
    const file = await buildZip({
      'Takeout/Keep/list.json': {
        title: 'Groceries',
        textContent: 'ignored',
        listContent: [
          { text: 'Milk', isChecked: true },
          { text: 'Eggs', isChecked: false },
        ],
        createdTimestampUsec: CREATED_USEC,
        userEditedTimestampUsec: EDITED_USEC,
      },
    })

    const { notes: [note] } = await parseKeepZipWithReport(file)

    expect(note.type).toBe('checklist')
    expect(note.content).toBe('')
    expect(note.checklistItems).toEqual([
      { text: 'Milk', isChecked: true, position: 0 },
      { text: 'Eggs', isChecked: false, position: 1 },
    ])
  })

  it('appends annotation links as markdown', async () => {
    const file = await buildZip({
      'Takeout/Keep/links.json': {
        title: 'Reading',
        textContent: 'Body',
        annotations: [
          { title: 'Example', url: 'https://example.com' },
          { url: 'https://bare.example' },
          { title: 'No url' },
        ],
        createdTimestampUsec: CREATED_USEC,
        userEditedTimestampUsec: EDITED_USEC,
      },
      'Takeout/Keep/links-only.json': {
        annotations: [{ url: 'https://only.example' }],
        createdTimestampUsec: CREATED_USEC,
        userEditedTimestampUsec: EDITED_USEC - 1000,
      },
    })

    const { notes } = await parseKeepZipWithReport(file)

    expect(notes[0].content).toBe(
      'Body\n\n---\nLinks:\n- [Example](https://example.com)\n- https://bare.example'
    )
    expect(notes[1].content).toBe('Links:\n- https://only.example')
  })

  it('ignores non-Keep json, invalid json and blank notes', async () => {
    const file = await buildZip({
      'Takeout/Keep/good.json': {
        title: 'Keep me',
        createdTimestampUsec: CREATED_USEC,
        userEditedTimestampUsec: EDITED_USEC,
      },
      'Takeout/Drive/other.json': {
        title: 'Not a Keep note',
        createdTimestampUsec: CREATED_USEC,
        userEditedTimestampUsec: EDITED_USEC,
      },
      'Takeout/Keep/broken.json': '{ not json',
      'Takeout/Keep/blank.json': {
        title: '',
        textContent: '',
        createdTimestampUsec: CREATED_USEC,
        userEditedTimestampUsec: EDITED_USEC,
      },
      'Takeout/Keep/note.html': '<p>html export</p>',
    })

    const { notes } = await parseKeepZipWithReport(file)

    expect(notes.map((n) => n.title)).toEqual(['Keep me'])
  })

  it('orders notes by edited timestamp descending and assigns positions', async () => {
    const file = await buildZip({
      'Takeout/Keep/old.json': {
        title: 'Old',
        createdTimestampUsec: CREATED_USEC,
        userEditedTimestampUsec: EDITED_USEC - 2_000_000_000,
      },
      'Takeout/Keep/new.json': {
        title: 'New',
        createdTimestampUsec: CREATED_USEC,
        userEditedTimestampUsec: EDITED_USEC,
      },
      'Takeout/Keep/mid.json': {
        title: 'Mid',
        createdTimestampUsec: CREATED_USEC,
        userEditedTimestampUsec: EDITED_USEC - 1_000_000_000,
      },
    })

    const { notes } = await parseKeepZipWithReport(file)

    expect(notes.map((n) => [n.title, n.position])).toEqual([
      ['New', 0],
      ['Mid', 1],
      ['Old', 2],
    ])
  })

  it('reports files that fail to parse instead of dropping them silently', async () => {
    const file = await buildZip({
      'Takeout/Keep/good.json': {
        title: 'Keep me',
        createdTimestampUsec: CREATED_USEC,
        userEditedTimestampUsec: EDITED_USEC,
      },
      'Takeout/Keep/broken.json': '{ not json',
      'Takeout/Keep/blank.json': { title: '', textContent: '' },
    })

    const { notes, skipped } = await parseKeepZipWithReport(file)

    expect(notes.map((n) => n.title)).toEqual(['Keep me'])
    expect(skipped).toHaveLength(1)
    expect(skipped[0].path).toBe('Takeout/Keep/broken.json')
    expect(skipped[0].error).toEqual(expect.any(String))
  })
})
