'use client'

import { useState } from 'react'
import Link from 'next/link'
import { authService } from '@/lib/services/auth'
import { useMutation } from '@tanstack/react-query'

export default function ForgotPasswordPage() {
    const [email, setEmail] = useState('')
    const [message, setMessage] = useState('')
    const [error, setError] = useState('')

    const resetMutation = useMutation({
        mutationFn: async () => {
            return await authService.requestPasswordReset(email)
        },
        onSuccess: (data) => {
            setMessage(data.detail || 'If an account exists, a reset link has been sent.')
        },
        onError: (err: any) => {
            setError(err.response?.data?.detail || 'Failed to request password reset.')
        }
    })

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setError('')
        setMessage('')
        resetMutation.mutate()
    }

    return (
        <div className="min-h-screen bg-background flex items-center justify-center px-4 py-12">
            <div className="w-full max-w-md pb-8 border-2 rounded-xl overflow-hidden border-[#00d2ff]">
                {/* Header */}
                <div className="text-center mb-8">
                    <Link href="/" className="gap-2 mb-6 bg-[#00d2ff] w-full flex justify-center items-center">
                        <div className="w-12 h-12 bg-linear-to-br from-[--color-primary] to-[--color-accent] rounded-lg flex items-center justify-center">
                            <span className="text-white font-bold text-xl">SC</span>
                        </div>
                    </Link>
                    <h1 className="text-3xl font-bold text-foreground mb-2">Reset Password</h1>
                    <p className="text-[--color-neutral-600]">Enter your email to receive instructions</p>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit} className="space-y-6 p-4">
                    {error && (
                        <div className="bg-red-50 text-red-600 p-3 rounded-md text-sm text-center">
                            {error}
                        </div>
                    )}
                    {message && (
                        <div className="bg-green-50 text-green-600 p-3 rounded-md text-sm text-center">
                            {message}
                        </div>
                    )}

                    <div className="space-y-2">
                        <label htmlFor="email" className="block text-sm font-medium text-foreground">
                            Email Address
                        </label>
                        <input
                            id="email"
                            type="email"
                            placeholder="you@example.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                            className="w-full rounded-md border border-slate-200 bg-slate-50/80 px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-[1px] focus:ring-sky-400 focus:border-sky-400 focus:bg-white shadow-sm transition-all duration-150"
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={resetMutation.isPending}
                        className="btn-primary w-full justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {resetMutation.isPending ? 'Sending Link...' : 'Send Reset Link'}
                    </button>
                </form>

                {/* Footer */}
                <div className="mt-8 text-center">
                    <p className="text-[--color-neutral-600]">
                        Remember your password?{' '}
                        <Link href="/login" className="text-[--color-primary] font-semibold hover:underline">
                            Sign in
                        </Link>
                    </p>
                </div>
            </div>
        </div>
    )
}
