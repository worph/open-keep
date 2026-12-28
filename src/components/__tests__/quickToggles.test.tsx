import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useLabelStore } from '@/stores/labelStore'
import { useNoteStore } from '@/stores/noteStore'
import { LabelPicker } from '../LabelPicker'
import { NoteCardContent } from '../NoteCard'
import type { Label, Note } from '@/types'

const labels: Label[] = [
  { id: 'l1', name: 'Work', createdAt: new Date() },
  { id: 'l2', name: 'Home', createdAt: new Date() },
]

const note: Note = {
  id: 'note-1',
  title: 'List',
  content: '',
  type: 'checklist',
  color: 'default',
  isPinned: false,
  isArchived: false,
  isTrashed: false,
  trashedAt: null,
  position: 0,
  createdAt: new Date(),
  updatedAt: new Date(),
  checklistItems: ['A', 'B'].map((text, position) => ({
    id: text,
    text: `Item ${text}`,
    isChecked: false,
    position,
    noteId: 'note-1',
  })),
  labels: [],
}

// The components keep their initial props, as they do until a response arrives.
describe('a second toggle before the first is saved', () => {
  let saved: Note
  let respond: (() => void)[]

  beforeEach(() => {
    saved = note
    respond = []
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((resolve) => {
            respond.push(() => {
              const { labelIds, ...fields } = JSON.parse(init.body as string)
              saved = { ...saved, ...fields }
              if (labelIds) {
                saved.labels = labelIds.map((labelId: string) => ({
                  noteId: note.id,
                  labelId,
                  label: labels.find((l) => l.id === labelId)!,
                }))
              }
              const response = saved
              resolve({ ok: true, json: () => Promise.resolve(response) })
            })
          })
      )
    )
    useNoteStore.setState({ notes: [note], error: null })
    useLabelStore.setState({ labels })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  async function respondToBoth() {
    expect(fetch).toHaveBeenCalledTimes(1)
    respond[0]()
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
    respond[1]()
    await waitFor(() => expect(useNoteStore.getState().notes[0]).toBe(saved))
  }

  it('keeps both checklist ticks', async () => {
    render(<NoteCardContent note={note} />)
    fireEvent.click(screen.getByText('Item A'))
    fireEvent.click(screen.getByText('Item B'))
    await respondToBoth()

    expect(saved.checklistItems.map((item) => item.isChecked)).toEqual([true, true])
  })

  it('keeps both labels', async () => {
    render(<LabelPicker noteId={note.id} selectedLabelIds={[]} onClose={() => {}} />)
    fireEvent.click(screen.getByText('Work'))
    fireEvent.click(screen.getByText('Home'))
    await respondToBoth()

    expect(saved.labels.map((l) => l.labelId)).toEqual(['l1', 'l2'])
  })
})
