'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ChevronDown, Download, MoreHorizontal, Play, FileText } from 'lucide-react'

export interface Recording {
  id: string
  name: string
  date: string
  duration: string
  sourceLanguage: string
  targetLanguage: string
  listenerUrl: string
  originalAudioUrl?: string
  translatedAudioUrl?: string
}

interface RecordingsTableProps {
  recordings: Recording[]
  onAction: (action: string, recording: Recording) => void
}

export function RecordingsTable({ recordings, onAction }: RecordingsTableProps) {
  return (
    <div className="card overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Recording Name</TableHead>
            <TableHead className="hidden sm:table-cell">Date & Time</TableHead>
            <TableHead className="hidden md:table-cell">Duration</TableHead>
            <TableHead className="hidden lg:table-cell">Languages</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {recordings.map((recording) => (
            <TableRow key={recording.id} className="hover:bg-[--color-neutral-50]">
              <TableCell>
                <div className="space-y-1">
                  <p className="font-medium text-foreground">{recording.name}</p>
                  <p className="text-xs text-[--color-neutral-500] sm:hidden">{recording.date}</p>
                </div>
              </TableCell>
              <TableCell className="hidden sm:table-cell text-sm text-[--color-neutral-600]">
                {recording.date}
              </TableCell>
              <TableCell className="hidden md:table-cell text-sm text-[--color-neutral-600]">
                {recording.duration}
              </TableCell>
              <TableCell className="hidden lg:table-cell">
                <span className="text-sm text-[--color-neutral-600]">
                  {recording.sourceLanguage} → {recording.targetLanguage}
                </span>
              </TableCell>
              <TableCell className="text-right">
                <div className="flex gap-2 justify-end">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" size="sm" className="text-xs gap-1">
                        <Download className="w-3 h-3" />
                        Download
                        <ChevronDown className="w-3 h-3 opacity-50" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => onAction('download_original', recording)}>
                        Download Original
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onAction('download_translated', recording)}>
                        Download Translated
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                        <MoreHorizontal className="w-4 h-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => onAction('play_translated', recording)}>
                        <Play className="w-4 h-4 mr-2" /> Hear Translated
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onAction('play_original', recording)}>
                        <Play className="w-4 h-4 mr-2" /> Hear Original
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onAction('view_transcript_original', recording)}>
                        <FileText className="w-4 h-4 mr-2" /> See Original Transcript
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onAction('view_transcript_translated', recording)}>
                        <FileText className="w-4 h-4 mr-2" /> See Translated Transcript
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {recordings.length === 0 && (
        <div className="p-12 text-center">
          <p className="text-lg font-medium text-[--color-neutral-600] mb-2">No recordings yet</p>
          <p className="text-sm text-[--color-neutral-500]">Start a session to create your first recording</p>
        </div>
      )}
    </div>
  )
}
