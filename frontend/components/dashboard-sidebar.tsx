'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState, useEffect } from 'react'
import { cn } from '@/lib/utils'
import { authService, User } from '@/lib/services/auth'
import api from '@/lib/api'

interface UsageSummary {
  granted_seconds: number
  used_seconds: number
  remaining_seconds: number
}

export function DashboardSidebar() {
  const pathname = usePathname()
  const [user, setUser] = useState<User | null>(null)
  const [usage, setUsage] = useState<UsageSummary | null>(null)

  useEffect(() => {
    setUser(authService.getCurrentUser())

    // Fetch usage
    api.get('/usage/me')
      .then(res => setUsage(res.data))
      .catch(err => console.error('Failed to fetch usage:', err))
  }, [])

  const navItems = [
    { label: 'Sessions', href: '/dashboard' },
    { label: 'Recordings', href: '/dashboard/recordings' },
    { label: 'Top Up', href: '/dashboard/topup' },
    { label: 'Settings', href: '/dashboard/settings' },
  ]

  const adminItems = [
    { label: 'Admin Overview', href: '/admin' },
    { label: 'Users', href: '/admin/users' },
    { label: 'Usage', href: '/admin/usage' },
  ]

  return (
    <aside className="w-64 bg-[--color-neutral-50] border-r border-border h-screen sticky top-0 overflow-y-auto bg-[#182848]">
      <div className="p-6 border-b border-border">
        <Link href="/" className="flex items-center gap-2">
          <div className="w-10 h-10 bg-gradient-to-br from-[--color-primary] to-[--color-accent] rounded-lg flex items-center justify-center">
            <span className="text-white font-bold">SC</span>
          </div>
          <div>
            <p className="font-bold text-white text-sm">ShoutCast</p>
            <p className="text-white text-xs font-semibold">AI Media</p>
          </div>
        </Link>
      </div>

      <nav className="p-4 space-y-1">
        <p className="text-xs font-semibold text-white uppercase tracking-wide px-3 py-2">Dashboard</p>
        {navItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              'block px-3 py-2 rounded-lg text-sm font-medium transition-colors',
              pathname === item.href
                ? 'bg-[--color-primary] text-white'
                : 'text-white hover:bg-[--color-neutral-100]'
            )}
          >
            {item.label}
          </Link>
        ))}

        {user?.role === 'admin' && (
          <>
            <p className="text-xs font-semibold text-white uppercase tracking-wide px-3 py-2 mt-6">Admin</p>
            {adminItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'block px-3 py-2 rounded-lg text-sm font-medium transition-colors',
                  pathname === item.href
                    ? 'bg-[--color-primary] text-white'
                    : 'text-white hover:bg-[--color-neutral-100]'
                )}
              >
                {item.label}
              </Link>
            ))}
          </>
        )}
      </nav>

      {/* User Profile */}
      <div className="absolute bottom-0 left-0 right-0 p-4 border-t border-border bg-[#182848]">
        <div className="flex items-center gap-3">
          <button className="flex-1 flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-[--color-neutral-100] transition-colors text-left overflow-hidden">
            <div className="w-8 h-8 bg-gradient-to-br from-[--color-primary] to-[--color-accent] rounded-full flex items-center justify-center text-white text-xs font-bold uppercase flex-shrink-0">
              {user?.full_name?.[0] || user?.email?.[0] || 'U'}
            </div>
            <div className="flex-1 overflow-hidden">
              <p className="text-sm font-medium text-white truncate">{user?.full_name || 'User Account'}</p>
              <p className="text-xs text-white truncate">{user?.email || 'user@example.com'}</p>
            </div>
          </button>

          {/* Usage Circle */}
          {usage && (
            <div className="relative group flex-shrink-0 mr-2">
              <svg className="w-8 h-8 transform -rotate-90">
                <circle
                  cx="16"
                  cy="16"
                  r="14"
                  stroke="currentColor"
                  strokeWidth="3"
                  fill="transparent"
                  className="text-gray-600"
                />
                <circle
                  cx="16"
                  cy="16"
                  r="14"
                  stroke="currentColor"
                  strokeWidth="3"
                  fill="transparent"
                  strokeDasharray={2 * Math.PI * 14}
                  strokeDashoffset={2 * Math.PI * 14 * (1 - Math.min(usage.used_seconds / Math.max(usage.granted_seconds, 1), 1))}
                  className={cn(
                    "transition-all duration-500 ease-out",
                    (usage.used_seconds / Math.max(usage.granted_seconds, 1)) > 0.9 ? "text-red-500" :
                      (usage.used_seconds / Math.max(usage.granted_seconds, 1)) > 0.7 ? "text-yellow-500" :
                        "text-green-500"
                  )}
                />
              </svg>

              {/* Tooltip */}
              <div className="absolute bottom-full right-0 mb-2 w-32 bg-gray-900 text-white text-xs rounded-lg py-1 px-2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-50 shadow-lg border border-gray-700">
                <div className="text-center font-bold mb-0.5">Usage</div>
                <div className="text-center">
                  {Math.round(usage.used_seconds / 60)} / {Math.round(usage.granted_seconds / 60)} mins
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </aside>
  )
}
