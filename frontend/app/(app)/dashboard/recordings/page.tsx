'use client'

import { useState, useMemo } from 'react'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { RecordingsTable, Recording } from '@/components/recordings-table'
import { sessionService, SessionSummary } from '@/lib/services/session'
import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { toast } from 'sonner'

import { useRouter } from 'next/navigation'

export default function RecordingsPage() {
  const router = useRouter()
  const [searchQuery, setSearchQuery] = useState('')
  const [filterLanguage, setFilterLanguage] = useState('all')

  // Fetch sessions
  const { data: sessions = [], isLoading } = useQuery({
    queryKey: ['sessions'],
    queryFn: () => sessionService.getSessions(100)
  })

  // Fetch usage for stats
  const { data: usage } = useQuery({
    queryKey: ['usage'],
    queryFn: sessionService.getUsage
  })

  // Process data for table
  const recordings: Recording[] = useMemo(() => {
    return sessions.map(session => {
      // Name: First 3 words of transcript (mocked for now as we don't have transcript in summary)
      // Ideally backend should provide a name or we fetch segments. 
      // For now using ID or a placeholder if no name field in session.
      // Actually, let's use "Session {date}" if no name.
      const name = `Session ${format(new Date(session.started_at), 'MMM d')}`

      return {
        id: session.id,
        name: name, // TODO: Get first 3 words of transcript
        date: format(new Date(session.started_at), 'MMM d, yyyy h:mm a'),
        duration: session.total_input_seconds ? `${Math.round(session.total_input_seconds / 60)} min` : '0 min',
        sourceLanguage: session.source_language,
        targetLanguage: session.target_language,
        listenerUrl: `https://shoutcast.ai/s/${session.id}`,
        // We need audio URLs. These would typically come from a separate call or be included.
        // For now, we'll handle actions by fetching details on demand.
      }
    })
  }, [sessions])

  // Filter recordings
  const filteredRecordings = recordings.filter(rec => {
    const matchesSearch = rec.name.toLowerCase().includes(searchQuery.toLowerCase())
    const matchesLanguage = filterLanguage === 'all' ||
      rec.targetLanguage.toLowerCase() === filterLanguage.toLowerCase()
    return matchesSearch && matchesLanguage
  })

  // Calculate Stats
  const stats = useMemo(() => {
    const totalRecordings = usage?.total_sessions || 0

    // Total duration in hours
    const totalDurationSec = usage?.total_input_seconds || 0
    const totalDurationHrs = Math.round(totalDurationSec / 3600)

    // Longest recording
    const longestSession = sessions.reduce((max, curr) =>
      (curr.total_input_seconds || 0) > (max.total_input_seconds || 0) ? curr : max
      , sessions[0])
    const longestDuration = longestSession?.total_input_seconds
      ? `${Math.round(longestSession.total_input_seconds / 60)} min`
      : '0 min'

    const thisMonth = usage?.total_sessions_this_month || 0

    return [
      { label: 'Total Recordings', value: totalRecordings.toString() },
      { label: 'Total Duration', value: `${totalDurationHrs} hrs` },
      { label: 'Longest Recording', value: longestDuration },
      { label: 'This Month', value: thisMonth.toString() },
    ]
  }, [usage, sessions])

  const handleAction = async (action: string, recording: Recording) => {
    console.log('Action:', action, recording.id)

    // Fetch audio files for the session
    if (action.startsWith('download')) {
      try {
        const audioFiles = await sessionService.getSessionAudio(recording.id)
        const original = audioFiles.find(f => f.role === 'user_input') // Adjust role based on backend
        const translated = audioFiles.find(f => f.role === 'model_output') // Adjust role based on backend

        if (action === 'download_original' && original) {
          window.open(`${process.env.NEXT_PUBLIC_API_URL}/files/${original.object_key}`, '_blank')
        } else if (action === 'download_translated' && translated) {
          window.open(`${process.env.NEXT_PUBLIC_API_URL}/files/${translated.object_key}`, '_blank')
        }
      } catch (e) {
        console.error('Failed to get audio files', e)
        toast.error('Could not retrieve audio files for this session.')
      }
    }

    if (action.startsWith('view_transcript') || action.includes('play')) {
      router.push(`/dashboard/recordings/${recording.id}`)
    }
  }

  return (
    <div className="h-screen flex flex-col bg-background">
      {/* Header */}
      <div className="border-b border-border bg-white p-6">
        <h1 className="text-3xl font-bold text-foreground mb-1">Recordings</h1>
        <p style={{ color: '#4b5563' }}>Review and share your past translation sessions</p>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto">
        <div className="p-6 max-w-7xl">
          {/* Filters */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <div className="md:col-span-2">
              <Input
                placeholder="Search recordings by name..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <select
              value={filterLanguage}
              onChange={(e) => setFilterLanguage(e.target.value)}
              className="input-field"
            >
              <option value="all">All Languages</option>
              <option value="Spanish">Spanish</option>
              <option value="Mandarin">Mandarin</option>
              <option value="French">French</option>
              <option value="German">German</option>
            </select>
          </div>

          {/* Statistics */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
            {stats.map((stat, idx) => (
              <Card key={idx} className="p-4">
                <p style={{ fontSize: '0.75rem', color: '#4b5563' }} className="font-medium mb-2">{stat.label}</p>
                <p className="text-2xl font-bold" style={{ color: '#0066ff' }}>{stat.value}</p>
              </Card>
            ))}
          </div>

          {/* Recordings Table */}
          <RecordingsTable recordings={filteredRecordings} onAction={handleAction} />
        </div>
      </div>
    </div>
  )
}
