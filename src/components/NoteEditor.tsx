'use client'

import { useEffect, useState } from 'react'
import {
  Pin,
  PinOff,
  Archive,
  Trash2,
  CheckSquare,
} from 'lucide-react'
import { useNoteStore } from '@/stores/noteStore'
import { useUIStore } from '@/stores/uiStore'
import { ChecklistEditor } from './ChecklistEditor'
import { NotePickerButtons } from './NotePickerButtons'
import { getNoteColor } from '@/lib/utils'
import type { ChecklistItem, UpdateNoteInput } from '@/types'

export function NoteEditor() {
  const { notes, updateNote, archiveNote, trashNote } = useNoteStore()
  const { editingNoteId, setEditingNoteId, darkMode } = useUIStore()

  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [isChecklist, setIsChecklist] = useState(false)
  const [checklistItems, setChecklistItems] = useState<ChecklistItem[]>([])
  const [color, setColor] = useState('default')
  const [isPinned, setIsPinned] = useState(false)
  const [selectedLabelIds, setSelectedLabelIds] = useState<string[]>([])

  const note = notes.find((n) => n.id === editingNoteId)

  useEffect(() => {
    if (note) {
      setTitle(note.title)
      setContent(note.content)
      setIsChecklist(note.type === 'checklist')
      setChecklistItems(note.checklistItems)
      setColor(note.color)
      setIsPinned(note.isPinned)
      setSelectedLabelIds(note.labels.map((l) => l.labelId))
    }
  }, [note])

  if (!note) return null

  const getEdits = (): UpdateNoteInput => ({
    title: title.trim(),
    content: isChecklist ? '' : content.trim(),
    type: isChecklist ? 'checklist' : 'note',
    color,
    isPinned,
    checklistItems: isChecklist
      ? checklistItems.map((item, index) => ({
          ...item,
          position: index,
        }))
      : [],
    labelIds: selectedLabelIds,
  })

  // Each of these keeps the editor open (and the user's edits) if the save failed.
  const handleClose = async () => {
    const saved = await updateNote(note.id, getEdits())
    if (saved) setEditingNoteId(null)
  }

  const handleArchive = async () => {
    const saved = await archiveNote(note.id, getEdits())
    if (saved) setEditingNoteId(null)
  }

  const handleTrash = async () => {
    const saved = await trashNote(note.id, getEdits())
    if (saved) setEditingNoteId(null)
  }

  const toggleChecklist = () => {
    if (!isChecklist) {
      const lines = content
        .split('\n')
        .filter((line) => line.trim())
        .map((line, index) => ({
          id: crypto.randomUUID(),
          text: line,
          isChecked: false,
          position: index,
          noteId: note.id,
        }))
      setChecklistItems(lines.length > 0 ? lines : [])
      setContent('')
    } else {
      const text = checklistItems.map((item) => item.text).join('\n')
      setContent(text)
      setChecklistItems([])
    }
    setIsChecklist(!isChecklist)
  }

  const addChecklistItem = () => {
    setChecklistItems([
      ...checklistItems,
      {
        id: crypto.randomUUID(),
        text: '',
        isChecked: false,
        position: checklistItems.length,
        noteId: note.id,
      },
    ])
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-xl rounded-lg shadow-xl"
        style={{ backgroundColor: getNoteColor(color, darkMode) }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4">
          <div className="flex items-center mb-2">
            <input
              type="text"
              placeholder="Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="flex-1 bg-transparent text-lg font-medium text-gray-800 dark:text-gray-100 placeholder-gray-500 dark:placeholder-gray-400 outline-none"
            />
            <button
              onClick={() => setIsPinned(!isPinned)}
              className="p-2 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-full"
            >
              {isPinned ? (
                <PinOff className="w-5 h-5 text-gray-600 dark:text-gray-300" />
              ) : (
                <Pin className="w-5 h-5 text-gray-600 dark:text-gray-300" />
              )}
            </button>
          </div>

          {isChecklist ? (
            <ChecklistEditor
              items={checklistItems}
              onChange={setChecklistItems}
              onAdd={addChecklistItem}
              className="max-h-80 overflow-y-auto"
            />
          ) : (
            <textarea
              placeholder="Take a note..."
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={6}
              className="w-full bg-transparent text-sm text-gray-700 dark:text-gray-300 placeholder-gray-500 dark:placeholder-gray-400 outline-none resize-none"
            />
          )}

          {selectedLabelIds.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-3">
              {selectedLabelIds.map((labelId) => {
                const noteLabel = note.labels.find((l) => l.labelId === labelId)
                return noteLabel ? (
                  <span
                    key={labelId}
                    className="text-xs px-2 py-0.5 rounded-full bg-gray-200/50 dark:bg-gray-700/50 text-gray-600 dark:text-gray-300"
                  >
                    {noteLabel.label.name}
                  </span>
                ) : null
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between px-3 pb-3">
          <div className="flex items-center gap-1">
            <button
              onClick={toggleChecklist}
              className="p-2 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-full"
              title={isChecklist ? 'Switch to note' : 'Switch to checklist'}
            >
              <CheckSquare className="w-4 h-4 text-gray-600 dark:text-gray-300" />
            </button>

            <NotePickerButtons
              color={color}
              onColorChange={setColor}
              selectedLabelIds={selectedLabelIds}
              setSelectedLabelIds={setSelectedLabelIds}
            />

            <button
              onClick={handleArchive}
              className="p-2 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-full"
              title="Archive"
            >
              <Archive className="w-4 h-4 text-gray-600 dark:text-gray-300" />
            </button>

            <button
              onClick={handleTrash}
              className="p-2 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-full"
              title="Delete"
            >
              <Trash2 className="w-4 h-4 text-gray-600 dark:text-gray-300" />
            </button>
          </div>

          <button
            onClick={handleClose}
            className="px-4 py-1.5 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 rounded"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
