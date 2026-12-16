'use client'

import { useState } from 'react'
import { X, Plus, Square, Check, ChevronDown, ChevronRight } from 'lucide-react'

interface EditableChecklistItem {
  id: string
  text: string
  isChecked: boolean
}

interface ChecklistEditorProps<T extends EditableChecklistItem> {
  items: T[]
  onChange: (items: T[]) => void
  onAdd: () => void
  className?: string
}

export function ChecklistEditor<T extends EditableChecklistItem>({
  items,
  onChange,
  onAdd,
  className,
}: ChecklistEditorProps<T>) {
  const [completedCollapsed, setCompletedCollapsed] = useState(false)

  const updateChecklistItem = (id: string, text: string) => {
    onChange(items.map((item) => (item.id === id ? { ...item, text } : item)))
  }

  const toggleChecklistItem = (id: string) => {
    onChange(
      items.map((item) =>
        item.id === id ? { ...item, isChecked: !item.isChecked } : item
      )
    )
  }

  const removeChecklistItem = (id: string) => {
    onChange(items.filter((item) => item.id !== id))
  }

  const checkedItems = items.filter((item) => item.isChecked)

  return (
    <div className={className ? `space-y-1 ${className}` : 'space-y-1'}>
      {items.filter((item) => !item.isChecked).map((item) => (
        <div key={item.id} className="flex items-center gap-2 group">
          <button
            onClick={() => toggleChecklistItem(item.id)}
            className="p-0.5"
          >
            <Square className="w-4 h-4 text-gray-400" />
          </button>
          <input
            type="text"
            value={item.text}
            onChange={(e) => updateChecklistItem(item.id, e.target.value)}
            placeholder="List item"
            className="flex-1 bg-transparent text-sm outline-none text-gray-700 dark:text-gray-300"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                onAdd()
              }
            }}
          />
          <button
            onClick={() => removeChecklistItem(item.id)}
            className="p-1 opacity-0 group-hover:opacity-100 hover:bg-gray-200 dark:hover:bg-gray-600 rounded"
          >
            <X className="w-3 h-3 text-gray-500" />
          </button>
        </div>
      ))}
      <button
        onClick={onAdd}
        className="flex items-center gap-2 text-sm text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 py-1"
      >
        <Plus className="w-4 h-4" />
        List item
      </button>

      {checkedItems.length > 0 && (
        <>
          <div className="border-t border-gray-200 dark:border-gray-600 my-2" />
          <button
            onClick={() => setCompletedCollapsed(!completedCollapsed)}
            className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700 dark:hover:text-gray-400 py-1"
          >
            {completedCollapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
            {checkedItems.length} completed{' '}
            {checkedItems.length === 1 ? 'item' : 'items'}
          </button>
          {!completedCollapsed &&
            checkedItems.map((item) => (
              <div key={item.id} className="flex items-center gap-2 group">
                <button
                  onClick={() => toggleChecklistItem(item.id)}
                  className="p-0.5"
                >
                  <Check className="w-4 h-4 text-gray-500" />
                </button>
                <input
                  type="text"
                  value={item.text}
                  onChange={(e) => updateChecklistItem(item.id, e.target.value)}
                  placeholder="List item"
                  className="flex-1 bg-transparent text-sm outline-none line-through text-gray-400 dark:text-gray-500"
                />
                <button
                  onClick={() => removeChecklistItem(item.id)}
                  className="p-1 opacity-0 group-hover:opacity-100 hover:bg-gray-200 dark:hover:bg-gray-600 rounded"
                >
                  <X className="w-3 h-3 text-gray-500" />
                </button>
              </div>
            ))}
        </>
      )}
    </div>
  )
}
