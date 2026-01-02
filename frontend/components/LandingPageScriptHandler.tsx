'use client'

import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'

interface ScriptData {
    src?: string
    content?: string
    id?: string
    type?: string
}

interface LandingPageScriptHandlerProps {
    scripts: ScriptData[]
}

export function LandingPageScriptHandler({ scripts }: LandingPageScriptHandlerProps) {
    const router = useRouter()
    const processedRef = useRef(false)

    useEffect(() => {
        if (processedRef.current || !scripts.length) return
        processedRef.current = true

        const loadScript = (index: number) => {
            if (index >= scripts.length) {
                // All scripts loaded, initialize custom logic
                initializeCustomLogic()
                return
            }

            const scriptData = scripts[index]
            const script = document.createElement('script')

            if (scriptData.src) {
                script.src = scriptData.src
                script.async = false // Maintain order
                // script.defer = true
                script.onload = () => loadScript(index + 1)
                script.onerror = (e) => {
                    console.warn(`Failed to load script: ${scriptData.src}`, e)
                    loadScript(index + 1)
                }
            } else if (scriptData.content) {
                script.textContent = scriptData.content
                loadScript(index + 1)
            } else {
                loadScript(index + 1)
                return
            }

            if (scriptData.id) script.id = scriptData.id
            if (scriptData.type) script.type = scriptData.type

            document.body.appendChild(script)
        }

        // Start loading scripts
        loadScript(0)

        return () => {
            // Cleanup might be tricky for global scripts, but we can try removing them if needed
            // preventing duplicate execution on re-navigation is key
        }
    }, [scripts])

    const initializeCustomLogic = () => {
        // Check login status and update UI
        const userStr = localStorage.getItem('user')
        const isLoggedIn = !!userStr

        if (isLoggedIn) {
            console.log('✅ User is logged in, updating native page links...')

            // Update links matching login/signin
            const links = document.querySelectorAll('a')
            links.forEach(link => {
                const href = link.getAttribute('href') || ''
                const text = link.textContent?.toLowerCase() || ''

                if (href.includes('login') || href.includes('shoutcastvoice.ai/login') || text.includes('sign in') || text.includes('get started')) {
                    // Check if it's the dashboard link
                    const span = link.querySelector('.elementor-button-text, .elementor-icon-list-text')
                    if (span) {
                        span.textContent = 'Dashboard'
                    }
                    link.href = '/dashboard'
                    link.onclick = (e) => {
                        e.preventDefault()
                        router.push('/dashboard')
                    }
                }

                // Hide Calendly/Demo buttons for logged in users
                if (href.includes('calendly')) {
                    link.style.display = 'none'
                }
            })
        }
    }

    return null
}
