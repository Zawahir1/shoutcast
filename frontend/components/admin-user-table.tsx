'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

interface User {
  id: string
  name: string
  email: string
  role: 'user' | 'admin'
  status: 'active' | 'suspended' | 'banned'
  usedHours: number
  allocatedHours: number
}

interface AdminUserTableProps {
  users: User[]
}

export function AdminUserTable({ users }: AdminUserTableProps) {
  const [editingId, setEditingId] = useState<string | null>(null)

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-[--color-success] bg-opacity-10 text-[--color-success]'
      case 'suspended':
        return 'bg-[--color-warning] bg-opacity-10 text-[--color-warning]'
      case 'banned':
        return 'bg-[--color-error] bg-opacity-10 text-[--color-error]'
      default:
        return ''
    }
  }

  const getRoleColor = (role: string) => {
    return role === 'admin'
      ? 'bg-[--color-primary] bg-opacity-10 text-[--color-primary]'
      : 'bg-[--color-neutral-200] text-[--color-neutral-700]'
  }

  return (
    <div className="card overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead className="hidden sm:table-cell">Email</TableHead>
            <TableHead className="hidden md:table-cell">Role</TableHead>
            <TableHead className="hidden lg:table-cell">Status</TableHead>
            <TableHead className="hidden lg:table-cell">Usage</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {users.map((user) => (
            <TableRow key={user.id} className="hover:bg-[--color-neutral-50]">
              <TableCell>
                <div className="space-y-1">
                  <p className="font-medium text-foreground">{user.name}</p>
                  <p className="text-xs text-[--color-neutral-500] sm:hidden">{user.email}</p>
                </div>
              </TableCell>
              <TableCell className="hidden sm:table-cell text-sm text-[--color-neutral-600]">
                {user.email}
              </TableCell>
              <TableCell className="hidden md:table-cell">
                <span className={`px-2 py-1 rounded-full text-xs font-medium ${getRoleColor(user.role)}`}>
                  {user.role === 'admin' ? 'Admin' : 'User'}
                </span>
              </TableCell>
              <TableCell className="hidden lg:table-cell">
                <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(user.status)}`}>
                  {user.status.charAt(0).toUpperCase() + user.status.slice(1)}
                </span>
              </TableCell>
              <TableCell className="hidden lg:table-cell text-sm text-[--color-neutral-600]">
                {user.usedHours} / {user.allocatedHours} hrs
              </TableCell>
              <TableCell className="text-right">
                <div className="flex gap-2 justify-end">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs"
                    onClick={() => setEditingId(user.id)}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs text-[--color-warning]"
                  >
                    Suspend
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
