import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { BarChart3, CloudSun, ClipboardList, History, Leaf, Mic, MessageSquareText, Settings, ShieldAlert, ShoppingBasket, Sprout, UserRound, Landmark, FlaskConical, Building, Wallet, Bell, CircleHelp, BookOpen, Info } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useApp } from '@/context/AppContext';

type NavItem = { to: string; label: string; icon: LucideIcon };
type Section = { title: string; items: NavItem[] };

export function DesktopSidebar() {
  const [hovered, setHovered] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const expanded = hovered || focusWithin;
  const { t } = useApp();
  const { pathname } = useLocation();
  if (['/', '/auth', '/onboarding', '/farmer-details'].includes(pathname) || pathname.startsWith('/dev/')) return null;

  const sections: Section[] = [
    { title: 'Assistant', items: [{ to: '/talk', label: t('talkToAI'), icon: Mic }] },
    { title: 'Insights', items: [
      { to: '/weather', label: t('weather'), icon: CloudSun },
      { to: '/market', label: t('marketPrice'), icon: BarChart3 },
      { to: '/safety', label: t('safety'), icon: ShieldAlert },
    ] },
    { title: 'Farm', items: [
      { to: '/crop-health', label: t('cropHealth'), icon: Leaf },
      { to: '/crop-recommendation', label: 'Crop Guidance', icon: Sprout },
      { to: '/farm-tasks', label: 'Farm Tasks', icon: ClipboardList },
      { to: '/sell-crop', label: t('sellCrop'), icon: ShoppingBasket },
    ] },
    { title: 'More', items: [
      { to: '/schemes', label: t('schemes'), icon: Landmark },
      { to: '/soil', label: t('soilTest'), icon: FlaskConical },
      { to: '/support', label: t('getHelp'), icon: Building },
      { to: '/profit', label: t('profit'), icon: Wallet },
      { to: '/history', label: 'Analysis History', icon: History },
      { to: '/notifications', label: 'Notifications', icon: Bell },
      { to: '/about-smartfarm-ai', label: 'About SmartFarm AI', icon: Info },
      { to: '/how-to-use', label: 'How to Use', icon: BookOpen },
      { to: '/faqs', label: 'FAQs', icon: CircleHelp },
    ] },
    { title: 'Account & Support', items: [
      { to: '/profile', label: 'Profile', icon: UserRound },
      { to: '/settings', label: t('settings'), icon: Settings },
      { to: '/feedback', label: 'Feedback', icon: MessageSquareText },
    ] },
  ];

  return (
    <aside
      className={`fixed inset-y-0 left-0 z-[60] hidden flex-col border-r border-stone-200 bg-white text-stone-700 shadow-sm transition-[width] duration-200 motion-reduce:transition-none md:flex ${expanded ? 'w-[232px] shadow-lg' : 'w-[68px]'}`}
      aria-label="Main navigation"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocusWithin(true)}
      onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocusWithin(false); }}
    >
      <nav className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2 py-2 [scrollbar-width:thin]" aria-label="Application sections">
        {sections.map((section) => (
          <div key={section.title} className="flex min-h-0 flex-1 flex-col justify-evenly">
            {expanded && <p className="px-2 pb-0 pt-1 text-[10px] font-semibold uppercase tracking-wider text-stone-500">{section.title}</p>}
            {section.items.map((item) => (
              <NavLink key={item.to} to={item.to} title={!expanded ? item.label : undefined} aria-label={item.label}
                className={({ isActive }) => `flex min-h-[26px] flex-1 items-center rounded-lg text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 ${expanded ? 'gap-2.5 px-2' : 'justify-center'} ${isActive ? 'bg-green-100 font-semibold text-green-900' : 'text-stone-600 hover:bg-stone-100 hover:text-green-900'}`}
              >
                <item.icon className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
                {expanded && <span className="truncate">{item.label}</span>}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
    </aside>
  );
}
