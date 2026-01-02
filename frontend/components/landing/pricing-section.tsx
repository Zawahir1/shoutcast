'use client'

import { useState, useEffect } from 'react'
import { Check } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { authService } from '@/lib/services/auth'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
    DialogFooter
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"

// Define the pricing tiers
const tiers = [
    {
        name: 'Pay As You Go',
        price: { monthly: 5, yearly: 5 },
        unit: '/hour/language',
        description: 'Great for smaller churches or occasional use.',
        features: [
            'Unlimited Listeners',
            'Pay Only When You Speak',
            '15+ languages',
            '24/7 Email Support',
        ],
        highlight: false,
        buttonText: 'Top Up Now',
        buttonLink: '#',
    },
    {
        name: 'Bronze',
        price: { monthly: 99, yearly: 82 },
        unit: '/month',
        subtext: 'Save $198/year with annual billing',
        features: [
            'Includes 25 hours of streaming',
            'Unlimited Listeners',
            'Pay Only When You Speak',
            '15+ languages',
            '24/7 Phone Support',
        ],
        highlight: false,
        buttonText: 'Purchase Now',
        buttonLink: '#',
    },
    {
        name: 'Silver',
        price: { monthly: 299, yearly: 249 },
        unit: '/month',
        subtext: 'Save $598/year with annual billing',
        features: [
            'Includes 100 hours of streaming',
            'Unlimited Listeners',
            'Pay Only When You Speak',
            '15+ languages',
            '24/7 Phone Support',
            'Voice Cloning',
            'Integrations (OBS, ProPresenter, etc.)',
            'Your Branding or Website',
        ],
        highlight: true,
        highlightText: 'Most Popular',
        buttonText: 'Purchase Now',
        buttonLink: '#',
    },
    {
        name: 'Gold',
        price: { monthly: 499, yearly: 416 },
        unit: '/month',
        subtext: 'Save $998/year with annual billing',
        features: [
            'Includes 250 hours of streaming',
            'Unlimited Listeners',
            'Pay Only When You Speak',
            '15+ languages',
            '24/7 Phone Support',
            'Voice Cloning',
            'Integrations (OBS, ProPresenter, etc.)',
            'Your Branding or Website',
        ],
        highlight: false,
        buttonText: 'Purchase Now',
        buttonLink: '#',
    },
    {
        name: 'Platinum',
        price: { monthly: 'Custom', yearly: 'Custom' },
        unit: '',
        description: 'For large organizations with specific needs.',
        features: [
            'Unlimited Streaming',
            'Custom Voice Cloning',
            'Dedicated Account Manager',
            'SLA Support',
            'On-premise Deployment Options',
            'API Access',
        ],
        highlight: false,
        buttonText: 'Contact Us',
        buttonLink: 'https://calendly.com/shoutcasvoice/30min',
        weight: 100,
    }
]

interface PricingSectionProps {
    onPlanSelect?: (plan: string, cycle: 'monthly' | 'yearly', hours?: number) => void
}

export function PricingSection({ onPlanSelect }: PricingSectionProps) {
    const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly')
    const router = useRouter()
    const [user, setUser] = useState<any>(null)

    // Pay As You Go State
    const [isPayGoModalOpen, setIsPayGoModalOpen] = useState(false)
    const [payGoHours, setPayGoHours] = useState<number>(4)

    useEffect(() => {
        // Initial load
        setUser(authService.getCurrentUser())

        // Refresh user profile to ensure latest plan status (fix stale data after purchase)
        authService.refreshUserProfile().then((updatedUser) => {
            if (updatedUser) setUser(updatedUser)
        })
    }, [])

    const handlePlanClick = (tier: any) => {
        if (tier.name === 'Pay As You Go') {
            setIsPayGoModalOpen(true)
            return
        }

        // Special case for Platinum/Enterprise contact
        if (tier.name === 'Platinum' || tier.buttonLink?.startsWith('http')) {
            window.open(tier.buttonLink || 'https://calendly.com/shoutcasvoice/30min', '_blank');
            return;
        }

        if (user?.current_plan === tier.name) {
            // Already subscribed logic
            return;
        }

        processPlanSelection(tier.name, billingCycle)
    }

    const processPlanSelection = (planName: string, cycle: 'monthly' | 'yearly', hours?: number) => {
        if (onPlanSelect) {
            onPlanSelect(planName, cycle, hours)
            return
        }

        // Landing page logic
        if (user) {
            // Logged in but on landing: redirect to topup passing params via query if needed?
            // Actually, for landing page flow, we usually just redirect to /dashboard/topup
            // The topup page will let them pick again.
            // OR we could pass query params ?plan=...
            router.push('/dashboard/topup')
        } else {
            // Not logged in: redirect to login then topup
            router.push('/auth/login?redirect=/dashboard/topup')
        }
    }

    const handlePayGoSubmit = () => {
        setIsPayGoModalOpen(false)
        processPlanSelection('Pay As You Go', 'monthly', payGoHours)
    }

    return (
        <section className="py-20 lg:py-32 bg-gradient-to-b from-white to-gray-50 font-['Sora'] relative overflow-hidden">
            {/* Background Decorative Elements */}
            <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
                <div className="absolute top-[-10%] right-[-5%] w-96 h-96 bg-purple-100 rounded-full blur-3xl opacity-30"></div>
                <div className="absolute bottom-[-10%] left-[-5%] w-96 h-96 bg-orange-100 rounded-full blur-3xl opacity-30"></div>
            </div>

            <div className="container mx-auto px-4 relative z-10">
                <div className="text-center mb-16">
                    <h2 className="text-4xl md:text-5xl font-bold text-gray-900 mb-6">
                        Simple, transparent pricing
                    </h2>

                    {/* Toggle Switch */}
                    <div className="flex items-center justify-center gap-4 mt-8">
                        <div className="relative inline-flex bg-gray-100 p-1 rounded-full border border-gray-200">
                            <button
                                onClick={() => setBillingCycle('monthly')}
                                className={`relative z-10 px-6 py-2 rounded-full text-sm font-semibold transition-all duration-300 ${billingCycle === 'monthly'
                                    ? 'bg-white text-gray-900 shadow-sm'
                                    : 'text-gray-500 hover:text-gray-900'
                                    }`}
                            >
                                Monthly
                            </button>
                            <button
                                onClick={() => setBillingCycle('yearly')}
                                className={`relative z-10 px-6 py-2 rounded-full text-sm font-semibold transition-all duration-300 ${billingCycle === 'yearly'
                                    ? 'bg-white text-gray-900 shadow-sm'
                                    : 'text-gray-500 hover:text-gray-900'
                                    }`}
                            >
                                Yearly
                            </button>
                        </div>
                        {/* Discount Badge */}
                        <span className="bg-[#ff6900] text-white text-xs font-bold px-2 py-1 rounded-md transform -rotate-12 shadow-sm">
                            -18%
                        </span>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-6">
                    {tiers.map((tier, index) => (
                        <div
                            key={tier.name}
                            className={`relative flex flex-col p-6 rounded-2xl transition-all duration-300 hover:shadow-xl hover:-translate-y-1 ${(user?.current_plan === tier.name)
                                ? 'bg-green-50 border-2 border-green-500 shadow-lg scale-105 z-10'
                                : tier.highlight
                                    ? 'bg-white border-2 border-[#ff6900] shadow-lg scale-105 z-10'
                                    : 'bg-white border border-gray-200 shadow-sm'
                                }`}
                        >
                            {tier.highlight && user?.current_plan !== tier.name && (
                                <div className="absolute -top-4 left-1/2 transform -translate-x-1/2">
                                    <span className="bg-[#ff6900] text-white text-xs font-bold px-4 py-1.5 rounded-full shadow-md uppercase tracking-wide">
                                        {tier.highlightText}
                                    </span>
                                </div>
                            )}

                            {user?.current_plan === tier.name && (
                                <div className="absolute -top-4 left-1/2 transform -translate-x-1/2">
                                    <span className="bg-green-500 text-white text-xs font-bold px-4 py-1.5 rounded-full shadow-md uppercase tracking-wide">
                                        Active Plan
                                    </span>
                                </div>
                            )}

                            <div className="mb-6">
                                <h3 className="text-xl font-bold text-gray-900 mb-2">{tier.name}</h3>
                                <div className="flex items-baseline gap-1">
                                    {typeof tier.price[billingCycle as keyof typeof tier.price] === 'number' ? (
                                        <>
                                            <span className="text-4xl font-extrabold text-gray-900">
                                                ${tier.price[billingCycle as keyof typeof tier.price]}
                                            </span>
                                        </>
                                    ) : (
                                        <span className="text-3xl font-extrabold text-gray-900">
                                            {tier.price[billingCycle as keyof typeof tier.price]}
                                        </span>
                                    )}
                                    {tier.unit && (
                                        <span className="text-sm font-medium text-gray-500">
                                            {tier.unit}
                                        </span>
                                    )}
                                </div>
                                {tier.subtext && billingCycle === 'yearly' && (
                                    <p className="text-xs text-green-600 mt-2 font-medium">
                                        {tier.subtext}
                                    </p>
                                )}
                                {tier.description && (
                                    <p className="text-sm text-gray-500 mt-2 leading-relaxed">
                                        {tier.description}
                                    </p>
                                )}
                            </div>

                            <div className="space-y-4 mb-8 flex-grow">
                                {tier.features.map((feature, i) => (
                                    <div key={i} className="flex items-start gap-3">
                                        <div className={`mt-1 min-w-4 w-4 h-4 rounded-full flex items-center justify-center ${tier.highlight ? 'bg-[#ff6900]/10' : 'bg-gray-100'}`}>
                                            <Check className={`w-3 h-3 ${tier.highlight ? 'text-[#ff6900]' : 'text-gray-600'}`} />
                                        </div>
                                        <span className="text-sm text-gray-600 leading-snug">
                                            {feature.replace('Includes ', '').startsWith('25') || feature.startsWith('100') || feature.startsWith('250')
                                                ? <span>Includes <span className="font-bold text-gray-900">{feature.replace('Includes ', '')}</span></span>
                                                : feature
                                            }
                                        </span>
                                    </div>
                                ))}
                            </div>

                            <button
                                onClick={() => handlePlanClick(tier)}
                                className={`w-full py-3 px-4 rounded-xl text-sm font-bold text-center transition-colors duration-200 cursor-pointer ${tier.highlight
                                    ? 'bg-[#ff6900] text-white hover:bg-[#e05e00] shadow-md hover:shadow-lg'
                                    : 'bg-[#ff6900] text-white hover:bg-[#e05e00] shadow-md hover:shadow-lg'
                                    }`}
                            >
                                {user?.current_plan === tier.name ? 'Current Plan' : tier.buttonText}
                            </button>
                        </div>
                    ))}
                </div>
            </div>
            {/* Pay As You Go Modal */}
            <Dialog open={isPayGoModalOpen} onOpenChange={setIsPayGoModalOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Pay As You Go</DialogTitle>
                        <DialogDescription>
                            Enter the number of hours you'd like to purchase.
                            Cost is $5 per hour.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="hours" className="text-right">
                                Hours
                            </Label>
                            <Input
                                id="hours"
                                type="number"
                                min={1}
                                value={payGoHours}
                                onChange={(e) => setPayGoHours(parseInt(e.target.value) || 0)}
                                className="col-span-3"
                            />
                        </div>
                        <div className="text-center font-bold text-lg text-gray-900">
                            Total: ${(payGoHours * 5).toFixed(2)}
                        </div>
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="secondary" onClick={() => setIsPayGoModalOpen(false)}>
                            Cancel
                        </Button>
                        <Button type="submit" onClick={handlePayGoSubmit}>
                            Proceed to Checkout
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </section>
    )
}
