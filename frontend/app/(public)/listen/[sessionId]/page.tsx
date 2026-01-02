'use client'

import { useState, useEffect, useRef } from 'react'
import { useParams } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

// Simple PCM Player to handle raw audio chunks
class PCMPlayer {
    audioContext: AudioContext | null = null
    nextStartTime: number = 0

    constructor() {
        const AudioContextClass = (window.AudioContext || (window as any).webkitAudioContext)
        // Try to force 16kHz, but browser might ignore it
        this.audioContext = new AudioContextClass({ sampleRate: 16000 })
        console.error(`[PCMPlayer] Context created. State: ${this.audioContext.state}, SampleRate: ${this.audioContext.sampleRate}`)
    }

    async resume() {
        if (this.audioContext && this.audioContext.state === 'suspended') {
            console.error('[PCMPlayer] Resuming context...')
            await this.audioContext.resume()
            console.error(`[PCMPlayer] Resumed. State: ${this.audioContext.state}`)
        }

        // Play a test beep to confirm audio output works
        if (this.audioContext) {
            try {
                const osc = this.audioContext.createOscillator()
                const gain = this.audioContext.createGain()
                osc.connect(gain)
                gain.connect(this.audioContext.destination)
                osc.frequency.value = 440
                gain.gain.value = 0.1
                osc.start()
                osc.stop(this.audioContext.currentTime + 0.2)
                console.error('[PCMPlayer] Played test beep')
            } catch (e) {
                console.error('[PCMPlayer] Failed to play test beep:', e)
            }
        }
    }

    playChunk(arrayBuffer: ArrayBuffer) {
        try {
            if (!this.audioContext) {
                console.error('[PCMPlayer] No AudioContext')
                return
            }

            console.error(`[PCMPlayer] Processing chunk: ${arrayBuffer.byteLength} bytes`)

            const int16Data = new Int16Array(arrayBuffer)
            const float32Data = new Float32Array(int16Data.length)

            let maxAmp = 0
            for (let i = 0; i < int16Data.length; i++) {
                const float = int16Data[i] / 32768.0
                float32Data[i] = float
                if (Math.abs(float) > maxAmp) maxAmp = Math.abs(float)
            }

            console.error(`[PCMPlayer] Playing chunk: ${float32Data.length} samples, Max Amp: ${maxAmp.toFixed(4)}, Context Time: ${this.audioContext.currentTime.toFixed(3)}`)

            const buffer = this.audioContext.createBuffer(1, float32Data.length, 16000)
            buffer.getChannelData(0).set(float32Data)

            const source = this.audioContext.createBufferSource()
            source.buffer = buffer
            source.connect(this.audioContext.destination)

            const currentTime = this.audioContext.currentTime
            if (this.nextStartTime < currentTime) {
                this.nextStartTime = currentTime
            }
            source.start(this.nextStartTime)
            this.nextStartTime += buffer.duration
        } catch (e) {
            console.error('[PCMPlayer] Error in playChunk:', e)
        }
    }

    close() {
        if (this.audioContext) {
            this.audioContext.close()
            this.audioContext = null
        }
    }
}

export default function ListenPage() {
    const params = useParams()
    const sessionId = params.sessionId as string
    const [status, setStatus] = useState<'connecting' | 'connected' | 'disconnected' | 'error'>('connecting')
    const [isPlaying, setIsPlaying] = useState(false)
    const [transcripts, setTranscripts] = useState<Array<{
        id: string
        original: string
        translated: string
        isFinal: boolean
    }>>([])
    const [outputs, setOutputs] = useState<Array<{
        target_lang: string
        voice_id: string
        label: string
    }>>([])
    const [selectedLang, setSelectedLang] = useState<string | null>(null)

    const wsRef = useRef<WebSocket | null>(null)
    const playerRef = useRef<PCMPlayer | null>(null)
    const scrollRef = useRef<HTMLDivElement>(null)
    const isPlayingRef = useRef(false)

    // Sync ref with state
    useEffect(() => {
        isPlayingRef.current = isPlaying
    }, [isPlaying])

    useEffect(() => {
        if (!sessionId) return

        // Fetch available outputs
        fetch(`https://shoutcastvoice.ai/api/live/sessions/${sessionId}/outputs`)
            .then(res => res.json())
            .then(data => {
                if (Array.isArray(data) && data.length > 0) {
                    setOutputs(data)
                    // Default to first language if not selected
                    if (!selectedLang) {
                        setSelectedLang(data[0].target_lang)
                    }
                }
            })
            .catch(err => console.error("Failed to fetch outputs:", err))
    }, [sessionId])

    useEffect(() => {
        if (!sessionId || !selectedLang) return

        // Use the API URL from environment variable
        const wsUrl = `wss://shoutcastvoice.ai/ws/listen/${sessionId}?lang=${selectedLang}`

        const ws = new WebSocket(wsUrl)
        ws.binaryType = 'arraybuffer'
        wsRef.current = ws

        ws.onopen = () => {
            console.log('Connected to session')
            setStatus('connected')
        }

        ws.onmessage = async (event) => {
            // console.log('Received message type:', typeof event.data, event.data)
            if (typeof event.data === 'string') {
                try {
                    const msg = JSON.parse(event.data)
                    handleMessage(msg)
                } catch (e) {
                    console.error('Error parsing message:', e)
                }
            } else if (event.data instanceof ArrayBuffer) {
                // Audio chunk
                console.error(`Received audio chunk: ${event.data.byteLength} bytes`)
                if (playerRef.current && isPlayingRef.current) {
                    playerRef.current.playChunk(event.data)
                } else {
                    console.error('Audio received but player not ready or not playing', {
                        playerExists: !!playerRef.current,
                        isPlaying: isPlayingRef.current
                    })
                }
            } else {
                console.error('Received unknown data type:', event.data)
            }
        }

        ws.onclose = () => {
            console.log('Disconnected')
            setStatus('disconnected')
        }

        ws.onerror = (err) => {
            console.error('WebSocket error:', err)
            setStatus('error')
        }

        return () => {
            ws.close()
            if (playerRef.current) {
                playerRef.current.close()
            }
        }
    }, [sessionId, selectedLang])

    // Auto-scroll to bottom
    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight
        }
    }, [transcripts])

    const handleMessage = (msg: any) => {
        if (msg.type === 'transcription') {
            setTranscripts(prev => {
                const newTranscripts = [...prev]
                const last = newTranscripts[newTranscripts.length - 1]

                // If we have a pending partial transcript, update it or finalize it
                if (last && !last.isFinal) {
                    if (msg.is_final) {
                        // Finalize the last one? Or append new?
                        // The backend sends "partial" updates for the *current* segment.
                        // When "is_final" comes, it's the completed segment.
                        last.original = msg.text
                        last.isFinal = true
                    } else {
                        last.original = msg.text
                    }
                } else {
                    // New segment
                    newTranscripts.push({
                        id: Date.now().toString(),
                        original: msg.text,
                        translated: '',
                        isFinal: msg.is_final || false
                    })
                }
                return newTranscripts
            })
        } else if (msg.type === 'translation') {
            setTranscripts(prev => {
                const newTranscripts = [...prev]
                // Find the corresponding segment or just append to the last one
                // Since translation usually follows transcription, we attach to the last one
                // that doesn't have a translation yet, or the very last one.
                const targetIndex = newTranscripts.findLastIndex(t => !t.translated)
                if (targetIndex !== -1) {
                    newTranscripts[targetIndex].translated = msg.text
                } else {
                    // Fallback: append a new one if somehow we missed the transcript
                    newTranscripts.push({
                        id: Date.now().toString(),
                        original: '',
                        translated: msg.text,
                        isFinal: true
                    })
                }
                return newTranscripts
            })
        }
    }

    const startListening = async () => {
        try {
            if (!playerRef.current) {
                playerRef.current = new PCMPlayer()
            }
            await playerRef.current.resume()
            setIsPlaying(true)
        } catch (e) {
            console.error('Failed to init audio player:', e)
        }
    }

    return (
        <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
            <Card className="w-full max-w-2xl h-[80vh] flex flex-col shadow-xl">
                {/* Header */}
                <div className="p-6 border-b border-border flex items-center justify-between bg-card">
                    <div>
                        <h1 className="text-2xl font-bold text-foreground">Live Session</h1>
                        <div className="flex items-center gap-2 mt-1">
                            <div className={`w-2 h-2 rounded-full ${status === 'connected' ? 'bg-green-500' :
                                status === 'connecting' ? 'bg-yellow-500' : 'bg-red-500'
                                }`} />
                            <span className="text-sm text-muted-foreground capitalize">{status}</span>
                            <span className="text-sm text-muted-foreground capitalize">{status}</span>
                        </div>
                    </div>

                    {/* Language Selector */}
                    {outputs.length > 1 && (
                        <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-muted-foreground">Language:</span>
                            <select
                                className="p-2 border rounded-md bg-background text-sm"
                                value={selectedLang || ''}
                                onChange={(e) => setSelectedLang(e.target.value)}
                            >
                                {outputs.map(out => (
                                    <option key={out.target_lang} value={out.target_lang}>
                                        {out.label || out.target_lang}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}
                </div>

                {!isPlaying && status === 'connected' && (
                    <Button onClick={startListening} className="animate-pulse">
                        Click to Listen 🔊
                    </Button>
                )}
                {isPlaying && (
                    <div className="text-sm font-medium text-primary flex items-center gap-2">
                        <span>Listening</span>
                        <span className="flex gap-1">
                            <span className="w-1 h-3 bg-primary animate-bounce delay-0"></span>
                            <span className="w-1 h-3 bg-primary animate-bounce delay-100"></span>
                            <span className="w-1 h-3 bg-primary animate-bounce delay-200"></span>
                        </span>
                    </div>
                )}


                {/* Transcripts */}
                <div
                    className="flex-1 p-6 overflow-y-auto scroll-smooth"
                    ref={scrollRef}
                >
                    <div className="space-y-6">
                        {transcripts.length === 0 && (
                            <div className="text-center text-muted-foreground py-10">
                                Waiting for speech...
                            </div>
                        )}
                        {transcripts.map((t, i) => (
                            <div key={i} className="flex flex-col gap-2 p-4 rounded-lg bg-muted/30">
                                {t.original && (
                                    <p className="text-sm text-muted-foreground">{t.original}</p>
                                )}
                                {t.translated && (
                                    <p className="text-lg font-medium text-foreground">{t.translated}</p>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            </Card >
        </div >
    )
}
