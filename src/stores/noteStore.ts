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
  updateNote: (id: string, input: UpdateNoteInput) => Promise<boolean>
  deleteNote: (id: string) => Promise<void>
  archiveNote: (id: string) => Promise<void>
  unarchiveNote: (id: string) => Promise<void>
  trashNote: (id: string) => Promise<void>
  restoreNote: (id: string) => Promise<void>
  togglePin: (id: string) => Promise<void>
  reorderNotes: (noteIds: string[]) => Promise<void>
}

// Identifies the most recent fetchNotes call; responses from older calls are dropped.
let latestFetchId = 0
// Filters of the most recent fetchNotes call (the current view), reused by refetchNotes.
let lastFetchParams: FetchNotesParams | undefined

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
    try {
      const res = await fetch(`/api/notes/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      })
      if (!res.ok) throw new Error('Failed to update note')
      const updatedNote = await res.json()
      set((state) => ({
        notes: state.notes.map((n) => (n.id === id ? updatedNote : n)),
      }))
      return true
    } catch (error) {
      console.error('Failed to update note:', error)
      set({ error: (error as Error).message })
      return false
    }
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

  archiveNote: async (id) => {
    if (!(await get().updateNote(id, { isArchived: true }))) return
    set((state) => ({ notes: state.notes.filter((n) => n.id !== id) }))
  },

  unarchiveNote: async (id) => {
    if (!(await get().updateNote(id, { isArchived: false }))) return
    set((state) => ({ notes: state.notes.filter((n) => n.id !== id) }))
  },

  trashNote: async (id) => {
    if (!(await get().updateNote(id, { isTrashed: true }))) return
    set((state) => ({ notes: state.notes.filter((n) => n.id !== id) }))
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
      set({ notes: previous, error: (error as Error).message })
    }
  },
}))
