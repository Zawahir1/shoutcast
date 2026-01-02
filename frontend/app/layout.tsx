import { Sora } from 'next/font/google'
import './globals.css'
import QueryProvider from '@/components/providers/query-provider'
import { Toaster } from 'sonner'

const sora = Sora({
  subsets: ['latin'],
  weight: ['100', '200', '300', '400', '500', '600', '700', '800'],
  display: 'swap',
})

export const metadata = {
  title: 'ShoutCast AI Media – Real-Time Multilingual Meeting Translation',
  description: 'Transform your meetings with AI-powered real-time voice translation, transcription, and recording in any language.',
  viewport: {
    width: 'device-width',
    initialScale: 1,
    maximumScale: 5,
    userScalable: true,
    themeColor: '#0066ff',
  },
  generator: 'v0.app'
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className={sora.className}>
      <head />
      <body className="antialiased">
        <QueryProvider>
          {children}
          <Toaster />
        </QueryProvider>
      </body>
    </html>
  )
}
