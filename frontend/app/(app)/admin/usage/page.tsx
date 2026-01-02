'use client'

import { useState, useEffect } from 'react'
import { Card } from '@/components/ui/card'
import api from '@/lib/api'

interface Session {
  id: string
  user_id: string
  user_email: string | null
  mode: string
  status: string
  source_language: string
  target_language: string
  started_at: string
  ended_at: string | null
  total_input_seconds: number | null
}

export default function AdminUsagePage() {
  const [sessions, setSessions] = useState<Session[]>([])
  const [loading, setLoading] = useState(true)
  const [searchEmail, setSearchEmail] = useState('')

  useEffect(() => {
    fetchSessions()
  }, [])

  const fetchSessions = async () => {
    try {
      setLoading(true)
      const { data } = await api.get('/admin/sessions')
      setSessions(data)
    } catch (error) {
      console.error('Error fetching sessions:', error)
    } finally {
      setLoading(false)
    }
  }

  const filteredSessions = sessions.filter(session => {
    if (searchEmail) {
      return session.user_email?.toLowerCase().includes(searchEmail.toLowerCase())
    }
    return true
  })

  // Calculate stats
  const completedSessions = sessions.filter(s => s.status === 'completed')
  const totalMinutes = completedSessions.reduce((sum, s) => sum + (s.total_input_seconds || 0), 0) / 60
  const avgDuration = completedSessions.length > 0
    ? Math.round(totalMinutes / completedSessions.length)
    : 0

  const formatDuration = (seconds: number | null) => {
    if (!seconds) return '0 min'
    const mins = Math.floor(seconds / 60)
    return `${mins} min`
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString()
  }

  return (
    <div className="h-screen flex flex-col bg-background">
      {/* Header */}
      <div className="border-b border-border bg-white p-6">
        <h1 className="text-3xl font-bold text-foreground mb-1">Usage Analytics</h1>
        <p className="text-[--color-neutral-600]">Monitor sessions and platform usage</p>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto">
        <div className="p-6 max-w-7xl">
          {/* Summary Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
            <Card className="p-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs text-[--color-neutral-600] mb-1">Total Sessions</p>
                  <p className="text-2xl font-bold text-foreground">{sessions.length}</p>
                </div>
                <span className="text-2xl">📊</span>
              </div>
            </Card>
            <Card className="p-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs text-[--color-neutral-600] mb-1">Completed</p>
                  <p className="text-2xl font-bold text-foreground">{completedSessions.length}</p>
                </div>
                <span className="text-2xl">✅</span>
              </div>
            </Card>
            <Card className="p-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs text-[--color-neutral-600] mb-1">Total Minutes</p>
                  <p className="text-2xl font-bold text-foreground">{Math.round(totalMinutes)}</p>
                </div>
                <span className="text-2xl">⏱️</span>
              </div>
            </Card>
            <Card className="p-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs text-[--color-neutral-600] mb-1">Avg Duration</p>
                  <p className="text-2xl font-bold text-foreground">{avgDuration} min</p>
                </div>
                <span className="text-2xl">⌛</span>
              </div>
            </Card>
          </div>

          {/* Search Filter */}
          <div className="mb-6">
            <input
              type="text"
              placeholder="Search by user email..."
              value={searchEmail}
              onChange={(e) => setSearchEmail(e.target.value)}
              className="input-field max-w-md"
            />
          </div>

          {/* Sessions Table */}
          {loading ? (
            <Card className="p-8 text-center">
              <p className="text-[--color-neutral-600]">Loading sessions...</p>
            </Card>
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-[--color-neutral-100] border-b border-border">
                    <tr>
                      <th className="text-left p-4 text-sm font-medium text-[--color-neutral-700]">User</th>
                      <th className="text-left p-4 text-sm font-medium text-[--color-neutral-700]">Started</th>
                      <th className="text-left p-4 text-sm font-medium text-[--color-neutral-700]">Duration</th>
                      <th className="text-left p-4 text-sm font-medium text-[--color-neutral-700]">Languages</th>
                      <th className="text-left p-4 text-sm font-medium text-[--color-neutral-700]">Mode</th>
                      <th className="text-left p-4 text-sm font-medium text-[--color-neutral-700]">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSessions.map((session) => (
                      <tr key={session.id} className="border-b border-border hover:bg-[--color-neutral-50]">
                        <td className="p-4 text-sm text-foreground font-medium">
                          {session.user_email || 'Unknown'}
                        </td>
                        <td className="p-4 text-sm text-[--color-neutral-600]">
                          {formatDate(session.started_at)}
                        </td>
                        <td className="p-4 text-sm text-[--color-neutral-600]">
                          {formatDuration(session.total_input_seconds)}
                        </td>
                        <td className="p-4 text-sm text-[--color-neutral-600]">
                          {session.source_language} → {session.target_language}
                        </td>
                        <td className="p-4">
                          <span className="px-2 py-1 rounded text-xs font-medium bg-blue-100 text-blue-700">
                            {session.mode}
                          </span>
                        </td>
                        <td className="p-4">
                          <span className={`px-2 py-1 rounded text-xs font-medium ${session.status === 'completed' ? 'bg-green-100 text-green-700' :
                              session.status === 'running' ? 'bg-yellow-100 text-yellow-700' :
                                'bg-gray-100 text-gray-700'
                            }`}>
                            {session.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {filteredSessions.length === 0 && (
                  <div className="p-8 text-center text-[--color-neutral-600]">
                    {searchEmail ? 'No sessions found for this user' : 'No sessions yet'}
                  </div>
                )}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
