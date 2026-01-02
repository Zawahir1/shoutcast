'use client'

import { ArrowRight, Calendar, Clock, Globe } from 'lucide-react'

export function BookingSection() {
    return (
        <section id="booking" className="py-24 sm:py-32 bg-white relative overflow-hidden">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
                <div className="text-center max-w-3xl mx-auto space-y-8">

                    <div className="inline-block px-3 py-1 bg-[--color-primary] bg-opacity-10 rounded-full">
                        <span className="text-[--color-primary] text-xs font-semibold uppercase tracking-wide">Get Started</span>
                    </div>

                    <h2 className="text-4xl sm:text-5xl font-bold text-foreground leading-tight">
                        Ready to transform your <span className="text-[--color-primary]">global communication?</span>
                    </h2>

                    <p className="text-lg text-[--color-neutral-600] leading-relaxed">
                        Book a personalized demo with our experts. We'll show you how ShoutCast AI can break down language barriers for your specific use case.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6 justify-center pt-4">
                        {[
                            { icon: Globe, text: "Global Infrastructure" },
                            { icon: Clock, text: "30-Minute Session" },
                            { icon: Calendar, text: "Flexible Scheduling" },
                            { icon: ArrowRight, text: "Custom Plan" },
                        ].map((item, idx) => (
                            <div key={idx} className="flex flex-col items-center gap-3 p-4 rounded-xl bg-[--color-neutral-50] border border-[--color-neutral-200]">
                                <item.icon className="w-6 h-6 text-[--color-primary]" />
                                <span className="font-medium text-[--color-neutral-700] text-sm">{item.text}</span>
                            </div>
                        ))}
                    </div>

                    <div className="pt-8">
                        <a
                            href="https://calendly.com/shoutcasvoice/30min"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-primary inline-flex items-center gap-2 text-lg px-8 py-4"
                        >
                            Schedule Your Demo
                            <ArrowRight className="w-5 h-5" />
                        </a>
                        <p className="mt-4 text-sm text-[--color-neutral-500]">
                            No credit card required • Free consultation
                        </p>
                    </div>

                </div>
            </div>
        </section>
    )
}
