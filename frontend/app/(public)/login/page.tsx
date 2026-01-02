'use client'
import { Suspense } from 'react'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { authService } from '@/lib/services/auth'
import { useMutation } from '@tanstack/react-query'

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginPageInner />
    </Suspense>
  )
}

function LoginPageInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  useEffect(() => {
    if (searchParams.get('registered') === 'true') {
      setSuccessMessage('Account created successfully. Please log in.')
    }
  }, [searchParams])

  const loginMutation = useMutation({
    mutationFn: async () => {
      return await authService.login(email, password)
    },
    onSuccess: (data) => {
      console.log('Login successful', data)
      // Store token and user
      localStorage.setItem('token', data.access_token)
      localStorage.setItem('user', JSON.stringify(data.user))
      // Redirect to dashboard
      console.log('Redirecting to /dashboard')
      router.push('/dashboard')
    },
    onError: (err: any) => {
      console.error('Login error', err)
      setError(err.response?.data?.detail || 'Invalid email or password')
    }
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSuccessMessage('')
    loginMutation.mutate()
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md pb-8  border-2 rounded-xl overflow-hidden border-[#00d2ff]">
        {/* Header */}
        <div className="text-center mb-8 ">
          <Link href="/" className=" gap-2 mb-6 bg-[#00d2ff]  w-full flex justify-center items-center">
            <div className="w-12 h-12 bg-linear-to-br from-[--color-primary] to-[--color-accent] rounded-lg flex items-center justify-center">
              <span className="text-white font-bold text-xl">SC</span>
            </div>
          </Link>
          <h1 className="text-3xl font-bold text-foreground mb-2">Welcome Back</h1>
          <p className="text-[--color-neutral-600]">Sign in to your ShoutCast account</p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-6 p-4 ">
          {error && (
            <div className="bg-red-50 text-red-600 p-3 rounded-md text-sm text-center">
              {error}
            </div>
          )}
          {successMessage && (
            <div className="bg-green-50 text-green-600 p-3 rounded-md text-sm text-center">
              {successMessage}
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
              className="
    w-full
    rounded-md
    border border-slate-200
    bg-slate-50/80
    px-4 py-3
    text-base text-slate-900
    placeholder:text-slate-400
    placeholder:italic
    focus:outline-none
    focus:ring-[1px]
    focus:ring-sky-400
    focus:border-sky-400
    focus:bg-white
    focus:placeholder:text-slate-300
    shadow-sm
    transition-all
    duration-150
  "
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="password" className="block text-sm font-medium text-foreground">
                Password
              </label>
              <Link href="/forgot-password" className="text-sm text-[--color-primary] hover:underline">
                Forgot password?
              </Link>
            </div>
            <input
              id="password"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="
    w-full
    rounded-md
    border border-slate-200
    bg-slate-50/80
    px-4 py-3
    text-base text-slate-900
    placeholder:text-slate-400
    placeholder:italic
    focus:outline-none
    focus:ring-[1px]
    focus:ring-sky-400
    focus:border-sky-400
    focus:bg-white
    focus:placeholder:text-slate-300
    shadow-sm
    transition-all
    duration-150
  "
              required
            />
          </div>

          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" className="w-4 h-4 rounded border-[--color-border] accent-[--color-primary]" />
            <span className="text-sm text-[--color-neutral-600]">Remember me</span>
          </label>

          <button
            type="submit"
            disabled={loginMutation.isPending}
            className="btn-primary w-full justify-center disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loginMutation.isPending ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        {/* Footer */}
        <div className="mt-8 text-center">
          <p className="text-[--color-neutral-600]">
            Don't have an account?{' '}
            <Link href="/register" className="text-[--color-primary] font-semibold hover:underline">
              Sign up
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
