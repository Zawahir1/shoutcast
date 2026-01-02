'use client'

import { useState, useEffect } from 'react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { VoiceCloneModal } from '@/components/voice-clone-modal'
import { voiceService, Voice } from '@/lib/services/voice'
import { authService } from '@/lib/services/auth'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

interface VoiceSelectProps {
  value: string
  onChange: (value: string) => void
}

export function VoiceSelect({ value, onChange }: VoiceSelectProps) {
  const [isPlaying, setIsPlaying] = useState(false)
  const [user, setUser] = useState(authService.getCurrentUser())
  const queryClient = useQueryClient()

  useEffect(() => {
    setUser(authService.getCurrentUser())
  }, [])

  const { data: voices = [], isLoading } = useQuery({
    queryKey: ['voices'],
    queryFn: voiceService.getVoices
  })

  // Group voices by kind
  const systemVoices = voices.filter(v => v.kind === 'system_default')
  const myVoices = voices.filter(v => v.kind === 'user_cloned')

  const handlePreview = () => {
    setIsPlaying(true)
    setTimeout(() => setIsPlaying(false), 2000)
  }

  const handleCloneSuccess = () => {
    queryClient.invalidateQueries({ queryKey: ['voices'] })
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <label className="block text-sm font-medium text-foreground">Translation Voice</label>
        <div className="flex gap-2">
          <Select value={value} onValueChange={onChange} disabled={isLoading}>
            <SelectTrigger style={{ backgroundColor: '#f9fafb', borderColor: '#d1d5db' }} className="flex-1">
              <SelectValue placeholder={isLoading ? "Loading voices..." : "Select a voice"} />
            </SelectTrigger>
            <SelectContent>
              {myVoices.length > 0 && (
                <>
                  <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">My Cloned Voices</div>
                  {myVoices.map((voice) => (
                    <SelectItem key={voice.id} value={voice.provider_voice_id}>
                      {voice.name}
                    </SelectItem>
                  ))}
                  <div className="h-px bg-border my-1" />
                </>
              )}

              <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">System Voices</div>
              {systemVoices.map((voice) => (
                <SelectItem key={voice.id} value={voice.provider_voice_id}>
                  {voice.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            variant="outline"
            onClick={handlePreview}
            disabled={isPlaying || !value}
            className="px-3"
          >
            {isPlaying ? '♪' : '🔊'}
          </Button>
        </div>
      </div>

      {(() => {
        const allowedPlans = ['Silver', 'Gold', 'Platinum']
        const hasPlan = user?.current_plan && allowedPlans.includes(user.current_plan)
        const hasReachedLimit = myVoices.length >= 1

        if (!hasPlan) {
          return (
            <Button
              variant="outline"
              className="w-full border-dashed border-2 opacity-50 cursor-not-allowed"
              onClick={() => toast.error("Upgrade to Silver, Gold, or Platinum to clone voices.")}
            >
              + Clone your own voice (Upgrade Required)
            </Button>
          )
        }

        if (hasReachedLimit) {
          return (
            <Button
              variant="outline"
              className="w-full border-dashed border-2 opacity-50 cursor-not-allowed"
              onClick={() => toast.error("You have reached the limit of 1 cloned voice.")}
            >
              + Clone your own voice (Limit Reached)
            </Button>
          )
        }

        return (
          <VoiceCloneModal onSuccess={handleCloneSuccess}>
            <Button
              variant="outline"
              className="w-full border-dashed border-2 hover:border-[--color-primary] hover:text-[--color-primary] transition-colors"
            >
              + Clone your own voice
            </Button>
          </VoiceCloneModal>
        )
      })()}
    </div>
  )
}
