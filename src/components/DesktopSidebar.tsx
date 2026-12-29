import { NavLink, useLocation } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Building,
  CircleHelp,
  CloudSun,
  ClipboardList,
  FlaskConical,
  History,
  Landmark,
  Leaf,
  MessageSquareText,
  Mic,
  Settings,
  ShieldAlert,
  ShoppingBasket,
  Sprout,
  UserRound,
  Wallet,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { BrandMark } from '@/components/BrandMark';

type NavItem = { to: string; label: string; icon: LucideIcon };
type Section = { title: string; items: NavItem[] };

function SidebarLink({ item }: { item: NavItem }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      title={item.label}
      aria-label={item.label}
      className={({ isActive }) =>
        `group relative flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-[13px] transition-[background-color,color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-green-700 active:scale-[0.99] ${
          isActive
            ? 'bg-emerald-50 font-semibold text-emerald-950 before:absolute before:bottom-2 before:left-0 before:top-2 before:w-1 before:rounded-full before:bg-emerald-700'
            : 'text-stone-600 hover:bg-stone-50 hover:text-emerald-900'
        }`
      }
    >
      <Icon className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
      <span className="min-w-0 truncate">{item.label}</span>
    </NavLink>
  );
}

export function DesktopSidebar() {
  const { t } = useApp();
  const { pathname } = useLocation();

  if (['/', '/auth', '/onboarding', '/farmer-details'].includes(pathname) || pathname.startsWith('/dev/')) {
    return null;
  }

  const sections: Section[] = [
    {
      title: 'Assistant',
      items: [{ to: '/talk', label: t('talkToAI'), icon: Mic }],
    },
    {
      title: 'Insights',
      items: [
        { to: '/weather', label: t('weather'), icon: CloudSun },
        { to: '/market', label: t('marketPrice'), icon: BarChart3 },
        { to: '/safety', label: 'Safety Alerts', icon: ShieldAlert },
      ],
    },
    {
      title: 'Farm',
      items: [
        { to: '/crop-health', label: t('cropHealth'), icon: Leaf },
        { to: '/crop-recommendation', label: 'Crop Guidance', icon: Sprout },
        { to: '/farm-tasks', label: 'Farm Tasks', icon: ClipboardList },
        { to: '/sell-crop', label: t('sellCrop'), icon: ShoppingBasket },
      ],
    },
    {
      title: 'More',
      items: [
        { to: '/schemes', label: 'Government Schemes', icon: Landmark },
        { to: '/soil', label: 'Soil Testing', icon: FlaskConical },
        { to: '/support', label: 'Farmer Support', icon: Building },
        { to: '/profit', label: 'Profit Calculator', icon: Wallet },
        { to: '/history', label: 'Analysis History', icon: History },
        { to: '/notifications', label: 'Notifications', icon: Bell },
        { to: '/more', label: 'Help & About', icon: CircleHelp },
      ],
    },
  ];

  const accountItems: NavItem[] = [
    { to: '/profile', label: 'Profile', icon: UserRound },
    { to: '/settings', label: 'Settings', icon: Settings },
    { to: '/feedback', label: 'Feedback', icon: MessageSquareText },
  ];

  return (
    <aside
      className="fixed bottom-0 left-0 top-0 z-[60] hidden w-[248px] flex-col border-r border-emerald-950/10 bg-white/95 text-stone-700 shadow-[8px_0_28px_rgba(15,46,32,0.05)] backdrop-blur-xl md:flex"
      aria-label="Main navigation"
    >
      <div className="flex h-[76px] shrink-0 items-center border-b border-stone-200/80 px-4">
        <NavLink
          to="/talk"
          aria-label="SmartFarm AI home"
          className="flex min-w-0 items-center gap-3 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700"
        >
          <BrandMark size={42} className="rounded-xl" />
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-display text-[15px] font-bold tracking-tight text-stone-900">
              SmartFarm <span className="text-emerald-700">AI</span>
            </span>
            <span className="mt-0.5 truncate text-[10px] font-medium uppercase tracking-[0.12em] text-stone-400">
              FarmPilot workspace
            </span>
          </span>
        </NavLink>
      </div>

      <nav
        className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        aria-label="Application sections"
      >
        {sections.map((section) => (
          <section key={section.title} className="shrink-0 py-1">
            <h2 className="flex h-6 items-center px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-stone-400">
              {section.title}
            </h2>
            <div className="space-y-1">
              {section.items.map((item) => <SidebarLink key={item.to} item={item} />)}
            </div>
          </section>
        ))}
      </nav>

      <div className="shrink-0 border-t border-stone-200/80 px-3 py-3">
        <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-stone-400">Account</p>
        <nav aria-label="Account navigation" className="space-y-1">
          {accountItems.map((item) => <SidebarLink key={item.to} item={item} />)}
        </nav>
      </div>
    </aside>
  );
}
