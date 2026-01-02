'use client'

'use client'

import { useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { voiceService } from '@/lib/services/voice'

interface VoiceCloneModalProps {
    children: React.ReactNode
    onSuccess?: () => void
}

export function VoiceCloneModal({ children, onSuccess }: VoiceCloneModalProps) {
    const [isOpen, setIsOpen] = useState(false)
    const [isLoading, setIsLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const [file, setFile] = useState<File | null>(null)
    const [name, setName] = useState('')
    const [description, setDescription] = useState('')

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault()
        const droppedFile = e.dataTransfer.files[0]
        if (droppedFile && droppedFile.type.startsWith('audio/')) {
            setFile(droppedFile)
            setError(null)
        }
    }

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files?.[0]) {
            setFile(e.target.files[0])
            setError(null)
        }
    }

    const handleSubmit = async () => {
        if (!file || !name) return

        try {
            setIsLoading(true)
            setError(null)

            await voiceService.cloneVoice({
                name,
                file,
                description,
                // language_code: 'en' // Optional, could add a selector later
            })

            setIsOpen(false)
            // Reset form
            setName('')
            setDescription('')
            setFile(null)

            if (onSuccess) {
                onSuccess()
            }
        } catch (err: any) {
            console.error('Voice cloning failed', err)
            setError(err.response?.data?.detail || 'Failed to clone voice. Please try again.')
        } finally {
            setIsLoading(false)
        }
    }

    return (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>
                {children}
            </DialogTrigger>
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader>
                    <DialogTitle>Clone Your Voice</DialogTitle>
                </DialogHeader>

                {error && (
                    <div className="bg-red-50 text-red-600 p-3 rounded-md text-sm">
                        {error}
                    </div>
                )}

                <div className="grid gap-4 py-4">
                    <div className="grid gap-2">
                        <Label htmlFor="voice-name">Voice Name</Label>
                        <Input
                            id="voice-name"
                            placeholder="e.g. My Professional Voice"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            disabled={isLoading}
                        />
                    </div>

                    <div className="grid gap-2">
                        <Label htmlFor="voice-desc">Description</Label>
                        <Textarea
                            id="voice-desc"
                            placeholder="A brief description of this voice..."
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            disabled={isLoading}
                        />
                    </div>

                    <div className="grid gap-2">
                        <Label>Voice Sample</Label>
                        <div
                            className={`
                border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors
                ${file ? 'border-[--color-primary] bg-[--color-primary]/5' : 'border-border hover:bg-slate-50'}
                ${isLoading ? 'opacity-50 pointer-events-none' : ''}
              `}
                            onDrop={handleDrop}
                            onDragOver={(e) => e.preventDefault()}
                            onClick={() => !isLoading && document.getElementById('voice-file')?.click()}
                        >
                            {file ? (
                                <div className="flex items-center justify-center gap-2 text-sm text-[--color-primary]">
                                    <span>🎵</span>
                                    <span className="font-medium truncate">{file.name}</span>
                                </div>
                            ) : (
                                <div className="space-y-1">
                                    <p className="text-2xl">📁</p>
                                    <p className="text-sm font-medium">Drop audio file here</p>
                                    <p className="text-xs text-muted-foreground">WAV, MP3, M4A (max 20MB)</p>
                                </div>
                            )}
                            <input
                                id="voice-file"
                                type="file"
                                accept="audio/*"
                                className="hidden"
                                onChange={handleFileSelect}
                            />
                        </div>
                    </div>
                </div>
                <div className="flex justify-end gap-3">
                    <Button variant="outline" onClick={() => setIsOpen(false)} disabled={isLoading}>Cancel</Button>
                    <Button
                        className="btn-primary"
                        disabled={!file || !name || isLoading}
                        onClick={handleSubmit}
                    >
                        {isLoading ? 'Cloning...' : 'Clone Voice'}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    )
}
