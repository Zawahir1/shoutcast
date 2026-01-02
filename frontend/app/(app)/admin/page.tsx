'use client'

import { Card } from '@/components/ui/card'
import { useState, useEffect } from 'react'
import api from '@/lib/api'

interface User {
  id: string
  email: string
  created_at: string
}

export default function AdminOverviewPage() {
  const [totalUsers, setTotalUsers] = useState(0)
  const [activeUsers, setActiveUsers] = useState(0)
  const [suspendedUsers, setSuspendedUsers] = useState(0)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchMetrics()
  }, [])

  const fetchMetrics = async () => {
    try {
      setLoading(true)

      // Fetch all users
      const { data: allUsers } = await api.get<User[]>('/admin/users')
      setTotalUsers(allUsers.length)

      // Fetch active users
      const { data: active } = await api.get<User[]>('/admin/users', { params: { status: 'active' } })
      setActiveUsers(active.length)

      // Fetch suspended users
      const { data: suspended } = await api.get<User[]>('/admin/users', { params: { status: 'suspended' } })
      setSuspendedUsers(suspended.length)

    } catch (error) {
      console.error('Error fetching metrics:', error)
    } finally {
      setLoading(false)
    }
  }

  const metrics = [
    {
      label: 'Total Users',
      value: loading ? '...' : totalUsers.toString(),
      change: '',
      icon: '👥'
    },
    {
      label: 'Active Users',
      value: loading ? '...' : activeUsers.toString(),
      change: '',
      icon: '✅'
    },
    {
      label: 'Suspended Users',
      value: loading ? '...' : suspendedUsers.toString(),
      change: '',
      icon: '🚫'
    },
    {
      label: ' Active Sessions',
      value: '0',
      change: '',
      icon: '🔴'
    },
  ]

  return (
    <div className="h-screen flex flex-col bg-background">
      {/* Header */}
      <div className="border-b border-border bg-white p-6">
        <h1 className="text-3xl font-bold text-foreground mb-1">Admin Overview</h1>
        <p className="text-[--color-neutral-600]">Platform metrics and system health</p>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto">
        <div className="p-6 max-w-7xl">
          {/* Key Metrics */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            {metrics.map((metric, idx) => (
              <Card key={idx} className="p-6">
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <p className="text-xs font-medium text-[--color-neutral-600] mb-1">{metric.label}</p>
                    <p className="text-2xl font-bold text-foreground">{metric.value}</p>
                  </div>
                  <span className="text-2xl">{metric.icon}</span>
                </div>
                {metric.change && <p className="text-xs text-[--color-success] font-medium">{metric.change}</p>}
              </Card>
            ))}
          </div>

          {/* Main Content Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Quick Actions */}
            <Card className="lg:col-span-2 p-6">
              <h2 className="text-lg font-bold text-foreground mb-4">Quick Actions</h2>
              <div className="grid grid-cols-2 gap-3">
                <a href="/admin/users" className="block px-4 py-3 rounded-lg hover:bg-[--color-neutral-100] transition-colors border border-border">
                  <p className="text-sm font-medium text-foreground">👥 Manage Users</p>
                  <p className="text-xs text-[--color-neutral-600] mt-1">View and edit user accounts</p>
                </a>
                <a href="/admin/users" className="block px-4 py-3 rounded-lg hover:bg-[--color-neutral-100] transition-colors border border-border">
                  <p className="text-sm font-medium text-foreground">💰 Grant Minutes</p>
                  <p className="text-xs text-[--color-neutral-600] mt-1">Add credits to user accounts</p>
                </a>
                <a href="/admin/usage" className="block px-4 py-3 rounded-lg hover:bg-[--color-neutral-100] transition-colors border border-border">
                  <p className="text-sm font-medium text-foreground">📊 View Usage</p>
                  <p className="text-xs text-[--color-neutral-600] mt-1">Analytics and reports</p>
                </a>
                <a href="/dashboard" className="block px-4 py-3 rounded-lg hover:bg-[--color-neutral-100] transition-colors border border-border">
                  <p className="text-sm font-medium text-foreground">🎛️ Dashboard</p>
                  <p className="text-xs text-[--color-neutral-600] mt-1">Return to main dashboard</p>
                </a>
              </div>
            </Card>

            {/* System Status */}
            <Card className="p-6">
              <h2 className="text-lg font-bold text-foreground mb-4">System Status</h2>
              <div className="space-y-4">
                {[
                  { label: 'API', status: 'Operational', color: 'text-[--color-success]' },
                  { label: 'Database', status: 'Operational', color: 'text-[--color-success]' },
                  { label: 'TTS Service', status: 'Operational', color: 'text-[--color-success]' },
                  { label: 'STT Service', status: 'Operational', color: 'text-[--color-success]' },
                ].map((service, idx) => (
                  <div key={idx} className="flex items-center justify-between">
                    <p className="text-sm text-[--color-neutral-700]">{service.label}</p>
                    <p className={`text-sm font-medium ${service.color}`}>● {service.status}</p>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  )
}
