import { create } from 'zustand'
import type { Note, CreateNoteInput, UpdateNoteInput } from '@/types'

type FetchNotesParams = { archived?: boolean; trashed?: boolean; labelId?: string }

interface NoteState {
  notes: Note[]
  loading: boolean
  error: string | null
  searchQuery: string
  setSearchQuery: (query: string) => void
  clearError: () => void
  fetchNotes: (params?: FetchNotesParams) => Promise<void>
  refetchNotes: () => Promise<void>
  createNote: (input: CreateNoteInput) => Promise<Note | null>
  // Pass a function when the input depends on the note's current value: it runs
  // once earlier updates of the same note have finished.
  updateNote: (
    id: string,
    input: UpdateNoteInput | ((current: Note) => UpdateNoteInput)
  ) => Promise<boolean>
  deleteNote: (id: string) => Promise<void>
  // `edits` are saved in the same request; resolves to false if it failed.
  archiveNote: (id: string, edits?: UpdateNoteInput) => Promise<boolean>
  unarchiveNote: (id: string) => Promise<void>
  trashNote: (id: string, edits?: UpdateNoteInput) => Promise<boolean>
  restoreNote: (id: string) => Promise<void>
  togglePin: (id: string) => Promise<void>
  reorderNotes: (noteIds: string[]) => Promise<void>
}

// Identifies the most recent fetchNotes call; responses from older calls are dropped.
let latestFetchId = 0
// Filters of the most recent fetchNotes call (the current view), reused by refetchNotes.
let lastFetchParams: FetchNotesParams | undefined
// Identifies the most recent reorderNotes call; an older one that fails must not undo it.
let latestReorderId = 0
// Last queued update per note, so updates of one note are sent one at a time.
// Never rejects; resolves to the note as last saved by the queue, if any.
const updateQueues = new Map<string, Promise<Note | undefined>>()

export const useNoteStore = create<NoteState>((set, get) => ({
  notes: [],
  loading: false,
  error: null,
  searchQuery: '',

  setSearchQuery: (query) => set({ searchQuery: query }),

  clearError: () => set({ error: null }),

  fetchNotes: async (params) => {
    const fetchId = ++latestFetchId
    lastFetchParams = params
    set({ loading: true, error: null })
    try {
      const searchParams = new URLSearchParams()
      if (params?.archived) searchParams.set('archived', 'true')
      if (params?.trashed) searchParams.set('trashed', 'true')
      if (params?.labelId) searchParams.set('labelId', params.labelId)

      const query = get().searchQuery
      if (query) searchParams.set('q', query)

      const url = `/api/notes${searchParams.toString() ? `?${searchParams}` : ''}`
      const res = await fetch(url)
      if (!res.ok) throw new Error('Failed to fetch notes')
      const notes = await res.json()
      if (fetchId !== latestFetchId) return
      set({ notes, loading: false })
    } catch (error) {
      if (fetchId !== latestFetchId) return
      console.error('Failed to fetch notes:', error)
      set({ error: (error as Error).message, loading: false })
    }
  },

  refetchNotes: () => get().fetchNotes(lastFetchParams),

  createNote: async (input) => {
    try {
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      })
      if (!res.ok) throw new Error('Failed to create note')
      const note = await res.json()
      set((state) => ({ notes: [note, ...state.notes] }))
      return note
    } catch (error) {
      console.error('Failed to create note:', error)
      set({ error: (error as Error).message })
      return null
    }
  },

  updateNote: async (id, input) => {
    const findNote = () => get().notes.find((n) => n.id === id)
    // Fallback for when the user leaves the view while this update is queued.
    const noteAtCall = findNote()
    let ok = false

    const send = async (lastSaved?: Note): Promise<Note | undefined> => {
      try {
        let body = input
        if (typeof body === 'function') {
          const current = lastSaved ?? findNote() ?? noteAtCall
          if (!current) throw new Error('Failed to update note')
          body = body(current)
        }
        const res = await fetch(`/api/notes/${id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
        if (!res.ok) throw new Error('Failed to update note')
        const updatedNote: Note = await res.json()
        set((state) => ({
          notes: state.notes.map((n) => (n.id === id ? updatedNote : n)),
        }))
        ok = true
        return updatedNote
      } catch (error) {
        console.error('Failed to update note:', error)
        set({ error: (error as Error).message })
        return lastSaved
      }
    }

    const previous = updateQueues.get(id)
    const run = previous ? previous.then(send) : send()
    updateQueues.set(id, run)
    await run
    if (updateQueues.get(id) === run) updateQueues.delete(id)
    return ok
  },

  deleteNote: async (id) => {
    try {
      const res = await fetch(`/api/notes/${id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error('Failed to delete note')
      set((state) => ({ notes: state.notes.filter((n) => n.id !== id) }))
    } catch (error) {
      console.error('Failed to delete note:', error)
      set({ error: (error as Error).message })
    }
  },

  archiveNote: async (id, edits) => {
    if (!(await get().updateNote(id, { ...edits, isArchived: true }))) return false
    set((state) => ({ notes: state.notes.filter((n) => n.id !== id) }))
    return true
  },

  unarchiveNote: async (id) => {
    if (!(await get().updateNote(id, { isArchived: false }))) return
    set((state) => ({ notes: state.notes.filter((n) => n.id !== id) }))
  },

  trashNote: async (id, edits) => {
    if (!(await get().updateNote(id, { ...edits, isTrashed: true }))) return false
    set((state) => ({ notes: state.notes.filter((n) => n.id !== id) }))
    return true
  },

  restoreNote: async (id) => {
    if (!(await get().updateNote(id, { isTrashed: false }))) return
    set((state) => ({ notes: state.notes.filter((n) => n.id !== id) }))
  },

  togglePin: async (id) => {
    const note = get().notes.find((n) => n.id === id)
    if (note) {
      await get().updateNote(id, { isPinned: !note.isPinned })
    }
  },

  reorderNotes: async (noteIds) => {
    const reorderId = ++latestReorderId
    const previous = get().notes
    const byId = new Map(previous.map((n) => [n.id, n]))
    const ordered = noteIds.map((id) => byId.get(id)).filter((n): n is Note => !!n)
    const listed = new Set(noteIds)
    set({ notes: [...ordered, ...previous.filter((n) => !listed.has(n.id))] })
    try {
      const res = await fetch('/api/notes', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ noteIds }),
      })
      if (!res.ok) throw new Error('Failed to reorder notes')
    } catch (error) {
      console.error('Failed to reorder notes:', error)
      set({ error: (error as Error).message })
      if (reorderId !== latestReorderId) return
      // Restore only the order: notes may have been added, edited or removed
      // since. Notes that were not there before keep their place.
      const rank = new Map(previous.map((n, index) => [n.id, index]))
      set((state) => {
        const restored = state.notes
          .filter((n) => rank.has(n.id))
          .sort((a, b) => rank.get(a.id)! - rank.get(b.id)!)
        let next = 0
        return { notes: state.notes.map((n) => (rank.has(n.id) ? restored[next++] : n)) }
      })
    }
  },
}))
