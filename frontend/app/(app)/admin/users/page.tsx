'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import api from '@/lib/api'
import { toast } from 'sonner'

interface User {
  id: string
  email: string
  full_name: string | null
  role: string
  status: string

  current_plan?: string
  created_at: string
  remaining_minutes?: number
}

interface GrantMinutesData {
  minutes: number
  source: string
  expires_at?: string
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [filterStatus, setFilterStatus] = useState('all')

  // Grant Minutes Modal State
  const [showGrantModal, setShowGrantModal] = useState(false)
  const [selectedUser, setSelectedUser] = useState<User | null>(null)
  const [grantMinutes, setGrantMinutes] = useState(60)
  const [grantSource, setGrantSource] = useState('manual')
  const [granting, setGranting] = useState(false)

  // Assign Tier Modal State
  const [showAssignTierModal, setShowAssignTierModal] = useState(false)
  const [selectedTier, setSelectedTier] = useState<string>('Bronze')
  const [useDefaultHours, setUseDefaultHours] = useState(true)
  const [customHours, setCustomHours] = useState(25)
  const [assigning, setAssigning] = useState(false)

  useEffect(() => {
    fetchUsers()
  }, [filterStatus])

  const fetchUsers = async () => {
    try {
      setLoading(true)
      const params: any = {}
      if (filterStatus !== 'all') params.status = filterStatus

      const { data } = await api.get('/admin/users', { params })
      setUsers(data)
    } catch (error: any) {
      console.error('Error fetching users:', error)
      toast.error(error.response?.data?.detail || 'Failed to load users')
    } finally {
      setLoading(false)
    }
  }

  const fetchActivePlans = async () => {
    try {
      const { data } = await api.get('/admin/plans', { params: { is_active: true } })
      setActivePlans(data)
      if (data.length > 0) setSelectedPlanId(data[0].id.toString())
    } catch (error) {
      console.error('Error fetching plans:', error)
    }
  }

  const handleGrantMinutes = async () => {
    if (!selectedUser || grantMinutes <= 0) return

    try {
      setGranting(true)
      await api.post(`/admin/users/${selectedUser.id}/minute-grants`, {
        minutes: grantMinutes,
        source: grantSource
      })

      toast.success(`Successfully granted ${grantMinutes} minutes to ${selectedUser.email}`)
      setShowGrantModal(false)
      setSelectedUser(null)
      setGrantMinutes(60)
      fetchUsers() // Refresh list
    } catch (error: any) {
      console.error('Error granting minutes:', error)
      toast.error(error.response?.data?.detail || 'Failed to grant minutes')
    } finally {
      setGranting(false)
    }
  }

  const handleAssignTier = async () => {
    if (!selectedUser || !selectedTier) return

    try {
      setAssigning(true)
      await api.post(`/admin/users/${selectedUser.id}/assign-tier`, {
        tier: selectedTier,
        use_default_hours: useDefaultHours,
        custom_hours: useDefaultHours ? null : customHours
      })

      toast.success(`Successfully assigned ${selectedTier} tier to ${selectedUser.email}`)
      setShowAssignTierModal(false)
      setSelectedUser(null)
      setSelectedTier('Bronze')
      setUseDefaultHours(true)
      setCustomHours(25)
      fetchUsers()
    } catch (error: any) {
      console.error('Error assigning tier:', error)
      toast.error(error.response?.data?.detail || 'Failed to assign tier')
    } finally {
      setAssigning(false)
    }
  }

  const handleUpdateStatus = async (userId: string, newStatus: string) => {
    try {
      await api.patch(`/admin/users/${userId}/status`, { status: newStatus })
      toast.success(`User status updated to ${newStatus}`)
      fetchUsers()
    } catch (error: any) {
      console.error('Error updating status:', error)
      toast.error(error.response?.data?.detail || 'Failed to update status')
    }
  }

  const openGrantModal = (user: User) => {
    setSelectedUser(user)
    setShowGrantModal(true)
  }

  const openAssignTierModal = (user: User) => {
    setSelectedUser(user)
    setShowAssignTierModal(true)
  }

  const filteredUsers = users.filter(user => {
    const matchesSearch = user.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (user.full_name?.toLowerCase().includes(searchQuery.toLowerCase()) || false)
    return matchesSearch
  })

  return (
    <div className="h-screen flex flex-col bg-background">
      {/* Header */}
      <div className="border-b border-border bg-white p-6">
        <h1 className="text-3xl font-bold text-foreground mb-1">Manage Users</h1>
        <p className="text-[--color-neutral-600]">View and manage user accounts, grant minutes</p>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto">
        <div className="p-6 max-w-7xl">
          {/* Filters */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <Input
              placeholder="Search by name or email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-[--color-input-bg]"
            />
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="input-field"
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
              <option value="banned">Banned</option>
            </select>
            <Button onClick={fetchUsers} variant="outline" className="btn-secondary">
              🔄 Refresh
            </Button>
          </div>

          {/* User Statistics */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <Card className="p-4">
              <p className="text-xs text-[--color-neutral-600] mb-1">Total Users</p>
              <p className="text-2xl font-bold text-foreground">{users.length}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-[--color-neutral-600] mb-1">Active</p>
              <p className="text-2xl font-bold text-[--color-success]">{users.filter(u => u.status === 'active').length}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-[--color-neutral-600] mb-1">Suspended</p>
              <p className="text-2xl font-bold text-[--color-warning]">{users.filter(u => u.status === 'suspended').length}</p>
            </Card>
          </div>

          {/* Users Table */}
          {loading ? (
            <Card className="p-8 text-center">
              <p className="text-[--color-neutral-600]">Loading users...</p>
            </Card>
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-[--color-neutral-100] border-b border-border">
                    <tr>
                      <th className="text-left p-4 text-sm font-medium text-[--color-neutral-700]">Email</th>
                      <th className="text-left p-4 text-sm font-medium text-[--color-neutral-700]">Name</th>
                      <th className="text-left p-4 text-sm font-medium text-[--color-neutral-700]">Role</th>
                      <th className="text-left p-4 text-sm font-medium text-[--color-neutral-700]">Plan</th>
                      <th className="text-left p-4 text-sm font-medium text-[--color-neutral-700]">Status</th>
                      <th className="text-left p-4 text-sm font-medium text-[--color-neutral-700]">Joined</th>
                      <th className="text-left p-4 text-sm font-medium text-[--color-neutral-700]">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map((user) => (
                      <tr key={user.id} className="border-b border-border hover:bg-[--color-neutral-50]">
                        <td className="p-4 text-sm text-foreground font-medium">{user.email}</td>
                        <td className="p-4 text-sm text-[--color-neutral-700]">{user.full_name || '-'}</td>
                        <td className="p-4">
                          <span className={`px-2 py-1 rounded text-xs font-medium ${user.role === 'admin' || user.role === 'superadmin'
                            ? 'bg-purple-100 text-purple-700'
                            : 'bg-blue-100 text-blue-700'
                            }`}>
                            {user.role}
                          </span>
                        </td>
                        <td className="p-4">
                          <span className={`px-2 py-1 rounded text-xs font-medium ${user.current_plan ? 'bg-amber-100 text-amber-800' : 'bg-gray-100 text-gray-500'
                            }`}>
                            {user.current_plan || 'None'}
                          </span>
                        </td>
                        <td className="p-4">
                          <span className={`px-2 py-1 rounded text-xs font-medium ${user.status === 'active' ? 'bg-green-100 text-green-700' :
                            user.status === 'suspended' ? 'bg-yellow-100 text-yellow-700' :
                              'bg-red-100 text-red-700'
                            }`}>
                            {user.status}
                          </span>
                        </td>
                        <td className="p-4 text-sm text-[--color-neutral-600]">
                          {new Date(user.created_at).toLocaleDateString()}
                        </td>
                        <td className="p-4">
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              onClick={() => openAssignTierModal(user)}
                              className="btn-primary text-xs px-3 py-1 bg-blue-600 hover:bg-blue-700"
                            >
                              🎯 Assign Tier
                            </Button>
                            <Button
                              size="sm"
                              onClick={() => openGrantModal(user)}
                              className="btn-primary text-xs px-3 py-1"
                            >
                              💰 Grant Minutes
                            </Button>
                            {user.status === 'active' && (
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => handleUpdateStatus(user.id, 'suspended')}
                                className="text-xs px-3 py-1"
                              >
                                🚫 Suspend
                              </Button>
                            )}
                            {user.status === 'suspended' && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleUpdateStatus(user.id, 'active')}
                                className="text-xs px-3 py-1"
                              >
                                ✅ Activate
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {filteredUsers.length === 0 && (
                  <div className="p-8 text-center text-[--color-neutral-600]">
                    No users found
                  </div>
                )}
              </div>
            </Card>
          )}
        </div>
      </div>

      {/* Grant Minutes Modal */}
      {showGrantModal && selectedUser && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <Card className="w-full max-w-md p-6 space-y-4">
            <h2 className="text-xl font-bold text-foreground">Grant Minutes</h2>
            <p className="text-sm text-[--color-neutral-600]">
              Granting minutes to: <span className="font-medium text-foreground">{selectedUser.email}</span>
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">Minutes</label>
                <Input
                  type="number"
                  value={grantMinutes}
                  onChange={(e) => setGrantMinutes(parseInt(e.target.value) || 0)}
                  placeholder="60"
                  className="bg-[--color-input-bg]"
                  min="1"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-1">Source</label>
                <select
                  value={grantSource}
                  onChange={(e) => setGrantSource(e.target.value)}
                  className="input-field w-full"
                >
                  <option value="manual">Manual Grant</option>
                  <option value="promo">Promotional</option>
                  <option value="topup">Top-up</option>
                  <option value="refund">Refund</option>
                </select>
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <Button
                onClick={() => {
                  setShowGrantModal(false)
                  setSelectedUser(null)
                  setGrantMinutes(60)
                }}
                variant="outline"
                className="flex-1 btn-secondary"
                disabled={granting}
              >
                Cancel
              </Button>
              <Button
                onClick={handleGrantMinutes}
                className="flex-1 btn-primary"
                disabled={granting || grantMinutes <= 0}
              >
                {granting ? 'Granting...' : `Grant ${grantMinutes} Minutes`}
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Assign Tier Modal */}
      {showAssignTierModal && selectedUser && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <Card className="w-full max-w-lg p-6 space-y-4">
            <h2 className="text-xl font-bold text-foreground">Assign Subscription Tier</h2>
            <p className="text-sm text-[--color-neutral-600]">
              Assigning tier to: <span className="font-medium text-foreground">{selectedUser.email}</span>
            </p>

            <div className="space-y-4">
              {/* Tier Selection */}
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">Select Tier</label>
                <select
                  value={selectedTier}
                  onChange={(e) => {
                    setSelectedTier(e.target.value)
                    // Reset defaults when tier changes
                    const defaultHours = {
                      'Bronze': 25,
                      'Silver': 100,
                      'Gold': 250,
                      'Platinum': 100,
                      'Pay As You Go': 0
                    }[e.target.value] || 25
                    setCustomHours(defaultHours)
                  }}
                  className="input-field w-full text-base"
                >
                  <option value="Bronze">🥉 Bronze - 25 hours/month</option>
                  <option value="Silver">🥈 Silver - 100 hours/month + Voice Cloning</option>
                  <option value="Gold">🥇 Gold - 250 hours/month + Voice Cloning</option>
                  <option value="Platinum">💎 Platinum - Custom hours + Voice Cloning</option>
                  <option value="Pay As You Go">💳 Pay As You Go - No recurring hours</option>
                </select>
              </div>

              {/* Tier Info */}
              <div className="bg-blue-50 dark:bg-blue-900/20 p-3 rounded-lg border border-blue-200 dark:border-blue-800">
                <p className="text-sm">
                  <strong>Voice Cloning:</strong>{' '}
                  {['Silver', 'Gold', 'Platinum'].includes(selectedTier) ? (
                    <span className="text-green-600 dark:text-green-400">✅ Enabled (1 clone max)</span>
                  ) : (
                    <span className="text-gray-500">❌ Not available</span>
                  )}
                </p>
              </div>

              {/* Hours Mode Selection */}
              {selectedTier !== 'Pay As You Go' && (
                <>
                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-foreground mb-2">Hours Allocation</label>
                    <div className="space-y-2">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          checked={useDefaultHours}
                          onChange={() => setUseDefaultHours(true)}
                          className="w-4 h-4"
                        />
                        <span className="text-sm">
                          Use default hours
                          {selectedTier !== 'Platinum' && (
                            <span className="text-[--color-neutral-600] ml-1">
                              (
                              {{
                                'Bronze': '25',
                                'Silver': '100',
                                'Gold': '250'
                              }[selectedTier]} hours)
                            </span>
                          )}
                        </span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          checked={!useDefaultHours}
                          onChange={() => setUseDefaultHours(false)}
                          className="w-4 h-4"
                        />
                        <span className="text-sm">Custom hours</span>
                      </label>
                    </div>
                  </div>

                  {/* Custom Hours Input */}
                  {!useDefaultHours && (
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-1">Hours to Grant</label>
                      <Input
                        type="number"
                        value={customHours}
                        onChange={(e) => setCustomHours(parseInt(e.target.value) || 0)}
                        placeholder="100"
                        className="bg-[--color-input-bg]"
                        min="1"
                      />
                      <p className="text-xs text-[--color-neutral-600] mt-1">
                        {customHours * 60} minutes will be granted
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="flex gap-3 pt-2">
              <Button
                onClick={() => {
                  setShowAssignTierModal(false)
                  setSelectedUser(null)
                  setSelectedTier('Bronze')
                  setUseDefaultHours(true)
                  setCustomHours(25)
                }}
                variant="outline"
                className="flex-1 btn-secondary"
                disabled={assigning}
              >
                Cancel
              </Button>
              <Button
                onClick={handleAssignTier}
                className="flex-1 btn-primary"
                disabled={assigning || (!useDefaultHours && customHours <= 0)}
              >
                {assigning ? 'Assigning...' : `Assign ${selectedTier} Tier`}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  )
}
