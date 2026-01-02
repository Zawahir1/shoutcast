'use client'

import Link from 'next/link'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { authService, User } from '@/lib/services/auth'

export function Navbar() {
  const router = useRouter()
  const [user, setUser] = useState<User | null>(null)

  useEffect(() => {
    setUser(authService.getCurrentUser())
  }, [])

  const handleLogout = async () => {
    try {
      await authService.logout()
    } catch (error) {
      console.error('Logout failed', error)
    } finally {
      // Always clear local state and redirect
      setUser(null)
      router.push('/')
    }
  }

  return (
    <nav className="sticky top-0 z-50 bg-background border-b border-border gradient">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Brand */}
          <Link href="/" className="flex items-center gap-3 group">
            <div className="w-10 h-10 bg-linear-to-br from-white to-[--color-accent] rounded-lg flex items-center justify-center">
              <span className="text-white font-bold text-lg">SC</span>
            </div>
            <div className="hidden sm:flex flex-col">
              <span className="font-bold text-white text-sm">ShoutCast</span>
              <span className="text-white text-xs font-semibold">AI Media</span>
            </div>
          </Link>

          {/* Navigation Links */}
          <div className="hidden md:flex items-center gap-8">
            <Link href="/" className="text-white hover:text-white transition-colors text-sm font-medium">
              Home
            </Link>
            <a href="#features" className="text-white hover:text-white transition-colors text-sm font-medium">
              Features
            </a>
            <a href="#why" className="text-white hover:text-white transition-colors text-sm font-medium">
              Why Us
            </a>
          </div>

          {/* CTA Buttons */}
          <div className="flex items-center gap-3">
            {user ? (
              <>
                <button
                  onClick={handleLogout}
                  className="btn-secondary text-white text-sm"
                >
                  Logout
                </button>
                <Link href="/dashboard" className="btn-primary text-white text-sm">
                  Dashboard
                </Link>
              </>
            ) : (
              <>
                <Link href="/login" className="btn-secondary  text-white text-sm hidden sm:block">
                  Login
                </Link>
                <Link href="/login" className="btn-primary text-white text-sm">
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </nav>
  )
}
