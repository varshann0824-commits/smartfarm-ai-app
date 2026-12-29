import { Link } from 'react-router-dom';
import { Mail, MessageSquareText, Sprout } from 'lucide-react';

const CONTACT_EMAIL = 'varshann0824@gmail.com';

const learnLinks = [
  { to: '/how-to-use', label: 'How to Use SmartFarm AI' },
  { to: '/why-smartfarm-ai', label: 'Why Use SmartFarm AI?' },
  { to: '/about-smartfarm-ai', label: 'About SmartFarm AI' },
  { to: '/faqs', label: 'Frequently Asked Questions' },
];

const supportLinks = [
  { to: '/feedback', label: 'Feedback & Report an Issue' },
];

export function SiteFooter() {
  return (
    <footer className="relative z-10 border-t border-emerald-900/70 bg-[#102b20] text-white">
      <div className="mx-auto grid max-w-6xl gap-9 px-5 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-10 sm:grid-cols-2 sm:px-6 md:grid-cols-4 md:pb-10">
        <div className="sm:col-span-2 md:col-span-1">
          <Link to="/dashboard" className="inline-flex items-center gap-2 rounded-lg text-lg font-bold tracking-tight text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-300">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-green-500 to-teal-600">
              <Sprout className="h-5 w-5 text-white" aria-hidden="true" />
            </span>
            <span>SmartFarm <span className="text-lime-300">AI</span></span>
          </Link>
          <p className="mt-3 max-w-xs text-sm leading-6 text-emerald-100/75">
            A practical digital farming assistant bringing useful agricultural tools and information into one place.
          </p>
        </div>

        <div>
          <h2 className="text-sm font-bold text-lime-200">Explore</h2>
          <ul className="mt-3 space-y-2.5">
            {learnLinks.map((item) => (
              <li key={item.to}>
                <Link to={item.to} className="text-sm text-emerald-50/75 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-300">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="text-sm font-bold text-lime-200">Help & Support</h2>
          <ul className="mt-3 space-y-2.5">
            {supportLinks.map((item) => (
              <li key={item.to}>
                <Link to={item.to} className="text-sm text-emerald-50/75 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-300">
                  {item.label}
                </Link>
              </li>
            ))}
            <li>
              <a href={`mailto:${CONTACT_EMAIL}`} className="inline-flex items-center gap-2 text-sm text-emerald-50/75 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-300">
                <Mail className="h-4 w-4" aria-hidden="true" /> Email us
              </a>
            </li>
          </ul>
        </div>

        <div className="rounded-2xl border border-emerald-100/15 bg-white/[0.06] p-4 sm:col-span-2 md:col-span-1">
          <div className="flex items-center gap-2 text-sm font-bold text-lime-200">
            <MessageSquareText className="h-4 w-4" aria-hidden="true" />
            Help us improve
          </div>
          <p className="mt-2 text-sm leading-6 text-emerald-50/75">
            Found incorrect information, a bug or something confusing? Please tell us. Honest feedback helps us make SmartFarm AI better.
          </p>
          <Link to="/feedback" className="mt-3 inline-flex min-h-10 items-center rounded-xl bg-lime-300 px-3.5 py-2 text-sm font-bold text-emerald-950 transition-colors hover:bg-lime-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
            Share feedback
          </Link>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-4 text-xs text-emerald-100/55 sm:px-6 md:flex-row md:items-center md:justify-between">
          <p>© {new Date().getFullYear()} SmartFarm AI. All rights reserved.</p>
          <a href={`mailto:${CONTACT_EMAIL}`} className="hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-300">
            {CONTACT_EMAIL}
          </a>
        </div>
      </div>
    </footer>
  );
}
