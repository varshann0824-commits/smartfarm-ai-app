import { Link } from 'react-router-dom';
import { BookOpen, CircleHelp, Info, Lightbulb, ArrowRight } from 'lucide-react';
import { PageWrapper } from '@/components/PageWrapper';

const helpLinks = [
  { to: '/how-to-use', title: 'How to Use SmartFarm AI', description: 'Learn how to use the assistant and farming tools.', icon: BookOpen },
  { to: '/why-smartfarm-ai', title: 'Why Use SmartFarm AI?', description: 'Understand the problems this project aims to help with.', icon: Lightbulb },
  { to: '/about-smartfarm-ai', title: 'About SmartFarm AI', description: 'Learn about the project, its purpose and limitations.', icon: Info },
  { to: '/faqs', title: 'Frequently Asked Questions', description: 'Find answers about features, data and common issues.', icon: CircleHelp },
];

export function MorePage() {
  return (
    <PageWrapper title="Help & About SmartFarm AI">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {helpLinks.map(({ to, title, description, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className="group flex min-h-[132px] items-center gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm transition-colors hover:border-green-300 hover:bg-green-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-green-50 text-green-800">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-stone-900">{title}</span>
              <span className="mt-1 block text-sm leading-5 text-stone-600">{description}</span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-stone-400 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
        ))}
      </div>
    </PageWrapper>
  );
}
