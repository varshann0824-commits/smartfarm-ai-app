import { NavLink, useLocation } from 'react-router-dom';
import { CloudSun, Mic, MoreHorizontal, TrendingUp } from 'lucide-react';
import { useApp } from '@/context/AppContext';

const MORE_ROUTES = [
  '/more', '/profit', '/schemes', '/support', '/soil', '/settings',
  '/farm-tasks', '/history', '/notifications', '/profile',
  '/crop-recommendation', '/sell-crop', '/crop-health', '/safety',
  '/feedback', '/about-smartfarm-ai', '/how-to-use', '/why-smartfarm-ai', '/faqs',
];

export function BottomNav() {
  const { t } = useApp();
  const location = useLocation();

  const hiddenRoutes = ['/', '/auth', '/onboarding', '/farmer-details'];
  if (hiddenRoutes.includes(location.pathname) || location.pathname.startsWith('/dev/')) return null;

  const items = [
    { to: '/talk', icon: Mic, label: 'Talk', featured: true },
    { to: '/market', icon: TrendingUp, label: t('market') },
    { to: '/weather', icon: CloudSun, label: t('weather') },
    { to: '/more', icon: MoreHorizontal, label: t('more') },
  ];

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-30 border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_18px_rgba(18,23,20,0.06)] backdrop-blur md:hidden"
      aria-label="Mobile navigation"
    >
      <div className="mx-auto flex h-[64px] max-w-lg items-center justify-around px-3">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            aria-label={item.label}
            className={({ isActive }) => {
              const active = item.to === '/more'
                ? MORE_ROUTES.includes(location.pathname)
                : isActive;
              return `group relative flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 text-xs transition-[color,transform] duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 ${
                active ? 'font-semibold text-green-900' : 'font-medium text-stone-500 hover:text-stone-800'
              }`;
            }}
          >
            {({ isActive }) => {
              const active = item.to === '/more'
                ? MORE_ROUTES.includes(location.pathname)
                : isActive;
              return (
                <>
                  <span className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors duration-150 ${
                    active
                      ? 'bg-green-700 text-white shadow-sm'
                      : item.featured ? 'bg-green-50 text-green-800' : 'text-current group-hover:bg-stone-100'
                  }`}>
                    <item.icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  </span>
                  <span className="max-w-full truncate">{item.label}</span>
                  {active && <span className="absolute top-0 h-0.5 w-6 rounded-full bg-green-700" aria-hidden="true" />}
                </>
              );
            }}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
