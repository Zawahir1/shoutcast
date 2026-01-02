import Link from 'next/link'

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-background py-12 px-4">
      <div className="max-w-4xl mx-auto">
        <div className="mb-8">
          <Link href="/" className="text-[--color-primary] hover:underline text-sm font-medium">
            ← Back to Home
          </Link>
        </div>

        <article className="prose prose-sm max-w-none space-y-6">
          <h1 className="text-4xl font-bold text-foreground">Privacy Policy</h1>
          <p className="text-[--color-neutral-600] text-lg">Last updated: November 2024</p>

          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-foreground">Introduction</h2>
            <p className="text-[--color-neutral-700]">
              ShoutCast AI Media ("we," "us," "our," or "Company") is committed to protecting your privacy. This Privacy Policy explains how we collect, use, disclose, and otherwise process your information when you use our website and services.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-foreground">Information We Collect</h2>
            <p className="text-[--color-neutral-700]">
              We collect information you provide directly, such as when you create an account, use our translation services, or contact us. This includes your name, email, audio recordings, and meeting transcripts. We also automatically collect usage data, IP addresses, and device information.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-foreground">How We Use Your Information</h2>
            <p className="text-[--color-neutral-700]">
              We use your information to provide, maintain, and improve our services, process transactions, send communications, and comply with legal obligations. We process audio data solely to provide translation services and automatically delete recordings according to your retention settings.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-foreground">Data Security</h2>
            <p className="text-[--color-neutral-700]">
              We implement appropriate technical and organizational measures to protect your information against unauthorized access, alteration, disclosure, or destruction. However, no method of transmission over the Internet is 100% secure.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-foreground">Your Rights</h2>
            <p className="text-[--color-neutral-700]">
              Depending on your location, you may have certain rights regarding your personal information, including the right to access, correct, delete, or port your data. Please contact us at privacy@shoutcast.ai to exercise these rights.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-foreground">Contact Us</h2>
            <p className="text-[--color-neutral-700]">
              If you have any questions about this Privacy Policy or our privacy practices, please contact us at{' '}
              <a href="mailto:privacy@shoutcast.ai" className="text-[--color-primary] hover:underline">
                privacy@shoutcast.ai
              </a>.
            </p>
          </section>
        </article>
      </div>
    </div>
  )
}
