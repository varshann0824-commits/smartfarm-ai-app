import { useEffect, useRef, useState } from 'react';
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
  Mic,
  ShieldAlert,
  ShoppingBasket,
  Sprout,
  Wallet,
  MessageSquareText,
  Settings,
  UserRound,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { BrandMark } from '@/components/BrandMark';

type NavItem = { to: string; label: string; icon: LucideIcon };
type Section = { title: string; items: NavItem[] };

export function DesktopSidebar() {
  const [hovered, setHovered] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const expanded = hovered || focusWithin;
  const { t } = useApp();
  const { pathname } = useLocation();
  const asideRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (asideRef.current && !asideRef.current.contains(event.target as Node)) {
        setHovered(false);
        setFocusWithin(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setHovered(false);
        setFocusWithin(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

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
      ref={asideRef}
      className={`fixed bottom-0 left-0 top-0 z-[60] hidden flex-col border-r border-emerald-950/10 bg-white/95 text-stone-700 shadow-[8px_0_28px_rgba(15,46,32,0.04)] backdrop-blur-xl transition-[width] duration-200 motion-reduce:transition-none md:flex ${expanded ? 'w-[240px] shadow-[12px_0_36px_rgba(15,46,32,0.09)]' : 'w-[68px]'}`}
      aria-label="Main navigation"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocusWithin(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setFocusWithin(false);
        }
      }}
    >
      <div className="flex h-[76px] shrink-0 items-center border-b border-stone-200/80 px-3">
        <NavLink
          to="/talk"
          aria-label="SmartFarm AI home"
          title="SmartFarm AI"
          className={`flex min-w-0 items-center rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 ${expanded ? 'gap-3 px-1' : 'justify-center w-full'}`}
        >
          <BrandMark size={42} className="rounded-xl" />
          {expanded && (
            <span className="flex min-w-0 flex-col">
              <span className="truncate font-display text-[15px] font-bold tracking-tight text-stone-900">SmartFarm <span className="text-emerald-700">AI</span></span>
              <span className="mt-0.5 truncate text-[10px] font-medium uppercase tracking-[0.12em] text-stone-400">FarmPilot workspace</span>
            </span>
          )}
        </NavLink>
      </div>

      <nav
        className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2 py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        aria-label="Application sections"
      >
        {sections.map((section) => (
          <section key={section.title} className="shrink-0 py-1.5">
            {expanded && (
              <h2 className="flex h-6 items-center px-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-stone-400">
                {section.title}
              </h2>
            )}
            <div className="space-y-1">
              {section.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => {
                    setHovered(false);
                    setFocusWithin(false);
                  }}
                  title={!expanded ? item.label : undefined}
                  aria-label={item.label}
                  className={({ isActive }) =>
                    `relative flex min-h-10 w-full items-center rounded-xl text-[13px] transition-[background-color,color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-green-700 ${expanded ? 'gap-3 px-2.5' : 'justify-center'} ${isActive ? 'bg-green-50 font-semibold text-green-950 before:absolute before:bottom-2 before:left-0 before:top-2 before:w-1 before:rounded-full before:bg-green-700' : 'text-stone-600 hover:bg-stone-50 hover:text-green-900'}`
                  }
                >
                  <item.icon className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
                  {expanded && <span className="min-w-0 truncate">{item.label}</span>}
                </NavLink>
              ))}
            </div>
          </section>
        ))}
      </nav>

      <div className="shrink-0 border-t border-stone-200/80 px-2 py-3">
        {expanded && <p className="mb-2 px-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-stone-400">Account</p>}
        <nav aria-label="Account navigation" className="space-y-1">
          {accountItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => {
                setHovered(false);
                setFocusWithin(false);
              }}
              title={!expanded ? item.label : undefined}
              aria-label={item.label}
              className={({ isActive }) =>
                `relative flex min-h-10 w-full items-center rounded-xl text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-green-700 ${expanded ? 'gap-3 px-2.5' : 'justify-center'} ${isActive ? 'bg-green-50 font-semibold text-green-950 before:absolute before:bottom-2 before:left-0 before:top-2 before:w-1 before:rounded-full before:bg-green-700' : 'text-stone-600 hover:bg-stone-50 hover:text-green-900'}`
              }
            >
              <item.icon className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
              {expanded && <span className="min-w-0 truncate">{item.label}</span>}
            </NavLink>
          ))}
        </nav>
      </div>
    </aside>
  );
}
