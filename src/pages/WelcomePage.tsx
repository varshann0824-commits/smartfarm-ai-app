import { useEffect } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Mic } from 'lucide-react';
import { BrandMark } from '@/components/BrandMark';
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
          {/* Shared SmartFarm emblem */}
          <div className="mx-auto grid h-24 w-24 place-items-center rounded-[2rem] border border-white/20 bg-white/[0.08] shadow-[0_24px_70px_-22px_rgba(74,222,128,0.45)] ring-1 ring-white/10 backdrop-blur-sm">
            <BrandMark size={76} />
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
                navigate('/talk');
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
