'use client'

import { useEffect } from 'react'
import { X } from 'lucide-react'
import { Header } from '@/components/Header'
import { Sidebar } from '@/components/Sidebar'
import { NoteEditor } from '@/components/NoteEditor'
import { LabelManager } from '@/components/LabelManager'
import { ImportModal } from '@/components/ImportModal'
import { useUIStore } from '@/stores/uiStore'
import { useLabelStore } from '@/stores/labelStore'
import { useNoteStore } from '@/stores/noteStore'

export function ClientLayout({ children }: { children: React.ReactNode }) {
  const { darkMode, sidebarOpen } = useUIStore()
  const { fetchLabels, error: labelError, clearError: clearLabelError } = useLabelStore()
  const { error: noteError, clearError: clearNoteError } = useNoteStore()
  const error = noteError ?? labelError

  useEffect(() => {
    fetchLabels()
  }, [fetchLabels])

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark')
    } else {
      document.documentElement.classList.remove('dark')
    }
  }, [darkMode])

  return (
    <>
      <Header />
      <div className="flex pt-16">
        <Sidebar />
        <main
          className={`flex-1 transition-all duration-200 ${
            sidebarOpen ? 'ml-64' : 'ml-16'
          }`}
        >
          {error && (
            <div
              role="alert"
              className="mx-6 mt-4 flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/40 dark:text-red-200"
            >
              <span>{error}</span>
              <button
                onClick={() => {
                  clearNoteError()
                  clearLabelError()
                }}
                className="p-1 hover:bg-red-100 dark:hover:bg-red-800 rounded-full"
                aria-label="Dismiss error"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          <div className="p-6">{children}</div>
        </main>
      </div>
      <NoteEditor />
      <LabelManager />
      <ImportModal />
    </>
  )
}
