import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useNoteStore } from '@/stores/noteStore'
import { useUIStore } from '@/stores/uiStore'
import { NoteEditor } from '../NoteEditor'
import type { Note } from '@/types'

const note: Note = {
  id: 'note-1',
  title: 'Old title',
  content: 'Old content',
  type: 'note',
  color: 'default',
  isPinned: false,
  isArchived: false,
  isTrashed: false,
  trashedAt: null,
  position: 0,
  createdAt: new Date(),
  updatedAt: new Date(),
  checklistItems: [],
  labels: [],
}

describe('NoteEditor', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
    vi.spyOn(console, 'error').mockImplementation(() => {})
    useNoteStore.setState({ notes: [note], error: null })
    useUIStore.setState({ editingNoteId: note.id })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  const actions = [
    ['Archive', { isArchived: true }],
    ['Delete', { isTrashed: true }],
  ] as const

  it.each(actions)('%s saves pending edits in the same request and closes', async (button, flag) => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ ...note, title: 'New title', ...flag }),
    } as Response)

    render(<NoteEditor />)
    fireEvent.change(screen.getByPlaceholderText('Title'), { target: { value: 'New title' } })
    fireEvent.click(screen.getByTitle(button))

    await waitFor(() => expect(useUIStore.getState().editingNoteId).toBeNull())
    expect(fetch).toHaveBeenCalledTimes(1)
    const body = JSON.parse(vi.mocked(fetch).mock.calls[0][1]!.body as string)
    expect(body).toMatchObject({ title: 'New title', content: 'Old content', ...flag })
    expect(useNoteStore.getState().notes).toEqual([])
  })

  it.each(actions)('%s keeps the editor and the edits when the request fails', async (button) => {
    vi.mocked(fetch).mockResolvedValue({ ok: false } as Response)

    render(<NoteEditor />)
    fireEvent.change(screen.getByPlaceholderText('Title'), { target: { value: 'New title' } })
    fireEvent.click(screen.getByTitle(button))

    await waitFor(() => expect(useNoteStore.getState().error).toBe('Failed to update note'))
    expect(useUIStore.getState().editingNoteId).toBe(note.id)
    expect(screen.getByPlaceholderText('Title')).toHaveValue('New title')
    expect(useNoteStore.getState().notes).toEqual([note])
  })
})
