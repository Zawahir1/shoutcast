import Link from 'next/link'

export function Footer() {
  const currentYear = new Date().getFullYear()

  return (
    <footer className="bg-[--color-neutral-50] border-t border-border gradient">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
          {/* Brand */}
          <div>
            <h3 className="font-bold text-white mb-4">ShoutCast AI</h3>
            <p className="text-sm text-white">
              Multilingual meeting translation for global teams.
            </p>
          </div>

          {/* Links */}
          <div>
            <h4 className="font-semibold text-white text-sm mb-4">Product</h4>
            <ul className="space-y-2">
              <li>
                <Link href="/" className="text-sm text-white hover:text-[--color-primary] transition-colors">
                  Features
                </Link>
              </li>
              <li>
                <Link href="/login" className="text-sm text-white hover:text-[--color-primary] transition-colors">
                  Dashboard
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-semibold text-white text-sm mb-4">Company</h4>
            <ul className="space-y-2">
              <li>
                <a href="#" className="text-sm text-white hover:text-[--color-primary] transition-colors">
                  About
                </a>
              </li>
              <li>
                <a href="mailto:hello@shoutcast.ai" className="text-sm text-white hover:text-[--color-primary] transition-colors">
                  Contact
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-semibold text-white text-sm mb-4">Legal</h4>
            <ul className="space-y-2">
              <li>
                <Link href="/privacy" className="text-sm text-white hover:text-[--color-primary] transition-colors">
                  Privacy
                </Link>
              </li>
              <li>
                <Link href="/terms" className="text-sm text-white hover:text-[--color-primary] transition-colors">
                  Terms
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-border pt-8">
          <p className="text-center text-sm text-white">
            © {currentYear} ShoutCast AI Media. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  )
}
