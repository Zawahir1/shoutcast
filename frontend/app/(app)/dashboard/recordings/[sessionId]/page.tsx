'use client'

import { useParams, useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { sessionService } from '@/lib/services/session'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { TranscriptPanel } from '@/components/transcript-panel'
import { ArrowLeft, Download, Play, Pause } from 'lucide-react'
import { format } from 'date-fns'
import { useState, useRef, useEffect } from 'react'
import { Slider } from '@/components/ui/slider'

export default function SessionDetailsPage() {
  const params = useParams()
  const router = useRouter()
  const sessionId = params.sessionId as string
  const [selectedLang, setSelectedLang] = useState<string | null>(null)
  const [outputs, setOutputs] = useState<any[]>([])

  // Fetch session details
  const { data: session, isLoading: isLoadingSession } = useQuery({
    queryKey: ['session', sessionId],
    queryFn: () => sessionService.getSession(sessionId)
  })

  // Fetch segments
  const { data: segments = [], isLoading: isLoadingSegments } = useQuery({
    queryKey: ['session', sessionId, 'segments'],
    queryFn: () => sessionService.getSessionSegments(sessionId)
  })

  // Fetch audio files
  const { data: audioFiles = [], isLoading: isLoadingAudio } = useQuery({
    queryKey: ['session', sessionId, 'audio'],
    queryFn: () => sessionService.getSessionAudio(sessionId)
  })

  // Fetch outputs
  useEffect(() => {
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/live/sessions/${sessionId}/outputs`)
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data) && data.length > 0) {
          setOutputs(data)
          if (!selectedLang) setSelectedLang(data[0].target_lang)
        }
      })
      .catch(err => console.error("Failed to fetch outputs:", err))
  }, [sessionId])

  const originalAudio = audioFiles.find(f => f.role === 'input_original')

  // Find audio for the selected language
  // Fallback to any 'output_translated' if no specific language match (legacy)
  const translatedAudio = audioFiles.find(f =>
    f.role === 'output_translated' &&
    (f.language === selectedLang || (!f.language && outputs.length === 1))
  )

  const isLoading = isLoadingSession || isLoadingSegments || isLoadingAudio

  if (isLoading) {
    return (
      <div className="h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    )
  }

  if (!session) {
    return (
      <div className="h-screen flex flex-col items-center justify-center gap-4">
        <p className="text-lg text-muted-foreground">Session not found</p>
        <Button onClick={() => router.back()}>Go Back</Button>
      </div>
    )
  }

  // Map segments to TranscriptLine format
  const transcriptLines = segments
    .filter((seg: any) => !selectedLang || seg.translated_lang === selectedLang)
    .sort((a: any, b: any) => a.index_in_session - b.index_in_session)
    .map((seg: any) => ({
      id: seg.id.toString(),
      timestamp: format(new Date(seg.created_at), 'h:mm:ss a'),
      originalText: seg.original_text,
      translatedText: seg.translated_text || ''
    }))

  return (
    <div className="h-screen flex flex-col bg-background">
      {/* Header */}
      <div className="border-b border-border bg-white p-6">
        <div className="max-w-7xl mx-auto w-full">
          <Button
            variant="ghost"
            className="mb-4 pl-0 hover:bg-transparent hover:text-primary"
            onClick={() => router.back()}
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Recordings
          </Button>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-foreground mb-1">
                Session Details
              </h1>
              <p className="text-[--color-neutral-600]">
                {format(new Date(session.started_at), 'MMMM d, yyyy • h:mm a')}
              </p>
            </div>

            <div className="flex items-center gap-3 text-sm text-[--color-neutral-600] bg-[--color-neutral-50] px-4 py-2 rounded-full border border-[--color-neutral-200]">
              <span className="font-medium text-foreground">{session.source_language}</span>
              <span className="text-[--color-neutral-400]">→</span>
              <span className="font-medium text-foreground">
                {outputs.length > 0
                  ? outputs.map(o => o.target_lang).join(", ")
                  : session.target_language
                }
              </span>
            </div>

            {/* Language Selector for View/Playback */}
            {outputs.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground">View & Play:</span>
                <select
                  className="bg-background border rounded-md text-sm px-2 py-1"
                  value={selectedLang || ''}
                  onChange={(e) => setSelectedLang(e.target.value)}
                >
                  {outputs.map((out, i) => (
                    <option key={i} value={out.target_lang}>
                      {out.label || out.target_lang}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-6">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* Left Column - Audio Players */}
          <div className="lg:col-span-1 space-y-6">
            <Card className="p-6">
              <h3 className="font-semibold text-foreground mb-4">Recordings</h3>

              <div className="space-y-6">
                {/* Original Audio */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-[--color-neutral-700]">Original Audio</p>
                    {originalAudio && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 text-xs"
                        onClick={() => window.open(`${process.env.NEXT_PUBLIC_API_URL}/files/${originalAudio.object_key}`, '_blank')}
                      >
                        <Download className="w-3 h-3 mr-1" />
                        Download
                      </Button>
                    )}
                  </div>
                  {originalAudio ? (
                    <AudioPlayer
                      src={`${process.env.NEXT_PUBLIC_API_URL}/files/${originalAudio.object_key}`}
                    />
                  ) : (
                    <p className="text-xs text-muted-foreground italic">No original audio available</p>
                  )}
                </div>

                <div className="h-px bg-border" />

                {/* Translated Audio */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-[--color-neutral-700]">Translated Audio</p>
                    {translatedAudio && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 text-xs"
                        onClick={() => window.open(`${process.env.NEXT_PUBLIC_API_URL}/files/${translatedAudio.object_key}`, '_blank')}
                      >
                        <Download className="w-3 h-3 mr-1" />
                        Download
                      </Button>
                    )}
                  </div>
                  {translatedAudio ? (
                    <AudioPlayer
                      src={`${process.env.NEXT_PUBLIC_API_URL}/files/${translatedAudio.object_key}`}
                    />
                  ) : (
                    <p className="text-xs text-muted-foreground italic">No translated audio available</p>
                  )}
                </div>
              </div>
            </Card>

            <Card className="p-6">
              <h3 className="font-semibold text-foreground mb-4">Session Info</h3>
              <div className="space-y-4 text-sm">
                <div className="flex justify-between py-2 border-b border-border">
                  <span className="text-[--color-neutral-600]">Duration</span>
                  <span className="font-medium">
                    {session.total_input_seconds ? `${Math.round(session.total_input_seconds / 60)} min` : 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-border">
                  <span className="text-[--color-neutral-600]">Segments</span>
                  <span className="font-medium">{session.total_segments || 0}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-border">
                  <span className="text-[--color-neutral-600]">Status</span>
                  <span className="capitalize font-medium">{session.status}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-[--color-neutral-600]">Mode</span>
                  <span className="capitalize font-medium">{session.mode}</span>
                </div>
              </div>
            </Card>
          </div>

          {/* Right Column - Transcript */}
          <div className="lg:col-span-2 h-[600px] lg:h-auto">
            <TranscriptPanel lines={transcriptLines} />
          </div>
        </div>
      </div>
    </div>
  )
}

function AudioPlayer({ src }: { src: string }) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)

  const togglePlay = () => {
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause()
      } else {
        audioRef.current.play()
      }
      setIsPlaying(!isPlaying)
    }
  }

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime)
    }
  }

  const handleLoadedMetadata = () => {
    if (audioRef.current) {
      setDuration(audioRef.current.duration)
    }
  }

  const handleSeek = (value: number[]) => {
    if (audioRef.current) {
      audioRef.current.currentTime = value[0]
      setCurrentTime(value[0])
    }
  }

  const formatTime = (time: number) => {
    const minutes = Math.floor(time / 60)
    const seconds = Math.floor(time % 60)
    return `${minutes}:${seconds.toString().padStart(2, '0')}`
  }

  return (
    <div className="bg-[--color-neutral-50] rounded-lg p-3 border border-[--color-neutral-200]">
      <audio
        ref={audioRef}
        src={src}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onEnded={() => setIsPlaying(false)}
      />
      <div className="flex items-center gap-3">
        <button
          onClick={togglePlay}
          className="w-8 h-8 flex items-center justify-center rounded-full bg-white border border-[--color-neutral-200] text-primary hover:bg-[--color-neutral-100] transition-colors shadow-sm"
        >
          {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
        </button>

        <div className="flex-1 space-y-1">
          <Slider
            value={[currentTime]}
            max={duration}
            step={0.1}
            onValueChange={handleSeek}
            className="cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-[--color-neutral-500] font-medium px-0.5">
            <span>{formatTime(currentTime)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>
      </div>
    </div>
  )
}
