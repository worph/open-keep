import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { NoteInput } from '../NoteInput'

// Mock the stores
vi.mock('@/stores/noteStore', () => ({
  useNoteStore: () => ({
    createNote: mockCreateNote,
  }),
}))

vi.mock('@/stores/uiStore', () => ({
  useUIStore: () => ({
    darkMode: false,
  }),
}))

const mockCreateNote = vi.fn()

async function typeNoteAndClose() {
  fireEvent.click(screen.getByText('Take a note...'))
  fireEvent.change(screen.getByPlaceholderText('Title'), {
    target: { value: 'My title' },
  })
  fireEvent.change(screen.getByPlaceholderText('Take a note...'), {
    target: { value: 'My content' },
  })
  // Async act: lets handleSubmit settle after createNote resolves
  await act(async () => {
    fireEvent.click(screen.getByText('Close'))
  })
}

describe('NoteInput', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('keeps the draft when createNote fails', async () => {
    mockCreateNote.mockResolvedValue(null)
    render(<NoteInput />)

    await typeNoteAndClose()

    expect(mockCreateNote).toHaveBeenCalledTimes(1)
    expect(screen.getByPlaceholderText('Title')).toHaveValue('My title')
    expect(screen.getByPlaceholderText('Take a note...')).toHaveValue('My content')
  })

  it('clears the draft and collapses when createNote succeeds', async () => {
    mockCreateNote.mockResolvedValue({ id: 'note-1' })
    render(<NoteInput />)

    await typeNoteAndClose()

    expect(mockCreateNote).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'My title', content: 'My content' })
    )
    expect(screen.queryByPlaceholderText('Title')).not.toBeInTheDocument()

    fireEvent.click(screen.getByText('Take a note...'))
    expect(screen.getByPlaceholderText('Title')).toHaveValue('')
    expect(screen.getByPlaceholderText('Take a note...')).toHaveValue('')
  })
})
