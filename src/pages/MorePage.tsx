import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, CircleHelp, Info, Lightbulb, Sprout, HeartPulse, ScanEye, FlaskConical, ListChecks, ShoppingBasket, Calculator, Landmark, ShieldAlert, MapPin, History, MessageSquare, UserRound, Settings } from 'lucide-react';
import { PageWrapper } from '@/components/PageWrapper';

const groups = [
  { title: 'Farming tools', links: [
    { to: '/crop-recommendation', title: 'Crop Recommendation', icon: Sprout },
    { to: '/crop-health', title: 'Crop Health', icon: HeartPulse },
    { to: '/crop-monitoring', title: 'Crop Monitoring', icon: ScanEye },
    { to: '/soil', title: 'Soil Testing', icon: FlaskConical },
    { to: '/farm-tasks', title: 'Farm Tasks', icon: ListChecks },
  ] },
  { title: 'Farm business', links: [
    { to: '/sell-crop', title: 'Sell Crop', icon: ShoppingBasket },
    { to: '/profit', title: 'Profit Calculator', icon: Calculator },
    { to: '/schemes', title: 'Government Schemes', icon: Landmark },
  ] },
  { title: 'Safety & support', links: [
    { to: '/safety', title: 'Safety Alerts', icon: ShieldAlert },
    { to: '/support', title: 'Support Centers', icon: MapPin },
    { to: '/history', title: 'Analysis History', icon: History },
    { to: '/notifications', title: 'Notifications', icon: Info },
    { to: '/feedback', title: 'Feedback', icon: MessageSquare },
  ] },
  { title: 'Account & help', links: [
    { to: '/profile', title: 'Profile', icon: UserRound },
    { to: '/settings', title: 'Settings', icon: Settings },
    { to: '/how-to-use', title: 'How to Use SmartFarm AI', icon: BookOpen },
    { to: '/why-smartfarm-ai', title: 'Why Use SmartFarm AI?', icon: Lightbulb },
    { to: '/about-smartfarm-ai', title: 'About SmartFarm AI', icon: Info },
    { to: '/faqs', title: 'Frequently Asked Questions', icon: CircleHelp },
  ] },
];

export function MorePage() {
  return (
    <PageWrapper title="More">
      <div className="space-y-6 pb-4">
        {groups.map(({ title, links }) => (
          <section key={title} aria-label={title}>
            <h2 className="mb-3 text-lg font-semibold text-stone-900">{title}</h2>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {links.map(({ to, title: label, icon: Icon }) => (
                <Link key={to} to={to} className="group flex min-h-[64px] items-center gap-3 rounded-xl border border-stone-200 bg-white p-3 shadow-sm transition-colors hover:border-green-300 hover:bg-green-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-green-50 text-green-800">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1 font-medium text-stone-900">{label}</span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-stone-400" aria-hidden="true" />
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </PageWrapper>
  );
}
