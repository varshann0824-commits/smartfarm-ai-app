import { NavLink } from 'react-router-dom';
import { MessageSquareText, Settings, Sprout, UserRound } from 'lucide-react';

const actions = [
  { to: '/profile', label: 'Profile', icon: UserRound },
  { to: '/settings', label: 'Settings', icon: Settings },
  { to: '/feedback', label: 'Feedback', icon: MessageSquareText },
];

export function AccountTopBar() {
  return (
    <header className="sticky top-0 z-50 flex h-16 items-center justify-between border-b border-stone-200/80 bg-white/95 px-3 shadow-[0_1px_3px_rgba(15,23,42,0.03)] backdrop-blur sm:px-5">
      <NavLink
        to="/talk"
        className="flex min-h-12 items-center gap-3 rounded-xl pr-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700"
        aria-label="SmartFarm AI assistant"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-green-700 to-emerald-500 text-white shadow-[0_8px_20px_rgba(21,128,61,0.18)]">
          <Sprout className="h-6 w-6" aria-hidden="true" />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="font-display text-base font-bold leading-tight text-stone-900">SmartFarm AI</span>
          <span className="mt-0.5 text-xs font-medium text-stone-500">Your Farming Assistant</span>
        </span>
      </NavLink>
      <nav aria-label="Account and support" className="flex items-center gap-1.5">
        {actions.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            title={label}
            aria-label={label}
            className={({ isActive }) =>
              `flex h-9 w-9 items-center justify-center gap-2 rounded-lg border text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 sm:w-[108px] ${isActive ? 'border-green-200 bg-green-50 text-green-900' : 'border-transparent text-stone-600 hover:border-stone-200 hover:bg-stone-50 hover:text-green-900'}`
            }
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">{label}</span>
          </NavLink>
        ))}
      </nav>
    </header>
  );
}
