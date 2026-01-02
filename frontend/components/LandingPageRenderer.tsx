'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { PricingSection } from '@/components/landing/pricing-section'
import { LandingPageScriptHandler } from '@/components/LandingPageScriptHandler'

interface ScriptData {
    src?: string
    content?: string
    id?: string
    type?: string
}

interface LandingPageRendererProps {
    headContent: string
    bodyAttrs: any
    htmlBefore: string
    htmlAfter: string
    scripts: ScriptData[]
}

export function LandingPageRenderer({
    headContent,
    bodyAttrs,
    htmlBefore,
    htmlAfter,
    scripts
}: LandingPageRendererProps) {
    return (
        <div className="landing-page-wrapper">
            {/* Inject extracted styles */}
            <div dangerouslySetInnerHTML={{ __html: headContent }} />

            <div id="page-content-wrapper" {...bodyAttrs}>
                {/* Part 1: Before Pricing */}
                <div dangerouslySetInnerHTML={{ __html: htmlBefore }} />

                {/* React Component: Pricing Section - Full CSS Isolation */}
                <div
                    id="pricing-section-isolator"
                    style={{
                        all: 'initial',
                        display: 'block',
                        contain: 'layout style paint',
                    }}
                >
                    {/* Import Tailwind CSS specifically for this section */}
                    <link rel="stylesheet" href="/_next/static/css/app/layout.css" />

                    <style dangerouslySetInnerHTML={{
                        __html: `
                        /* Full reset and Tailwind import for pricing section */
                        #pricing-section-isolator {
                            all: initial;
                            display: block;
                            font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
                            line-height: 1.5;
                            -webkit-text-size-adjust: 100%;
                        }
                        
                        #pricing-section-isolator * {
                            box-sizing: border-box;
                            border-width: 0;
                            border-style: solid;
                            border-color: currentColor;
                        }
                        
                        #pricing-section-isolator *,
                        #pricing-section-isolator *::before,
                        #pricing-section-isolator *::after {
                            --tw-border-spacing-x: 0;
                            --tw-border-spacing-y: 0;
                            --tw-translate-x: 0;
                            --tw-translate-y: 0;
                            --tw-rotate: 0;
                            --tw-skew-x: 0;
                            --tw-skew-y: 0;
                            --tw-scale-x: 1;
                            --tw-scale-y: 1;
                        }
                    `}} />

                    <div style={{ all: 'revert' }}>
                        <PricingSection />
                    </div>
                </div>

                {/* Part 2: After Pricing */}
                <div dangerouslySetInnerHTML={{ __html: htmlAfter }} />
            </div>

            {/* Handle Scripts */}
            <LandingPageScriptHandler scripts={scripts} />
        </div>
    )
}
