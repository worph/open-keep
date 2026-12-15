'use client'

import { useState, useEffect } from 'react'
import { Search, X } from 'lucide-react'
import { useNoteStore } from '@/stores/noteStore'

export function SearchBar() {
  const { searchQuery, setSearchQuery, refetchNotes } = useNoteStore()
  const [localQuery, setLocalQuery] = useState(searchQuery)

  // Debounced search: only runs when the typed query differs from the applied one
  // (so nothing is fetched on mount), and the cleanup cancels the pending timer
  // on every change and on unmount.
  useEffect(() => {
    if (localQuery === useNoteStore.getState().searchQuery) return
    const timeout = setTimeout(() => {
      setSearchQuery(localQuery)
      refetchNotes()
    }, 300)
    return () => clearTimeout(timeout)
  }, [localQuery, setSearchQuery, refetchNotes])

  const handleClear = () => {
    setLocalQuery('')
    setSearchQuery('')
    refetchNotes()
  }

  return (
    <div className="relative flex items-center w-full">
      <div className="absolute left-3">
        <Search className="w-5 h-5 text-gray-400" />
      </div>
      <input
        type="text"
        placeholder="Search"
        value={localQuery}
        onChange={(e) => setLocalQuery(e.target.value)}
        className="w-full pl-10 pr-10 py-3 bg-gray-100 dark:bg-gray-700 rounded-lg text-gray-700 dark:text-gray-200 placeholder-gray-500 dark:placeholder-gray-400 outline-none focus:bg-white dark:focus:bg-gray-600 focus:shadow-md transition-all"
      />
      {localQuery && (
        <button
          onClick={handleClear}
          className="absolute right-3 p-1 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-full"
        >
          <X className="w-4 h-4 text-gray-500" />
        </button>
      )}
    </div>
  )
}
