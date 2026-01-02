'use client'

import { PricingSection } from '@/components/landing/pricing-section'
import api from '@/lib/api'

export default function TopUpPage() {
    const handlePlanSelect = async (plan: string, cycle: 'monthly' | 'yearly', hours?: number) => {
        try {
            if (plan === 'Enterprise') {
                window.location.href = "mailto:sales@shoutcast.ai"
                return
            }

            const response = await api.post('/payments/create-checkout-session', {
                plan_name: plan,
                billing_cycle: cycle,
                hours: hours
            })

            if (response.data.checkout_url) {
                window.location.href = response.data.checkout_url
            }
        } catch (error) {
            console.error('Payment error:', error)
            alert("Failed to initiate payment. Please try again.")
        }
    }

    return (
        <div className="h-full overflow-y-auto">
            <div className="p-8">
                <h1 className="text-2xl font-bold mb-6 text-gray-900">Top Up Balance</h1>
                <p className="text-gray-600 mb-8">Purchase additional streaming hours or upgrade your plan.</p>

                {/* We reuse the pricing section but might need to adjust its padding context */}
                <div className="rounded-xl overflow-hidden border border-gray-200">
                    <PricingSection onPlanSelect={handlePlanSelect} />
                </div>
            </div>
        </div>
    )
}
