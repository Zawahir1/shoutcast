'use client'

import { useEffect, useRef } from 'react'

interface AudioVisualizerProps {
    audioData: Uint8Array
    audioLevel: number
    isRecording: boolean
}

export function AudioVisualizer({ audioData, audioLevel, isRecording }: AudioVisualizerProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const phaseRef = useRef(0)

    useEffect(() => {
        const canvas = canvasRef.current
        if (!canvas) return

        const resize = () => {
            canvas.width = window.innerWidth
            canvas.height = 200 // Taller for waves
        }
        resize()
        window.addEventListener('resize', resize)

        return () => window.removeEventListener('resize', resize)
    }, [])

    useEffect(() => {
        const canvas = canvasRef.current
        if (!canvas) return

        const ctx = canvas.getContext('2d')
        if (!ctx) return

        const width = canvas.width
        const height = canvas.height

        // Clear canvas
        ctx.clearRect(0, 0, width, height)

        if (!isRecording) return

        // Update phase for animation
        phaseRef.current += 0.05

        // Draw multiple waves
        const drawWave = (color: string, amplitude: number, frequency: number, speed: number, offset: number) => {
            ctx.beginPath()
            ctx.moveTo(0, height)

            for (let x = 0; x <= width; x += 5) { // Step by 5px for performance
                // Calculate y using sine wave
                // y = baseline - amplitude * sin(frequency * x + phase * speed + offset)
                // Modulate amplitude by audioLevel to make it react to sound
                const dynamicAmplitude = amplitude * (0.5 + audioLevel * 2)

                const y = height - dynamicAmplitude * Math.sin((x * frequency) + (phaseRef.current * speed) + offset)
                ctx.lineTo(x, y)
            }

            ctx.lineTo(width, height)
            ctx.lineTo(0, height)
            ctx.fillStyle = color
            ctx.fill()
        }

        // Draw 3 waves with different parameters
        // Back wave (slower, darker)
        drawWave('rgba(244, 63, 94, 0.2)', 40, 0.005, 1, 0) // Rose 500 low opacity

        // Middle wave
        drawWave('rgba(236, 72, 153, 0.4)', 35, 0.008, 1.5, 2) // Pink 500 med opacity

        // Front wave (faster, brighter)
        drawWave('rgba(244, 63, 94, 0.6)', 30, 0.01, 2, 4) // Rose 500 high opacity

    }, [audioLevel, isRecording]) // Re-run on every audio level update (animation frame driven by parent state update)

    if (!isRecording) return null

    return (
        <div className="fixed bottom-0 left-0 right-0 h-48 pointer-events-none z-40 flex items-end">
            <canvas
                ref={canvasRef}
                className="w-full h-full"
            />
        </div>
    )
}
