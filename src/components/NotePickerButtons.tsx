'use client'

import { useState } from 'react'
import { Palette, Tag } from 'lucide-react'
import { ColorPicker } from './ColorPicker'
import { LabelPicker } from './LabelPicker'

interface NotePickerButtonsProps {
  noteId?: string
  color: string
  onColorChange: (color: string) => void
  selectedLabelIds: string[]
  setSelectedLabelIds: (update: (prev: string[]) => string[]) => void
}

export function NotePickerButtons({
  noteId,
  color,
  onColorChange,
  selectedLabelIds,
  setSelectedLabelIds,
}: NotePickerButtonsProps) {
  const [showColorPicker, setShowColorPicker] = useState(false)
  const [showLabelPicker, setShowLabelPicker] = useState(false)

  return (
    <>
      <div className="relative">
        <button
          onClick={() => {
            setShowColorPicker(!showColorPicker)
            setShowLabelPicker(false)
          }}
          className="p-2 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-full"
          title="Background color"
        >
          <Palette className="w-4 h-4 text-gray-600 dark:text-gray-300" />
        </button>
        {showColorPicker && (
          <ColorPicker
            selectedColor={color}
            onSelect={(c) => {
              onColorChange(c)
              setShowColorPicker(false)
            }}
            onClose={() => setShowColorPicker(false)}
          />
        )}
      </div>

      <div className="relative">
        <button
          onClick={() => {
            setShowLabelPicker(!showLabelPicker)
            setShowColorPicker(false)
          }}
          className="p-2 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-full"
          title="Add label"
        >
          <Tag className="w-4 h-4 text-gray-600 dark:text-gray-300" />
        </button>
        {showLabelPicker && (
          <LabelPicker
            noteId={noteId}
            selectedLabelIds={selectedLabelIds}
            onToggle={(labelId) => {
              setSelectedLabelIds((prev) =>
                prev.includes(labelId)
                  ? prev.filter((id) => id !== labelId)
                  : [...prev, labelId]
              )
            }}
            onClose={() => setShowLabelPicker(false)}
          />
        )}
      </div>
    </>
  )
}
