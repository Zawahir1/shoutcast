import Link from 'next/link'

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-background py-12 px-4">
      <div className="max-w-4xl mx-auto">
        <div className="mb-8">
          <Link href="/" className="text-[--color-primary] hover:underline text-sm font-medium">
            ← Back to Home
          </Link>
        </div>

        <article className="prose prose-sm max-w-none space-y-6">
          <h1 className="text-4xl font-bold text-foreground">Terms of Service</h1>
          <p className="text-[--color-neutral-600] text-lg">Last updated: November 2024</p>

          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-foreground">Agreement to Terms</h2>
            <p className="text-[--color-neutral-700]">
              These Terms of Service ("Terms") constitute a legally binding agreement between you and ShoutCast AI Media. By accessing and using our website and services, you agree to be bound by these Terms. If you do not agree to these Terms, you may not use our services.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-foreground">Use License</h2>
            <p className="text-[--color-neutral-700]">
              Permission is granted to temporarily download one copy of the materials (including information and software) on ShoutCast AI Media's website for personal, non-commercial transitory viewing only. This is the grant of a license, not a transfer of title, and under this license you may not:
            </p>
            <ul className="list-disc list-inside text-[--color-neutral-700] space-y-2">
              <li>Modify or copy the materials</li>
              <li>Use the materials for any commercial purpose or for any public display</li>
              <li>Attempt to reverse engineer, decompile, or disassemble any software</li>
              <li>Remove any copyright or proprietary notations</li>
              <li>Transfer the materials to another person or "mirror" the materials on any server</li>
            </ul>
          </section>

          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-foreground">Disclaimer</h2>
            <p className="text-[--color-neutral-700]">
              The materials on ShoutCast AI Media's website are provided on an 'as is' basis. ShoutCast AI Media makes no warranties, expressed or implied, and hereby disclaims and negates all other warranties including, without limitation, implied warranties or conditions of merchantability, fitness for a particular purpose, or non-infringement of intellectual property or other violation of rights.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-foreground">Limitations</h2>
            <p className="text-[--color-neutral-700]">
              In no event shall ShoutCast AI Media or its suppliers be liable for any damages (including, without limitation, damages for loss of data or profit, or due to business interruption) arising out of the use or inability to use the materials on ShoutCast AI Media's website.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-foreground">Accuracy of Materials</h2>
            <p className="text-[--color-neutral-700]">
              The materials appearing on ShoutCast AI Media's website could include technical, typographical, or photographic errors. ShoutCast AI Media does not warrant that any of the materials on its website are accurate, complete, or current. ShoutCast AI Media may make changes to the materials contained on its website at any time without notice.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-foreground">Contact Information</h2>
            <p className="text-[--color-neutral-700]">
              If you have any questions about these Terms of Service, please contact us at{' '}
              <a href="mailto:legal@shoutcast.ai" className="text-[--color-primary] hover:underline">
                legal@shoutcast.ai
              </a>.
            </p>
          </section>
        </article>
      </div>
    </div>
  )
}
