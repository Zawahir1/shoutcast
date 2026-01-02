'use client'

import { Suspense, useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { authService } from '@/lib/services/auth'
import { useMutation } from '@tanstack/react-query'

export default function ResetPasswordPage() {
    return (
        <Suspense fallback={null}>
            <ResetPasswordInner />
        </Suspense>
    )
}


function ResetPasswordInner() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const [token, setToken] = useState('')
    const [newPassword, setNewPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')
    const [error, setError] = useState('')
    const [success, setSuccess] = useState(false)

    useEffect(() => {
        const t = searchParams.get('token')
        if (t) {
            setToken(t)
        }
    }, [searchParams])

    const resetMutation = useMutation({
        mutationFn: async () => {
            return await authService.resetPassword(token, newPassword)
        },
        onSuccess: () => {
            setSuccess(true)
            setTimeout(() => {
                router.push('/login')
            }, 3000)
        },
        onError: (err: any) => {
            setError(err.response?.data?.detail || 'Failed to reset password.')
        }
    })

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setError('')

        if (!token) {
            setError('Invalid or missing reset token.')
            return
        }

        if (newPassword !== confirmPassword) {
            setError('Passwords do not match.')
            return
        }

        resetMutation.mutate()
    }

    if (!token) {
        return (
            <div className="min-h-screen bg-background flex items-center justify-center px-4 py-12">
                <div className="w-full max-w-md p-8 border-2 rounded-xl border-red-200 bg-red-50 text-center">
                    <h1 className="text-xl font-bold text-red-700 mb-2">Invalid Link</h1>
                    <p className="text-red-600 mb-4">This password reset link is invalid or has expired.</p>
                    <Link href="/forgot-password" className="text-sm font-semibold text-red-700 hover:underline">
                        Request a new link
                    </Link>
                </div>
            </div>
        )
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
                    <h1 className="text-3xl font-bold text-foreground mb-2">Set New Password</h1>
                    <p className="text-[--color-neutral-600]">Enter your new password below</p>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit} className="space-y-6 p-4">
                    {error && (
                        <div className="bg-red-50 text-red-600 p-3 rounded-md text-sm text-center">
                            {error}
                        </div>
                    )}
                    {success && (
                        <div className="bg-green-50 text-green-600 p-3 rounded-md text-sm text-center">
                            Password reset successfully! Redirecting to login...
                        </div>
                    )}

                    <div className="space-y-2">
                        <label htmlFor="newPassword" className="block text-sm font-medium text-foreground">
                            New Password
                        </label>
                        <input
                            id="newPassword"
                            type="password"
                            placeholder="••••••••"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            required
                            minLength={8}
                            className="w-full rounded-md border border-slate-200 bg-slate-50/80 px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-[1px] focus:ring-sky-400 focus:border-sky-400 focus:bg-white shadow-sm transition-all duration-150"
                        />
                    </div>

                    <div className="space-y-2">
                        <label htmlFor="confirmPassword" className="block text-sm font-medium text-foreground">
                            Confirm Password
                        </label>
                        <input
                            id="confirmPassword"
                            type="password"
                            placeholder="••••••••"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            required
                            minLength={8}
                            className="w-full rounded-md border border-slate-200 bg-slate-50/80 px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-[1px] focus:ring-sky-400 focus:border-sky-400 focus:bg-white shadow-sm transition-all duration-150"
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={resetMutation.isPending || success}
                        className="btn-primary w-full justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {resetMutation.isPending ? 'Resetting...' : 'Reset Password'}
                    </button>
                </form>
            </div>
        </div>
    )
}
