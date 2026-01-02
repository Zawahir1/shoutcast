'use client'

import { useState } from 'react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

interface TranscriptLine {
  id: string
  timestamp: string
  originalText: string
  translatedText: string
}

interface TranscriptPanelProps {
  lines: TranscriptLine[]
  isLive?: boolean
}

export function TranscriptPanel({ lines, isLive = false }: TranscriptPanelProps) {
  const [viewMode, setViewMode] = useState<'original' | 'translated'>('translated')

  return (
    <div className="card h-full flex flex-col">
      <div className="p-4 border-b border-border">
        <h3 className="font-semibold text-foreground mb-3">Transcript</h3>
        <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as 'original' | 'translated')}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="original">Original</TabsTrigger>
            <TabsTrigger value="translated">Translated</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {lines.length === 0 ? (
          <div className="flex items-center justify-center h-full text-center py-8">
            <p className="text-[--color-neutral-500] text-sm">
              {isLive ? 'Awaiting transcript lines...' : 'No transcript available'}
            </p>
          </div>
        ) : (
          lines.map((line) => (
            <div key={line.id} className="space-y-1">
              <p className="text-xs text-[--color-neutral-500]">{line.timestamp}</p>
              <p className="text-sm text-foreground leading-relaxed">
                {viewMode === 'original' ? line.originalText : line.translatedText}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
