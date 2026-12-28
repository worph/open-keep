import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { useUIStore } from '@/stores/uiStore'
import { NoteGrid } from '../NoteGrid'
import type { Note } from '@/types'

vi.mock('@dnd-kit/react/sortable', () => ({
  useSortable: () => ({ ref: vi.fn(), isDragging: false }),
}))

function makeNote(id: string, isPinned = false): Note {
  return {
    id,
    title: `Note ${id}`,
    content: '',
    type: 'note',
    color: 'default',
    isPinned,
    isArchived: false,
    isTrashed: false,
    trashedAt: null,
    position: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
    checklistItems: [],
    labels: [],
  }
}

describe('NoteGrid in grid view', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    )
    // jsdom has no layout: without a viewport size masonic renders no cells.
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1024)
    vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(768)
    useUIStore.setState({ gridView: true })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('keeps rendering the other notes when one is removed', () => {
    const notes = ['a', 'b', 'c', 'd'].map((id) => makeNote(id))
    const { rerender } = render(<NoteGrid notes={notes} />)
    expect(screen.getByText('Note d')).toBeInTheDocument()

    rerender(<NoteGrid notes={notes.filter((n) => n.id !== 'b')} />)

    expect(screen.queryByText('Note b')).not.toBeInTheDocument()
    for (const id of ['a', 'c', 'd']) {
      expect(screen.getByText(`Note ${id}`)).toBeInTheDocument()
    }
  })

  it('moves a note between the pinned and unpinned grids', () => {
    const { rerender } = render(
      <NoteGrid notes={[makeNote('a', true), makeNote('b', true), makeNote('c')]} />
    )

    rerender(<NoteGrid notes={[makeNote('a', true), makeNote('b'), makeNote('c')]} />)

    for (const id of ['a', 'b', 'c']) {
      expect(screen.getByText(`Note ${id}`)).toBeInTheDocument()
    }
  })

  it.each([
    ['added', ['a', 'b', 'c'], ['d', 'a', 'b', 'c']],
    ['reordered', ['a', 'b', 'c'], ['c', 'a', 'b']],
  ])('lays out cards by their own height when a note is %s', (_change, before, after) => {
    // One card wide, so masonic stacks everything in a single column.
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(240)
    const heights: Record<string, number> = { a: 50, b: 100, c: 150, d: 200 }
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
      this: HTMLElement
    ) {
      const id = this.textContent?.match(/Note ([a-d])/)?.[1]
      return this.getAttribute('role') === 'gridcell' && id ? heights[id] : 0
    })
    const { rerender } = render(<NoteGrid notes={before.map((id) => makeNote(id))} />)

    rerender(<NoteGrid notes={after.map((id) => makeNote(id))} />)

    let expectedTop = 0
    for (const id of after) {
      const cell = screen.getByText(`Note ${id}`).closest<HTMLElement>('[role="gridcell"]')
      expect(cell?.style.top).toBe(`${expectedTop}px`)
      expectedTop += heights[id] + 16
    }
  })
})
