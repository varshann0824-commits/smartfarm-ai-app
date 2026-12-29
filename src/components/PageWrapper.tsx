import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useNavigate, useLocation } from 'react-router-dom';
import { ArrowLeft, Mic } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { Header } from './Header';

interface PageWrapperProps {
  title?: string;
  children: ReactNode;
  showHeader?: boolean;
  showLocation?: boolean;
  showBackButton?: boolean;
  showHomeButton?: boolean;
  fallback?: string;
}

const PAGE_TRANSITION = { duration: 0.38, ease: [0.22, 1, 0.36, 1] as const };

export function PageWrapper({
  title,
  children,
  showHeader = true,
  showLocation = true,
  showBackButton = true,
  showHomeButton = false,
  fallback = '/talk',
}: PageWrapperProps) {
  const { t } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const reduceMotion = useReducedMotion();

  const handleBack = () => {
    if (window.history.length > 1 && location.key !== 'default') {
      navigate(-1);
    } else {
      navigate(fallback);
    }
  };

  return (
    <div className="min-h-screen relative pb-nav md:pb-0">
      {showHeader && <Header showLocation={showLocation} />}
      <div className="relative z-10 max-w-6xl mx-auto px-4 py-4">
        {(showBackButton || showHomeButton) && (
          <div className="mb-3 flex items-center justify-between">
            {showBackButton ? (
              <button
                onClick={handleBack}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg pr-2 text-sm font-medium text-stone-600 transition-colors hover:text-green-800"
                aria-label={t('back')}
              >
                <ArrowLeft className="h-5 w-5" />
                <span>{t('back')}</span>
              </button>
            ) : <span />}
            {showHomeButton && (
              <button
                onClick={() => navigate('/talk')}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-green-800 transition-colors hover:bg-green-50"
                aria-label="Talk to SmartFarm AI"
              >
                <Mic className="h-4 w-4" />
                <span>Talk to AI</span>
              </button>
            )}
          </div>
        )}
        {title && <h2 className="section-title text-xl mb-4">{title}</h2>}
        {/* Page transition — subtle fade + rise on every route change */}
        <motion.div
          key={location.pathname}
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={reduceMotion ? { duration: 0 } : PAGE_TRANSITION}
        >
          {children}
        </motion.div>
      </div>
    </div>
  );
}
