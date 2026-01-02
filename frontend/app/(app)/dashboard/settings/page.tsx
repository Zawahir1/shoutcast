'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { userService, UserProfile } from '@/lib/services/user'
import { sessionService } from '@/lib/services/session'
import { authService } from '@/lib/services/auth'
import api from '@/lib/api'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { Loader2, AlertTriangle, Zap } from 'lucide-react'
import { Progress } from '@/components/ui/progress'
import { toast } from 'sonner'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"

export default function SettingsPage() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordError, setPasswordError] = useState('')

  const { data: user, isLoading: isUserLoading } = useQuery({
    queryKey: ['user-profile'],
    queryFn: userService.getMe,
  })

  const { data: usage, isLoading: isUsageLoading } = useQuery({
    queryKey: ['usage-stats'],
    queryFn: sessionService.getUsage,
  })

  useEffect(() => {
    if (user?.full_name) {
      setName(user.full_name)
    }
  }, [user])

  const updateProfileMutation = useMutation({
    mutationFn: userService.updateMe,
    onSuccess: (newUser) => {
      queryClient.setQueryData(['user-profile'], newUser)
      // Update local storage user if needed
      const currentUser = authService.getCurrentUser()
      if (currentUser) {
        localStorage.setItem('user', JSON.stringify({ ...currentUser, full_name: newUser.full_name }))
      }
      toast.success('Profile updated successfully')
    },
    onError: () => {
      toast.error('Failed to update profile')
    }
  })

  const changePasswordMutation = useMutation({
    mutationFn: async () => {
      if (!user?.email) return
      // 1. Request token
      const { reset_token } = await userService.requestPasswordReset(user.email)
      // 2. Reset password
      await userService.resetPassword(reset_token, newPassword)
    },
    onSuccess: () => {
      setIsPasswordModalOpen(false)
      setNewPassword('')
      setConfirmPassword('')
      toast.success('Password changed successfully')
    },
    onError: () => {
      setPasswordError('Failed to change password')
    }
  })

  const deleteAccountMutation = useMutation({
    mutationFn: () => userService.deleteAccount(),
    onSuccess: () => {
      authService.logout()
      router.push('/')
    }
  })

  const handleUpdateProfile = () => {
    updateProfileMutation.mutate({ full_name: name })
  }

  const handleChangePassword = () => {
    if (newPassword !== confirmPassword) {
      setPasswordError("Passwords don't match")
      return
    }
    if (newPassword.length < 6) {
      setPasswordError("Password must be at least 6 characters")
      return
    }
    setPasswordError('')
    changePasswordMutation.mutate()
  }

  if (isUserLoading || isUsageLoading) {
    return <div className="flex items-center justify-center h-screen">
      <Loader2 className="w-8 h-8 animate-spin text-[--color-primary]" />
    </div>
  }

  // Calculate usage percentages
  const totalMinutes = usage ? Math.round(usage.granted_seconds / 60) : 0
  const usedMinutes = usage ? Math.round(usage.used_seconds / 60) : 0
  const remainingMinutes = usage ? Math.round(usage.remaining_seconds / 60) : 0
  const usagePercent = totalMinutes > 0 ? (usedMinutes / totalMinutes) * 100 : 0

  return (
    <div className="h-screen flex flex-col bg-background">
      <div className="border-b border-border bg-white p-6">
        <h1 className="text-3xl font-bold text-foreground mb-1">Settings</h1>
        <p className="text-[--color-neutral-600]">Manage your account preferences and subscription</p>
      </div>

      <div className="flex-1 overflow-auto p-6">
        <div className="max-w-3xl space-y-6">

          {/* Bluish Usage UI */}
          <div className="w-full rounded-xl bg-gradient-to-r from-blue-600 to-blue-500 p-6 text-white shadow-lg">
            <div className="flex items-start justify-between mb-6">
              <div>
                <h2 className="text-2xl font-bold mb-1">Current Plan: {user?.current_plan || 'Pay As You Go'}</h2>
                <p className="text-blue-100 opacity-90">You have {remainingMinutes} minutes remaining this month</p>
              </div>
              <div className="p-3 bg-white/20 rounded-lg backdrop-blur-sm">
                <Zap className="w-6 h-6 text-white" />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-sm font-medium text-blue-50">
                <span>{usedMinutes} min used</span>
                <span>{totalMinutes} min total</span>
              </div>
              <Progress value={usagePercent} className="h-3 bg-blue-800/30" />
            </div>

          </div>

          {/* Subscription Management */}
          <Card>
            <CardHeader>
              <CardTitle>Subscription</CardTitle>
              <CardDescription>Manage your current plan</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-lg text-foreground">{user?.current_plan ? user.current_plan : 'No Active Plan'}</p>
                  {user?.current_plan && !['Pay As You Go', 'topup'].includes(user.current_plan) && (
                    <p className="text-sm text-muted-foreground mt-1">
                      {user.cancel_at_period_end
                        ? "Your subscription will end at the close of this billing period."
                        : "Your subscription is active and will auto-renew."
                      }
                    </p>
                  )}
                </div>
                {user?.current_plan && !['Pay As You Go', 'topup'].includes(user.current_plan) && !user.cancel_at_period_end && (
                  <Dialog>
                    <DialogTrigger asChild>
                      <Button variant="outline" className="text-red-600 border-red-200 hover:bg-red-50">Cancel Subscription</Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Cancel Subscription?</DialogTitle>
                        <DialogDescription>
                          Your subscription will remain active until the end of the current billing period, but it will not renew.
                        </DialogDescription>
                      </DialogHeader>
                      <DialogFooter>
                        <Button variant="outline">Keep Subscription</Button>
                        <Button variant="destructive" onClick={async () => {
                          try {
                            await api.post('/payments/cancel-subscription')
                            toast.success("Subscription canceled. It will not renew.")
                            queryClient.invalidateQueries({ queryKey: ['user-profile'] })
                            // Force refresh auth service too if needed
                            await authService.refreshUserProfile()
                          } catch (e) {
                            toast.error("Failed to cancel subscription.")
                          }
                        }}>Confirm Cancellation</Button>
                      </DialogFooter>
                    </DialogContent>
                  </Dialog>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Profile Section */}
          <Card>
            <CardHeader>
              <CardTitle>Profile Information</CardTitle>
              <CardDescription>Update your personal details</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" value={user?.email || ''} disabled className="bg-slate-50" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="name">Full Name</Label>
                <Input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your full name"
                />
              </div>
            </CardContent>
            <CardFooter>
              <Button
                onClick={handleUpdateProfile}
                disabled={updateProfileMutation.isPending || name === user?.full_name}
                className="btn-primary"
              >
                {updateProfileMutation.isPending ? 'Saving...' : 'Save Changes'}
              </Button>
            </CardFooter>
          </Card>

          {/* Security Section */}
          <Card>
            <CardHeader>
              <CardTitle>Security</CardTitle>
              <CardDescription>Manage your password and account security</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Password</p>
                  <p className="text-sm text-muted-foreground">Change your account password</p>
                </div>
                <Dialog open={isPasswordModalOpen} onOpenChange={setIsPasswordModalOpen}>
                  <DialogTrigger asChild>
                    <Button variant="outline">Change Password</Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Change Password</DialogTitle>
                      <DialogDescription>Enter your new password below.</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                      {passwordError && (
                        <div className="text-sm text-red-500 bg-red-50 p-2 rounded">{passwordError}</div>
                      )}
                      <div className="space-y-2">
                        <Label>New Password</Label>
                        <Input
                          type="password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Confirm Password</Label>
                        <Input
                          type="password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                        />
                      </div>
                    </div>
                    <DialogFooter>
                      <Button variant="outline" onClick={() => setIsPasswordModalOpen(false)}>Cancel</Button>
                      <Button onClick={handleChangePassword} disabled={changePasswordMutation.isPending}>
                        {changePasswordMutation.isPending ? 'Changing...' : 'Change Password'}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>
            </CardContent>
          </Card>

          {/* Danger Zone */}
          <Card className="border-red-200">
            <CardHeader>
              <CardTitle className="text-red-600">Danger Zone</CardTitle>
              <CardDescription>Irreversible account actions</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Delete Account</p>
                  <p className="text-sm text-muted-foreground">Permanently delete your account and all data</p>
                </div>
                <Dialog>
                  <DialogTrigger asChild>
                    <Button variant="destructive">Delete Account</Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Are you absolutely sure?</DialogTitle>
                      <DialogDescription>
                        This action cannot be undone. This will permanently delete your account and remove your data from our servers.
                      </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                      <Button variant="outline">Cancel</Button>
                      <Button
                        variant="destructive"
                        onClick={() => deleteAccountMutation.mutate()}
                        disabled={deleteAccountMutation.isPending}
                      >
                        {deleteAccountMutation.isPending ? 'Deleting...' : 'Yes, Delete Account'}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
