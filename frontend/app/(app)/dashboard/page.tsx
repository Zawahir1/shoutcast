'use client'

import { useState, useRef, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { authService } from '@/lib/services/auth'
import { LanguageSelect } from '@/components/language-select'
import { VoiceSelect } from '@/components/voice-select'
import { TranscriptPanel } from '@/components/transcript-panel'
import { AudioVisualizer } from '@/components/audio-visualizer'
import api from '@/lib/api'
import { Mic, Loader2, Pause, Play, Square } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { toast } from 'sonner'

export default function DashboardPage() {
  const [mode, setMode] = useState<'live' | 'upload'>('live')

  const [sourceLanguage, setSourceLanguage] = useState('en')

  type OutputConfig = {
    target_lang: string
    voice_id: string
    label: string
  }

  const [outputs, setOutputs] = useState<OutputConfig[]>([
    { target_lang: 'es', voice_id: 'zGjIP4SZlMnY9m93k97r', label: 'Spanish' }
  ])
  const [monitorLanguage, setMonitorLanguage] = useState<string | null>(null)

  const [saveOutputs, setSaveOutputs] = useState(true) // 👈 NEW
  const [isRecording, setIsRecording] = useState(false)
  const [recordingState, setRecordingState] = useState<'idle' | 'recording' | 'paused'>('idle')
  const [isConnecting, setIsConnecting] = useState(false)
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [uploadedFile, setUploadedFile] = useState<File | null>(null)
  const [transcriptLines, setTranscriptLines] = useState<Array<{
    id: string
    timestamp: string
    originalText: string
    translatedText: string
    isPartial?: boolean
    segmentId?: number
  }>>([])
  const [remainingMinutes, setRemainingMinutes] = useState<number | null>(null)
  const [currentPlan, setCurrentPlan] = useState<string | null>(null)

  // Audio Visualization State
  const [audioData, setAudioData] = useState<Uint8Array>(new Uint8Array(0))
  const [audioLevel, setAudioLevel] = useState(0)
  const animationRef = useRef<number>()

  // Listener Stats
  const [listenerStats, setListenerStats] = useState<{
    total: number
    locations: Record<string, number>
  }>({ total: 0, locations: {} })



  // Refs for audio and websocket handling
  const wsRef = useRef<WebSocket | null>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const processorRef = useRef<ScriptProcessorNode | null>(null)
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const nextStartTimeRef = useRef<number>(0)

  useEffect(() => {
    fetchUsage()
  }, [])

  const fetchUsage = async () => {
    try {
      const { data } = await api.get('/usage/me')
      setRemainingMinutes(data.remaining_minutes)
      // Assuming usage endpoint also returns user info or we use authService.getCurrentUser()
      // Let's refetch user profile from auth service if needed or just rely on localStorage for now
      // Actually, let's update fetchUsage to maybe get the plan if available?
      // Or cleaner: Use the localStorage user
      const user = authService.getCurrentUser()
      setCurrentPlan(user?.current_plan || null)
    } catch (error) {
      console.error("Error fetching usage:", error)
    }
  }

  const floatTo16BitPCM = (input: Float32Array) => {
    const output = new Int16Array(input.length)
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]))
      output[i] = s < 0 ? s * 0x8000 : s * 0x7fff
    }
    return output.buffer
  }

  const downsampleBuffer = (buffer: Float32Array, inputRate: number, outputRate: number = 16000) => {
    if (outputRate === inputRate) return buffer
    const sampleRateRatio = inputRate / outputRate
    const newLength = Math.round(buffer.length / sampleRateRatio)
    const result = new Float32Array(newLength)
    let offsetResult = 0
    let offsetBuffer = 0
    while (offsetResult < result.length) {
      const nextOffsetBuffer = Math.round((offsetResult + 1) * sampleRateRatio)
      let accum = 0, count = 0
      for (let i = offsetBuffer; i < nextOffsetBuffer && i < buffer.length; i++) {
        accum += buffer[i]
        count++
      }
      result[offsetResult] = count > 0 ? accum / count : 0
      offsetResult++
      offsetBuffer = nextOffsetBuffer
    }
    return result
  }

  const stopAudioAndConnection = () => {
    if (wsRef.current) {
      wsRef.current.onclose = null
      wsRef.current.close()
      wsRef.current = null
    }

    if (sourceRef.current) {
      sourceRef.current.disconnect()
      sourceRef.current = null
    }

    if (processorRef.current) {
      processorRef.current.disconnect()
      processorRef.current = null
    }

    if (analyserRef.current) {
      analyserRef.current.disconnect()
      analyserRef.current = null
    }

    if (audioContextRef.current) {
      audioContextRef.current.close()
      audioContextRef.current = null
    }

    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current)
    }
  }

  const stopSession = () => {
    if (wsRef.current) {
      // Send end_session message if connected
      if (wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: "end_session" }))
      }
    }

    stopAudioAndConnection()

    setIsRecording(false)
    setRecordingState('idle')
    setIsConnecting(false)
    setIsConnecting(false)
    setSessionId(null)
    setAudioLevel(0)
    setAudioData(new Uint8Array(0))
  }

  const startAudioCapture = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })

      // Fix for Firefox: Use native sample rate
      const track = stream.getAudioTracks()[0]
      const settings = track.getSettings()
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext
      const audioContext = new AudioContextClass({
        sampleRate: settings.sampleRate // Use native rate
      })
      audioContextRef.current = audioContext

      const source = audioContext.createMediaStreamSource(stream)
      sourceRef.current = source

      // Setup Analyser
      const analyser = audioContext.createAnalyser()
      analyser.fftSize = 256
      analyserRef.current = analyser
      source.connect(analyser)

      const processor = audioContext.createScriptProcessor(4096, 1, 1)
      processorRef.current = processor

      // Connect graph: Source -> Analyser -> Processor -> Destination
      // Note: We connect analyser to processor to keep the chain alive, 
      // or just connect source to both independently.
      // Let's connect source -> processor -> dest AND source -> analyser
      source.connect(processor)
      processor.connect(audioContext.destination)

      // Animation Loop for Visualizer
      const updateVisualizer = () => {
        if (!analyser) return

        const dataArray = new Uint8Array(analyser.frequencyBinCount)
        analyser.getByteFrequencyData(dataArray)

        // Calculate volume level (0.0 to 1.0) for button pulse
        let sum = 0
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i]
        }
        const average = sum / dataArray.length
        const level = Math.min(average / 128, 1) // Normalize somewhat

        setAudioLevel(level)
        setAudioData(dataArray)

        animationRef.current = requestAnimationFrame(updateVisualizer)
      }
      updateVisualizer()

      processor.onaudioprocess = (e) => {
        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return

        const inputData = e.inputBuffer.getChannelData(0)
        // Downsample to 16000Hz before sending
        const downsampled = downsampleBuffer(inputData, audioContext.sampleRate, 16000)
        const pcmData = floatTo16BitPCM(downsampled)
        wsRef.current.send(pcmData)
      }
    } catch (error) {
      console.error('Error accessing microphone:', error)
      stopSession()
    }
  }

  const handlePauseRecording = () => {
    stopAudioAndConnection()
    setRecordingState('paused')
    setIsRecording(false)
  }

  const handleResumeRecording = async () => {
    if (!sessionId) return
    setIsConnecting(true)

    try {
      // Reconnect to existing session
      // Use the correct WS URL format matching backend
      const wsUrl = `wss://shoutcastvoice.ai/ws/live/${sessionId}`
      const ws = new WebSocket(wsUrl)
      ws.binaryType = "arraybuffer"
      wsRef.current = ws

      ws.onopen = () => {
        console.log("Resumed connection")
        setIsConnecting(false)
        setRecordingState('recording')
        setIsRecording(true)
        startAudioCapture()
      }

      ws.onmessage = async (event) => {
        if (typeof event.data === "string") {
          const msg = JSON.parse(event.data)

          if (msg.type === "connection_status" && msg.status === "connected") {
            // Handled in onopen mostly, but good to have
          }

          if (msg.type === "transcription") {
            setTranscriptLines(prev => {
              const newLines = [...prev]
              const lastLine = newLines[newLines.length - 1]
              const timestamp = new Date().toLocaleTimeString()

              if (msg.is_final) {
                if (lastLine && lastLine.isPartial) {
                  lastLine.originalText = msg.text
                  lastLine.isPartial = false
                  lastLine.segmentId = msg.segment_id
                } else {
                  newLines.push({
                    id: Date.now().toString(),
                    timestamp,
                    originalText: msg.text,
                    translatedText: "",
                    isPartial: false,
                    segmentId: msg.segment_id
                  })
                }
              } else {
                if (lastLine && lastLine.isPartial) {
                  lastLine.originalText = msg.text
                } else {
                  newLines.push({
                    id: Date.now().toString(),
                    timestamp,
                    originalText: msg.text,
                    translatedText: "",
                    isPartial: true
                  })
                }
              }
              return newLines
            })
          } else if (msg.type === "translation") {
            setTranscriptLines(prev => {
              const newLines = [...prev]
              const lineIndex = newLines.findIndex(l => l.segmentId === msg.segment_id)
              if (lineIndex !== -1) {
                newLines[lineIndex].translatedText = msg.text
              }
              return newLines
            })
          }
        }
      }

      ws.onclose = (event) => {
        console.log("WebSocket closed", event.code, event.reason)
        if (event.code === 4002) {
          toast.error("Session ended: Insufficient credits.")
        }
        stopSession()
        fetchUsage() // Refresh usage after session end
      }

    } catch (error) {
      console.error("Error resuming session:", error)
      setIsConnecting(false)
    }
  }

  const handleStartRecording = async () => {
    if (isRecording) {
      stopSession()
      return
    }

    setIsConnecting(true)
    setTranscriptLines([]) // Clear previous transcript

    try {
      // 1. Create session with authentication
      const { data } = await api.post('/api/live/sessions', {
        source_lang: sourceLanguage,
        outputs: outputs.map(o => ({
          target_lang: o.target_lang,
          voice_id: o.voice_id,
          label: o.label
        })),
        save_outputs: saveOutputs
      })

      setSessionId(data.session_id)

      // 2. Connect WebSocket
      const ws = new WebSocket(data.websocket_url)
      ws.binaryType = "arraybuffer"
      wsRef.current = ws

      ws.onopen = () => {
        console.log("WebSocket connected, waiting for ElevenLabs...")
      }

      ws.onmessage = async (event) => {
        if (typeof event.data === "string") {
          const msg = JSON.parse(event.data)

          if (msg.type === "error") {
            console.error("Session error:", msg.message)
            if (msg.message.includes("Time limit")) {
              toast.error("Session ended: Time limit reached.")
              stopSession()
            }
            return
          }

          if (msg.type === "audience_stats") {
            setListenerStats({
              total: msg.total_listeners,
              locations: msg.stats
            })
            return
          }

          if (msg.type === "audience_stats") {
            setListenerStats({
              total: msg.total_listeners,
              locations: msg.stats
            })
            return
          }

          // Handle connection status
          if (msg.type === "connection_status" && msg.status === "connected") {
            console.log("ElevenLabs connected, starting recording...")
            setIsConnecting(false)
            setIsRecording(true)
            setRecordingState('recording')
            startAudioCapture()
            return
          }

          if (msg.type === "transcription") {
            setTranscriptLines(prev => {
              const newLines = [...prev]
              const lastLine = newLines[newLines.length - 1]
              const timestamp = new Date().toLocaleTimeString()

              if (msg.is_final) {
                // Final segment
                if (lastLine && lastLine.isPartial) {
                  // Update the partial line to be final
                  lastLine.originalText = msg.text
                  lastLine.isPartial = false
                  lastLine.segmentId = msg.segment_id
                } else {
                  // Add new final line
                  newLines.push({
                    id: Date.now().toString(),
                    timestamp,
                    originalText: msg.text,
                    translatedText: "",
                    isPartial: false,
                    segmentId: msg.segment_id
                  })
                }
              } else {
                // Partial segment
                if (lastLine && lastLine.isPartial) {
                  // Update existing partial
                  lastLine.originalText = msg.text
                } else {
                  // Add new partial
                  newLines.push({
                    id: Date.now().toString(),
                    timestamp,
                    originalText: msg.text,
                    translatedText: "",
                    isPartial: true
                  })
                }
              }
              return newLines
            })
          } else if (msg.type === "translation") {
            // Only process translation if it matches the monitored language
            if (monitorLanguage && msg.lang !== monitorLanguage) return

            setTranscriptLines(prev => {
              const newLines = [...prev]
              // Find line by segment_id
              const lineIndex = newLines.findIndex(l => l.segmentId === msg.segment_id)

              if (lineIndex !== -1) {
                newLines[lineIndex].translatedText = msg.text
              } else {
                console.log("Translation for unknown segment:", msg.segment_id)
              }
              return newLines
            })
          }
        }
      }

      ws.onclose = () => {
        console.log("WebSocket closed")
        stopSession()
      }

    } catch (error: any) {
      console.error("Error starting session:", error)
      if (error.response && error.response.status === 402) {
        toast.error("Insufficient minutes. Please upgrade your plan.")
      }
      setIsConnecting(false)
      stopSession()
    }
  }



  const listenerUrl = sessionId && typeof window !== 'undefined' ? `${window.location.origin}/listen/${sessionId}` : ''

  return (
    <div className="h-screen flex flex-col bg-background relative overflow-hidden">
      {/* Header */}
      <div className="border-b border-border bg-white p-6 z-10 flex justify-between items-start">
        <div>
          <h1 className="text-3xl font-bold text-foreground mb-1">Sessions</h1>
          <p className="text-[--color-neutral-600]">Start a live translation session or upload a recording</p>
        </div>
        {currentPlan && (
          <div className="bg-gradient-to-r from-amber-200 to-yellow-400 text-yellow-900 px-4 py-2 rounded-full font-bold shadow-sm border border-yellow-500/20 text-sm">
            {currentPlan} Plan Active
          </div>
        )}
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-auto z-10 pb-32">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 p-6 max-w-7xl">
          {/* Left Column - Controls */}
          <div className="lg:col-span-1 space-y-6">
            {/* Mode Toggle */}
            <Card className="p-6">
              <h3 className="font-semibold text-foreground mb-4">Input Mode</h3>
              <div className="space-y-2">
                <label className="flex items-center gap-3 p-3 border border-border rounded-lg cursor-pointer hover:bg-[--color-neutral-50] transition-colors" style={{ borderColor: mode === 'live' ? 'var(--color-primary)' : 'var(--color-border)' }}>
                  <input
                    type="radio"
                    checked={mode === 'live'}
                    onChange={() => setMode('live')}
                    className="w-4 h-4 accent-[--color-primary]"
                  />
                  <div>
                    <p className="font-medium text-sm text-foreground">Live Mic</p>
                    <p className="text-xs text-[--color-neutral-600]">Real-time meeting translation</p>
                    {remainingMinutes !== null && (
                      <p className={`text-xs mt-1 font-medium ${remainingMinutes < 10 ? 'text-red-500' : 'text-emerald-600'}`}>
                        {remainingMinutes} mins remaining
                      </p>
                    )}
                  </div>
                </label>


              </div>
            </Card>

            {/* Language & Voice Selection */}
            <Card className="p-6 space-y-6">
              <div>
                <h3 className="font-semibold text-foreground mb-4">Source Language</h3>
                <LanguageSelect
                  label="I speak"
                  value={sourceLanguage}
                  onChange={setSourceLanguage}
                />
              </div>

              <div className="border-t border-border pt-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-semibold text-foreground">Target Languages</h3>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setOutputs([...outputs, { target_lang: 'fr', voice_id: 'zGjIP4SZlMnY9m93k97r', label: 'French' }])}
                    disabled={isRecording || outputs.length >= 5}
                  >
                    + Add Language
                  </Button>
                </div>

                <div className="space-y-6">
                  {outputs.map((output, index) => (
                    <div key={index} className="p-4 bg-muted/30 rounded-lg space-y-4 relative group">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-muted-foreground">Output {index + 1}</span>
                        {outputs.length > 1 && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-red-500 hover:text-red-600 hover:bg-red-50"
                            onClick={() => {
                              const newOutputs = [...outputs]
                              newOutputs.splice(index, 1)
                              setOutputs(newOutputs)
                            }}
                            disabled={isRecording}
                          >
                            Remove
                          </Button>
                        )}
                      </div>

                      <LanguageSelect
                        label="Translate to"
                        value={output.target_lang}
                        onChange={(val) => {
                          const newOutputs = [...outputs]
                          newOutputs[index].target_lang = val
                          // Update label roughly based on code (simplified)
                          newOutputs[index].label = val.toUpperCase()
                          setOutputs(newOutputs)
                        }}
                      />

                      <VoiceSelect
                        value={output.voice_id}
                        onChange={(val) => {
                          const newOutputs = [...outputs]
                          newOutputs[index].voice_id = val
                          setOutputs(newOutputs)
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </Card>

            {/* Recording Controls */}
            {mode === 'live' && (
              <Card className="p-6 space-y-4">
                <div className="text-black">
                  <p className="text-sm font-medium mb-2 text-foreground">🎙️ Live Translation</p>
                  <p className="text-xs text-[--color-neutral-600]">Starting a recording creates a session, generates a listener link, and starts the translation process.</p>
                </div>

                {/* Save Outputs Toggle */}
                <div className="flex items-center justify-between p-3 bg-[--color-neutral-50] rounded-lg border border-[--color-neutral-200]">
                  <div>
                    <p className="font-medium text-sm text-foreground">Save Recording</p>
                    <p className="text-xs text-[--color-neutral-600]">Store audio & transcript</p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={saveOutputs}
                      onChange={(e) => setSaveOutputs(e.target.checked)}
                      disabled={isRecording}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-red-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[--color-primary]"></div>
                  </label>
                </div>

                <div className="relative h-16 w-full">
                  <AnimatePresence mode="wait">
                    {!isRecording && recordingState === 'idle' ? (
                      <motion.button
                        key="start"
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        onClick={handleStartRecording}
                        disabled={isConnecting}
                        className={`
                          absolute inset-0 w-full h-full rounded-2xl font-bold text-white text-lg tracking-wide
                          bg-gradient-to-r from-red-600 to-rose-700 
                          hover:shadow-[0_0_30px_rgba(225,29,72,0.4)] hover:scale-[1.02] active:scale-[0.98] 
                          shadow-xl shadow-red-900/20
                          disabled:opacity-70 disabled:cursor-not-allowed disabled:transform-none
                          flex items-center justify-center gap-3
                        `}
                      >
                        {isConnecting ? (
                          <>
                            <Loader2 className="w-6 h-6 animate-spin" />
                            Connecting...
                          </>
                        ) : (
                          <>
                            <Mic className="w-6 h-6" />
                            Start Translating
                          </>
                        )}
                      </motion.button>
                    ) : (
                      <div className="absolute inset-0 flex gap-3">
                        {/* Pause/Resume Button */}
                        <motion.button
                          key="pause"
                          initial={{ x: 0, width: "100%" }}
                          animate={{ x: 0, width: "50%" }}
                          exit={{ x: 0, width: "100%", opacity: 0 }}
                          onClick={recordingState === 'recording' ? handlePauseRecording : handleResumeRecording}
                          className={`
                            flex-1 rounded-2xl font-bold text-white text-lg tracking-wide
                            flex items-center justify-center gap-2
                            transition-all duration-300
                            ${recordingState === 'recording'
                              ? 'bg-amber-500 hover:bg-amber-600 shadow-lg shadow-amber-900/20'
                              : 'bg-emerald-500 hover:bg-emerald-600 shadow-lg shadow-emerald-900/20'
                            }
                          `}
                        >
                          {recordingState === 'recording' ? (
                            <>
                              <Pause className="w-5 h-5" />
                              Pause
                            </>
                          ) : (
                            <>
                              <Play className="w-5 h-5" />
                              Resume
                            </>
                          )}
                        </motion.button>

                        {/* Stop Button */}
                        <motion.button
                          key="stop"
                          initial={{ x: 0, width: "0%", opacity: 0 }}
                          animate={{ x: 0, width: "50%", opacity: 1 }}
                          exit={{ x: 0, width: "0%", opacity: 0 }}
                          onClick={stopSession}
                          className={`
                            flex-1 rounded-2xl font-bold text-white text-lg tracking-wide
                            bg-red-600 hover:bg-red-700 shadow-lg shadow-red-900/20
                            flex items-center justify-center gap-2
                          `}
                        >
                          <Square className="w-5 h-5 fill-current" />
                          Stop
                        </motion.button>
                      </div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Pulse Effect Background (Only when recording) */}
                {recordingState === 'recording' && (
                  <div
                    className="absolute inset-0 rounded-2xl bg-red-500/10 blur-xl pointer-events-none transition-transform duration-75"
                    style={{
                      transform: `scale(${1 + audioLevel * 0.2})`,
                      opacity: Math.min(audioLevel * 2, 0.5)
                    }}
                  />
                )}

                {(isRecording || recordingState === 'paused') && (
                  <div className="bg-[--color-neutral-50] p-3 rounded-lg border border-[--color-neutral-200]">
                    <p className="text-xs text-[--color-neutral-600] mb-2 font-medium">Share with listeners:</p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={listenerUrl}
                        readOnly
                        className="flex-1 px-3 py-2 bg-white border border-[--color-neutral-200] rounded-md text-sm text-[--color-neutral-700]"
                      />
                      <button
                        onClick={() => navigator.clipboard.writeText(listenerUrl)}
                        className="px-4 py-2 bg-[--color-neutral-100] text-[--color-neutral-700] rounded-md text-sm font-semibold hover:bg-[--color-neutral-200] transition-colors"
                      >
                        Copy
                      </button>
                    </div>
                  </div>
                )}

                {/* Listener Stats */}
                {(isRecording || recordingState === 'paused') && listenerStats.total > 0 && (
                  <Card className="p-4 bg-[--color-neutral-50] border-[--color-neutral-200]">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                        <span className="relative flex h-2 w-2">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
                        </span>
                        Live Audience
                      </h4>
                      <span className="text-xs font-bold px-2 py-1 bg-white rounded-full border border-[--color-neutral-200]">
                        {listenerStats.total} listening
                      </span>
                    </div>
                    <div className="space-y-2">
                      {Object.entries(listenerStats.locations).map(([location, count]) => (
                        <div key={location} className="flex justify-between text-xs">
                          <span className="text-[--color-neutral-700]">{location}</span>
                          <span className="font-medium text-[--color-neutral-900]">{count}x</span>
                        </div>
                      ))}
                    </div>
                  </Card>
                )}
              </Card>
            )}

            {/* Upload Controls */}
            {mode === 'upload' && (
              <Card className="p-6 space-y-4">
                <div
                  className="border-2 border-dashed border-[--color-primary] rounded-lg p-8 text-center cursor-pointer hover:bg-[--color-neutral-50] transition-colors"
                  onDrop={(e) => {
                    e.preventDefault()
                    const files = e.dataTransfer.files
                    if (files[0]) setUploadedFile(files[0])
                  }}
                  onDragOver={(e) => e.preventDefault()}
                >
                  <p className="text-2xl mb-2">📁</p>
                  <p className="text-sm font-medium text-foreground">Drop audio file here</p>
                  <p className="text-xs text-[--color-neutral-600]">or click to select</p>
                  <input
                    type="file"
                    accept="audio/*"
                    className="hidden"
                    onChange={(e) => e.target.files?.[0] && setUploadedFile(e.target.files[0])}
                  />
                </div>
                {uploadedFile && (
                  <div className="p-3 bg-[--color-neutral-100] rounded-lg">
                    <p className="text-sm font-medium text-foreground truncate">{uploadedFile.name}</p>
                    <p className="text-xs text-[--color-neutral-600]">Ready to upload</p>
                  </div>
                )}
                <Button className="btn-primary w-full" disabled={!uploadedFile}>
                  Upload & Translate
                </Button>
              </Card>
            )}
          </div>

          {/* Right Column - Transcript */}
          <div className="lg:col-span-2 h-[600px] flex flex-col bg-card rounded-xl border shadow-sm overflow-hidden">
            <div className="p-4 border-b bg-muted/30 flex items-center justify-between">
              <h3 className="font-semibold flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                Live Transcript
              </h3>
              {outputs.length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Monitor:</span>
                  <select
                    className="h-8 text-xs bg-background border rounded-md px-2 min-w-[100px]"
                    value={monitorLanguage || ''}
                    onChange={(e) => setMonitorLanguage(e.target.value)}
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
            <div className="flex-1 overflow-hidden">
              <TranscriptPanel lines={transcriptLines} isLive={isRecording} />
            </div>
          </div>
        </div>
      </div>

      {/* Audio Visualizer Bar */}
      <AudioVisualizer audioData={audioData} audioLevel={audioLevel} isRecording={isRecording} />
    </div>
  )
}
