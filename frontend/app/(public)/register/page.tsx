'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { authService } from '@/lib/services/auth'
import { useMutation } from '@tanstack/react-query'

export default function RegisterPage() {
    const router = useRouter()
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [fullName, setFullName] = useState('')
    const [error, setError] = useState('')

    const registerMutation = useMutation({
        mutationFn: async () => {
            return await authService.register(email, password, fullName)
        },
        onSuccess: () => {
            console.log('Registration successful')
            // Redirect to login after successful registration
            router.push('/login?registered=true')
        },
        onError: (err: any) => {
            console.error('Registration error', err)
            setError(err.response?.data?.detail || 'Registration failed. Please try again.')
        }
    })

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setError('')
        registerMutation.mutate()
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
                    <h1 className="text-3xl font-bold text-foreground mb-2">Create Account</h1>
                    <p className="text-[--color-neutral-600]">Join ShoutCast AI today</p>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit} className="space-y-6 p-4">
                    {error && (
                        <div className="bg-red-50 text-red-600 p-3 rounded-md text-sm text-center">
                            {error}
                        </div>
                    )}

                    <div className="space-y-2">
                        <label htmlFor="fullName" className="block text-sm font-medium text-foreground">
                            Full Name
                        </label>
                        <input
                            id="fullName"
                            type="text"
                            placeholder="John Doe"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            required
                            className="w-full rounded-md border border-slate-200 bg-slate-50/80 px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-[1px] focus:ring-sky-400 focus:border-sky-400 focus:bg-white shadow-sm transition-all duration-150"
                        />
                    </div>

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

                    <div className="space-y-2">
                        <label htmlFor="password" className="block text-sm font-medium text-foreground">
                            Password
                        </label>
                        <input
                            id="password"
                            type="password"
                            placeholder="••••••••"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                            minLength={8}
                            className="w-full rounded-md border border-slate-200 bg-slate-50/80 px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-[1px] focus:ring-sky-400 focus:border-sky-400 focus:bg-white shadow-sm transition-all duration-150"
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={registerMutation.isPending}
                        className="btn-primary w-full justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {registerMutation.isPending ? 'Creating Account...' : 'Sign Up'}
                    </button>
                </form>

                {/* Footer */}
                <div className="mt-8 text-center">
                    <p className="text-[--color-neutral-600]">
                        Already have an account?{' '}
                        <Link href="/login" className="text-[--color-primary] font-semibold hover:underline">
                            Sign in
                        </Link>
                    </p>
                </div>
            </div>
        </div>
    )
}
