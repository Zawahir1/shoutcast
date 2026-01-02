'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { authService } from '@/lib/services/auth'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

export default function AdminLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const router = useRouter()
    const pathname = usePathname()
    const [isAuthorized, setIsAuthorized] = useState(false)
    const [isLoading, setIsLoading] = useState(true)

    useEffect(() => {
        const checkAuth = () => {
            const user = authService.getCurrentUser()

            if (!user) {
                router.push('/login')
                return
            }

            if (user.role !== 'admin' && user.role !== 'superadmin') {
                router.push('/dashboard')
                return
            }

            setIsAuthorized(true)
            setIsLoading(false)
        }

        checkAuth()
    }, [router])

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-full">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[--color-primary]"></div>
            </div>
        )
    }

    if (!isAuthorized) {
        return null
    }

    const navItems = [
        { href: '/admin', label: '📊 Overview', exact: true },
        { href: '/admin/users', label: '👥 Users' },
        { href: '/admin/plans', label: '💳 Plans' },
        { href: '/admin/usage', label: '📈 Usage Analytics' },
    ]

    return (
        <div className="flex h-screen bg-background">
            {/* Sidebar */}
            <div className="w-64 border-r border-border bg-white flex flex-col">
                <div className="p-6 border-b border-border">
                    <h2 className="text-xl font-bold text-foreground">Admin Panel</h2>
                    <p className="text-xs text-[--color-neutral-600] mt-1">System Management</p>
                </div>

                <nav className="flex-1 p-4">
                    <div className="space-y-1">
                        {navItems.map((item) => {
                            const isActive = item.exact
                                ? pathname === item.href
                                : pathname.startsWith(item.href)

                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    className={`block px-4 py-3 rounded-lg text-sm font-medium transition-colors ${isActive
                                        ? 'bg-[--color-primary] text-white'
                                        : 'text-[--color-neutral-700] hover:bg-[--color-neutral-100]'
                                        }`}
                                >
                                    {item.label}
                                </Link>
                            )
                        })}
                    </div>
                </nav>

                <div className="p-4 border-t border-border">
                    <Link
                        href="/dashboard"
                        className="block px-4 py-3 rounded-lg text-sm font-medium text-[--color-neutral-700] hover:bg-[--color-neutral-100] transition-colors"
                    >
                        ← Back to Dashboard
                    </Link>
                </div>
            </div>

            {/* Main Content */}
            <div className="flex-1 overflow-hidden">
                {children}
            </div>
        </div>
    )
}
