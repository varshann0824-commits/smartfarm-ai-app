import { useEffect } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Sprout, ArrowRight, Mic } from 'lucide-react';
import { useApp } from '@/context/AppContext';

export function WelcomePage() {
  const navigate = useNavigate();
  const { hasOnboarded, setHasOnboarded, t } = useApp();
  const reduce = useReducedMotion();

  useEffect(() => {
    if (hasOnboarded) {
      navigate('/talk');
    }
  }, [hasOnboarded, navigate]);

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#102b20]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 80% 0%, rgba(132,204,22,0.14), transparent 38%), linear-gradient(145deg, #102b20 0%, #164e35 60%, #0f3d39 100%)',
        }}
      />

      <div className="relative z-10 min-h-screen flex flex-col items-center justify-center px-6">
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 22, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-md"
        >
          {/* Brand mark */}
          <div className="mx-auto w-20 h-20 rounded-3xl bg-gradient-to-br from-green-700 to-green-900 flex items-center justify-center shadow-[0_18px_44px_-12px_rgba(18,23,20,0.55),0_0_0_1px_rgba(255,255,255,0.25)] ring-2 ring-white/30">
            <Sprout className="w-12 h-12 text-white" />
          </div>

          <h1 className="text-center text-4xl sm:text-5xl font-extrabold tracking-tight text-white mt-6 drop-shadow-[0_3px_16px_rgba(0,0,0,0.4)]">
            <span className="inline-block bg-clip-text text-transparent bg-gradient-to-r from-amber-200 via-lime-200 to-emerald-300">SMARTFARM AI</span>
          </h1>
          <p className="text-center text-lg text-white/90 mt-2 tracking-wide drop-shadow-[0_2px_10px_rgba(0,0,0,0.4)]">
            AI for a stronger Indian agriculture
          </p>
          <p className="text-center text-sm text-white/60 mt-4 max-w-sm drop-shadow-[0_2px_8px_rgba(0,0,0,0.35)]">
            {t('tagline')}
          </p>

          {/* Action buttons */}
          <div className="flex flex-col gap-3 mt-9">
            <motion.button
              onClick={() => navigate('/onboarding')}
              whileTap={{ scale: 0.97 }}
              className="btn btn-primary touch-target w-full text-base !py-3.5 rounded-2xl bg-gradient-to-r from-green-700 to-teal-700 hover:from-green-800 hover:to-teal-800 shadow-[0_14px_30px_-10px_rgba(16,85,50,0.55)]"
            >
              Get Started <ArrowRight className="w-5 h-5" />
            </motion.button>
            <motion.button
              onClick={() => {
                setHasOnboarded(true);
                navigate('/dashboard');
              }}
              whileTap={{ scale: 0.97 }}
              className="touch-target w-full rounded-2xl border-2 border-white/45 bg-white/15 backdrop-blur-sm text-white font-semibold py-3.5 hover:bg-white/25 transition-colors"
            >
              <Mic className="w-5 h-5 mr-2 inline-block" /> Continue to SmartFarm AI
            </motion.button>
          </div>
        </motion.div>

        {/* Subtle scroll / enticement */}
        <p className="text-[11px] text-white/45 mt-8 tracking-wide">
          Ask. Explore. Make informed farming decisions.
        </p>
      </div>
    </div>
  );
}
