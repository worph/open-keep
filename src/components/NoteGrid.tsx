'use client'

import { useState } from 'react'
import {
  DragDropProvider,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/react'
import { PointerActivationConstraints } from '@dnd-kit/dom'
import { arrayMove } from '@dnd-kit/helpers'
import { Masonry } from 'masonic'
import { useNoteStore } from '@/stores/noteStore'
import { useUIStore } from '@/stores/uiStore'
import { NoteCard, NoteCardContent } from './NoteCard'
import type { Note } from '@/types'

// Card width in px. Keep in sync with the `.masonry-grid` column minimum
// (`minmax(240px, 1fr)`) in src/app/globals.css.
const NOTE_CARD_WIDTH = 240

const sensors = [
  PointerSensor.configure({
    activationConstraints: [
      new PointerActivationConstraints.Distance({ value: 8 }),
    ],
  }),
  KeyboardSensor,
]

interface NoteGridProps {
  notes: Note[]
}

function MasonryGrid({ notes, group }: { notes: Note[]; group: string }) {
  // masonic caches cell positions by index and throws when `items` gets shorter,
  // so remount it (dropping that cache) each time the list shrinks.
  const [layout, setLayout] = useState({ count: notes.length, version: 0 })
  if (layout.count !== notes.length) {
    setLayout({
      count: notes.length,
      version: notes.length < layout.count ? layout.version + 1 : layout.version,
    })
  }

  return (
    <Masonry
      key={layout.version}
      items={notes}
      itemKey={(note: Note) => note.id}
      columnWidth={NOTE_CARD_WIDTH}
      columnGutter={16}
      overscanBy={2}
      render={({ data, index }: { data: Note; index: number }) => (
        <NoteCard note={data} index={index} group={group} />
      )}
    />
  )
}

function ListGrid({ notes, group }: { notes: Note[]; group: string }) {
  return (
    <div className="masonry-grid list-view">
      {notes.map((note, index) => (
        <NoteCard key={note.id} note={note} index={index} group={group} />
      ))}
    </div>
  )
}

export function NoteGrid({ notes }: NoteGridProps) {
  const { gridView } = useUIStore()
  const { reorderNotes } = useNoteStore()
  const [activeId, setActiveId] = useState<string | null>(null)

  const pinnedNotes = notes.filter((note) => note.isPinned)
  const unpinnedNotes = notes.filter((note) => !note.isPinned)

  const activeNote = activeId
    ? notes.find((n) => n.id === activeId) ?? null
    : null

  const handleDragStart = (event: DragStartEvent) => {
    const id = event.operation.source?.id
    setActiveId(id != null ? String(id) : null)
  }

  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveId(null)
    const { source, target } = event.operation

    if (!event.canceled && source && target && source.id !== target.id) {
      const allNotes = [...pinnedNotes, ...unpinnedNotes]
      const oldIndex = allNotes.findIndex((n) => n.id === source.id)
      const newIndex = allNotes.findIndex((n) => n.id === target.id)

      if (oldIndex !== -1 && newIndex !== -1) {
        const newOrder = arrayMove(allNotes, oldIndex, newIndex)
        await reorderNotes(newOrder.map((n) => n.id))
      }
    }
  }

  if (notes.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-gray-400 dark:text-gray-500">
        <p className="text-lg">No notes yet</p>
        <p className="text-sm mt-1">Click the input above to create one</p>
      </div>
    )
  }

  const GridComponent = gridView ? MasonryGrid : ListGrid

  return (
    <DragDropProvider
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      {pinnedNotes.length > 0 && (
        <>
          <h2 className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-3">
            Pinned
          </h2>
          <div className="mb-8">
            <GridComponent notes={pinnedNotes} group="pinned" />
          </div>
          {unpinnedNotes.length > 0 && (
            <h2 className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-3">
              Others
            </h2>
          )}
        </>
      )}

      <GridComponent notes={unpinnedNotes} group="others" />

      <DragOverlay>
        {activeNote ? (
          <div style={{ width: NOTE_CARD_WIDTH }}>
            <NoteCardContent note={activeNote} />
          </div>
        ) : null}
      </DragOverlay>
    </DragDropProvider>
  )
}
