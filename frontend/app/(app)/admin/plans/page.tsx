'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import api from '@/lib/api'
import { toast } from 'sonner'

interface Plan {
    id: number
    code: string
    name: string
    description: string | null
    type: string
    minutes_total: number
    interval: string | null
    price_cents: number
    currency: string
    is_active: boolean
    created_at: string
}

interface PlanFormData {
    code: string
    name: string
    description: string
    type: string
    minutes_total: number
    interval: string
    price_cents: number
    currency: string
    is_active: boolean
}

const initialFormData: PlanFormData = {
    code: '',
    name: '',
    description: '',
    type: 'subscription',
    minutes_total: 60,
    interval: 'monthly',
    price_cents: 999,
    currency: 'USD',
    is_active: true,
}

export default function AdminPlansPage() {
    const [plans, setPlans] = useState<Plan[]>([])
    const [loading, setLoading] = useState(true)
    const [showModal, setShowModal] = useState(false)
    const [editingPlan, setEditingPlan] = useState<Plan | null>(null)
    const [formData, setFormData] = useState<PlanFormData>(initialFormData)
    const [saving, setSaving] = useState(false)

    useEffect(() => {
        fetchPlans()
    }, [])

    const fetchPlans = async () => {
        try {
            setLoading(true)
            const { data } = await api.get<Plan[]>('/admin/plans')
            setPlans(data)
        } catch (error: any) {
            console.error('Error fetching plans:', error)
            toast.error('Failed to load plans')
        } finally {
            setLoading(false)
        }
    }

    const handleOpenCreate = () => {
        setEditingPlan(null)
        setFormData(initialFormData)
        setShowModal(true)
    }

    const handleOpenEdit = (plan: Plan) => {
        setEditingPlan(plan)
        setFormData({
            code: plan.code,
            name: plan.name,
            description: plan.description || '',
            type: plan.type,
            minutes_total: plan.minutes_total,
            interval: plan.interval || '',
            price_cents: plan.price_cents,
            currency: plan.currency,
            is_active: plan.is_active,
        })
        setShowModal(true)
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setSaving(true)
        try {
            if (editingPlan) {
                await api.put(`/admin/plans/${editingPlan.id}`, formData)
            } else {
                await api.post('/admin/plans', formData)
            }
            setShowModal(false)
            fetchPlans()
            toast.success('Plan saved successfully')
        } catch (error: any) {
            console.error('Error saving plan:', error)
            toast.error(error.response?.data?.detail || 'Failed to save plan')
        } finally {
            setSaving(false)
        }
    }

    const togglePlanStatus = async (plan: Plan) => {
        if (!confirm(`Are you sure you want to ${plan.is_active ? 'deactivate' : 'activate'} this plan?`)) return

        try {
            await api.put(`/admin/plans/${plan.id}`, { is_active: !plan.is_active })
            fetchPlans()
            toast.success(`Plan ${plan.is_active ? 'deactivated' : 'activated'} successfully`)
        } catch (error: any) {
            console.error('Error updating plan status:', error)
            toast.error('Failed to update status')
        }
    }

    return (
        <div className="h-screen flex flex-col bg-background">
            {/* Header */}
            <div className="border-b border-border bg-white p-6 flex justify-between items-center">
                <div>
                    <h1 className="text-3xl font-bold text-foreground mb-1">Manage Plans</h1>
                    <p className="text-[--color-neutral-600]">Create and modify subscription plans and top-ups</p>
                </div>
                <Button onClick={handleOpenCreate} className="btn-primary">
                    ➕ Create Plan
                </Button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-auto p-6 max-w-7xl">
                {loading ? (
                    <Card className="p-8 text-center">
                        <p className="text-[--color-neutral-600]">Loading plans...</p>
                    </Card>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {plans.map((plan) => (
                            <Card key={plan.id} className={`p-6 border ${!plan.is_active ? 'opacity-75 bg-gray-50' : ''}`}>
                                <div className="flex justify-between items-start mb-4">
                                    <div>
                                        <h3 className="text-xl font-bold text-foreground">{plan.name}</h3>
                                        <p className="text-sm text-[--color-neutral-600] font-mono">{plan.code}</p>
                                    </div>
                                    <span className={`px-2 py-1 rounded text-xs font-medium ${plan.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-200 text-gray-700'
                                        }`}>
                                        {plan.is_active ? 'Active' : 'Inactive'}
                                    </span>
                                </div>

                                <div className="space-y-2 mb-6">
                                    <p className="text-sm text-[--color-neutral-700]">{plan.description || 'No description'}</p>
                                    <div className="flex justify-between text-sm">
                                        <span className="text-[--color-neutral-600]">Type:</span>
                                        <span className="font-medium capitalize">{plan.type}</span>
                                    </div>
                                    <div className="flex justify-between text-sm">
                                        <span className="text-[--color-neutral-600]">Minutes:</span>
                                        <span className="font-medium">{plan.minutes_total}</span>
                                    </div>
                                    <div className="flex justify-between text-sm">
                                        <span className="text-[--color-neutral-600]">Price:</span>
                                        <span className="font-medium">
                                            {(plan.price_cents / 100).toLocaleString('en-US', { style: 'currency', currency: plan.currency })}
                                            {plan.interval && ` / ${plan.interval}`}
                                        </span>
                                    </div>
                                </div>

                                <div className="flex gap-2 pt-4 border-t border-border">
                                    <Button
                                        variant="outline"
                                        className="flex-1 btn-secondary"
                                        onClick={() => handleOpenEdit(plan)}
                                    >
                                        ✏️ Edit
                                    </Button>
                                    <Button
                                        variant={plan.is_active ? "destructive" : "outline"}
                                        className={`flex-1 ${!plan.is_active && "text-green-600 border-green-200 hover:bg-green-50"}`}
                                        onClick={() => togglePlanStatus(plan)}
                                    >
                                        {plan.is_active ? '🚫 Deactivate' : '✅ Activate'}
                                    </Button>
                                </div>
                            </Card>
                        ))}
                        {plans.length === 0 && (
                            <div className="col-span-full text-center p-12 text-[--color-neutral-600]">
                                No plans found. Create one to get started.
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Create/Edit Modal */}
            {showModal && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
                    <Card className="w-full max-w-2xl p-6 max-h-[90vh] overflow-y-auto">
                        <h2 className="text-2xl font-bold text-foreground mb-6">
                            {editingPlan ? 'Edit Plan' : 'Create New Plan'}
                        </h2>

                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium mb-1">Plan Name</label>
                                    <Input
                                        required
                                        value={formData.name}
                                        onChange={e => setFormData({ ...formData, name: e.target.value })}
                                        placeholder="e.g. Pro Monthly"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium mb-1">Plan Code (Unique)</label>
                                    <Input
                                        required
                                        value={formData.code}
                                        onChange={e => setFormData({ ...formData, code: e.target.value })}
                                        placeholder="e.g. pro_monthly"
                                        disabled={!!editingPlan} // Code usually shouldn't change
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-medium mb-1">Description</label>
                                <Input
                                    value={formData.description}
                                    onChange={e => setFormData({ ...formData, description: e.target.value })}
                                    placeholder="Plan details..."
                                />
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium mb-1">Type</label>
                                    <select
                                        className="input-field w-full"
                                        value={formData.type}
                                        onChange={e => setFormData({ ...formData, type: e.target.value })}
                                    >
                                        <option value="subscription">Subscription</option>
                                        <option value="topup">Top-up (One-time)</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-sm font-medium mb-1">Minutes Included</label>
                                    <Input
                                        type="number"
                                        required
                                        min="0"
                                        value={formData.minutes_total}
                                        onChange={e => setFormData({ ...formData, minutes_total: parseInt(e.target.value) || 0 })}
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div>
                                    <label className="block text-sm font-medium mb-1">Price (Cents)</label>
                                    <Input
                                        type="number"
                                        required
                                        min="0"
                                        value={formData.price_cents}
                                        onChange={e => setFormData({ ...formData, price_cents: parseInt(e.target.value) || 0 })}
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium mb-1">Currency</label>
                                    <Input
                                        required
                                        value={formData.currency}
                                        onChange={e => setFormData({ ...formData, currency: e.target.value })}
                                        maxLength={3}
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium mb-1">Interval</label>
                                    <select
                                        className="input-field w-full"
                                        value={formData.interval}
                                        onChange={e => setFormData({ ...formData, interval: e.target.value })}
                                        disabled={formData.type === 'topup'}
                                    >
                                        <option value="">None</option>
                                        <option value="monthly">Monthly</option>
                                        <option value="yearly">Yearly</option>
                                    </select>
                                </div>
                            </div>

                            <div className="flex items-center gap-2 pt-2">
                                <input
                                    type="checkbox"
                                    id="is_active"
                                    checked={formData.is_active}
                                    onChange={e => setFormData({ ...formData, is_active: e.target.checked })}
                                    className="rounded border-gray-300"
                                />
                                <label htmlFor="is_active" className="text-sm font-medium">Active (Visible to users)</label>
                            </div>

                            <div className="flex gap-3 pt-6 border-t border-border mt-6">
                                <Button
                                    type="button"
                                    variant="outline"
                                    className="flex-1 btn-secondary"
                                    onClick={() => setShowModal(false)}
                                    disabled={saving}
                                >
                                    Cancel
                                </Button>
                                <Button
                                    type="submit"
                                    className="flex-1 btn-primary"
                                    disabled={saving}
                                >
                                    {saving ? 'Saving...' : (editingPlan ? 'Update Plan' : 'Create Plan')}
                                </Button>
                            </div>
                        </form>
                    </Card>
                </div>
            )}
        </div>
    )
}
