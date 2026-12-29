import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Mic, MapPin, Bell, Volume2, Sprout, ArrowRight, ArrowLeft,
  CloudSun, TrendingUp, Leaf, Landmark,
} from 'lucide-react';
import { useApp, LANGUAGES, type LanguageCode } from '@/context/AppContext';
import { requestNotificationPermission } from '@/services/notificationService';
import { BackdropScene } from '@/components/ui/PageBackdrop';

export function OnboardingPage() {
  const navigate = useNavigate();
  const { language, setLanguage, setHasOnboarded, detectLocation } = useApp();
  const [step, setStep] = useState(1);
  const [isProcessingPermissions, setIsProcessingPermissions] = useState(false);

  const handleLanguageSelect = (code: LanguageCode) => {
    setLanguage(code);
  };

  const finishOnboarding = () => {
    setHasOnboarded(true);
    navigate('/dashboard');
  };

  const handlePermissions = async () => {
    setIsProcessingPermissions(true);
    try {
      await requestNotificationPermission();
      await detectLocation();
    } finally {
      setIsProcessingPermissions(false);
      setStep(3);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#1c2b1f]">
      {/* Cinematic farming photography behind the onboarding flow. */}
      <BackdropScene variant="blue-sky-field" veil={0.08} />
      <div className="absolute inset-0 bg-white/40" aria-hidden="true" />

      <div className="relative z-10 max-w-xl mx-auto px-6 py-8">
        {/* Three-step progress: language, permissions, and the optional quick tour. */}
        <div className="flex items-center gap-2 mb-8" aria-label={`Step ${step} of 3`}>
          {[1, 2, 3].map((s) => (
            <div
              key={s}
              className={`h-1.5 rounded-full flex-1 transition-all ${s <= step ? 'bg-green-700' : 'bg-stone-200'}`}
            />
          ))}
        </div>

        {/* Step 1: Language */}
        {step === 1 && (
          <div className="animate-fade-in">
            <div className="text-center mb-6">
              <div className="w-16 h-16 rounded-2xl bg-green-700 flex items-center justify-center mx-auto mb-4">
                <Sprout className="w-10 h-10 text-white" />
              </div>
              <h1 className="text-2xl font-bold text-stone-800">SmartFarm AI</h1>
              <p className="text-stone-600 mt-1">Helping Indian farmers make better decisions.</p>
            </div>

            <h2 className="text-lg font-semibold text-stone-800 mb-4">Choose Your Language</h2>
            <div className="space-y-2">
              {LANGUAGES.map((lang) => (
                <button
                  key={lang.code}
                  onClick={() => handleLanguageSelect(lang.code)}
                  className={`w-full flex items-center justify-between p-4 rounded-xl border-2 transition-all touch-target ${
                    language === lang.code
                      ? 'border-green-600 bg-green-50'
                      : 'border-stone-200 bg-white hover:border-stone-300'
                  }`}
                >
                  <span className="font-medium text-stone-800">{lang.nativeName}</span>
                  <span className="text-sm text-stone-500">{lang.name}</span>
                </button>
              ))}
            </div>
            <button
              onClick={() => setStep(2)}
              className="btn btn-primary touch-target w-full mt-6 text-base"
            >
              Continue <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        )}

        {/* Step 2: Permissions */}
        {step === 2 && (
          <div className="animate-fade-in">
            <h2 className="text-lg font-semibold text-stone-800 mb-2">Permissions</h2>
            <p className="text-stone-600 text-sm mb-6">
              SmartFarm AI works best with these permissions. You can change them anytime in Settings.
            </p>

            <div className="space-y-3 mb-6">
              <PermissionItem icon={<MapPin />} title="Location" description="For weather, market prices, and local schemes" />
              <PermissionItem icon={<Mic />} title="Microphone" description="To talk to SmartFarm AI with your voice" />
              <PermissionItem icon={<Bell />} title="Notifications" description="To receive important weather and safety alerts" />
              <PermissionItem icon={<Volume2 />} title="Alert Sound" description="To hear important alerts" />
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="btn btn-secondary touch-target flex-shrink-0"
                aria-label="Back to language selection"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => void handlePermissions()}
                disabled={isProcessingPermissions}
                className="btn btn-primary touch-target flex-1 text-base disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isProcessingPermissions ? 'Processing…' : 'Allow & Continue'} <ArrowRight className="w-5 h-5" />
              </button>
            </div>
            <button
              onClick={() => setStep(3)}
              className="w-full text-center text-stone-500 text-sm mt-4 hover:text-stone-700"
            >
              Skip permissions for now
            </button>
          </div>
        )}

        {/* Step 3: Optional first-time product tour. This is an explanation,
            not a feature-choice screen; every path continues to the dashboard. */}
        {step === 3 && (
          <div className="animate-fade-in">
            <div className="text-center mb-6">
              <div className="w-14 h-14 rounded-2xl bg-green-700 flex items-center justify-center mx-auto mb-4 shadow-lg">
                <Sprout className="w-8 h-8 text-white" />
              </div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-green-800 mb-2">Your quick tour</p>
              <h1 className="text-2xl sm:text-3xl font-bold text-stone-900">Your farm support, all in one place</h1>
              <p className="text-stone-700 text-sm sm:text-base mt-2 max-w-lg mx-auto">
                SmartFarm AI brings useful farming information and tools together. Here are the main ways to get started.
              </p>
            </div>

            <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#123d28] via-[#166534] to-[#0f766e] p-5 sm:p-6 text-white shadow-xl mb-4">
              <div className="absolute -right-8 -top-10 h-40 w-40 rounded-full bg-lime-300/10 blur-2xl" aria-hidden="true" />
              <div className="relative flex items-center gap-4">
                <div className="h-14 w-14 shrink-0 rounded-2xl border border-white/20 bg-white/10 flex items-center justify-center">
                  <Mic className="h-7 w-7 text-lime-200" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-lime-200">Start here</p>
                  <h2 className="font-display text-xl sm:text-2xl font-bold mt-0.5">Talk to SmartFarm AI</h2>
                  <p className="text-sm text-white/80 mt-1">
                    Ask farming questions by voice or text in your preferred language.
                  </p>
                </div>
              </div>
            </section>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <TourFeature
                icon={<CloudSun className="w-5 h-5" />}
                title="Weather & Safety"
                description="Check local weather information and important alerts."
                accent="blue"
              />
              <TourFeature
                icon={<TrendingUp className="w-5 h-5" />}
                title="Market Prices"
                description="Explore crop prices and available mandi information."
                accent="amber"
              />
              <TourFeature
                icon={<Leaf className="w-5 h-5" />}
                title="Crop Guidance"
                description="Find crop recommendations, crop-health tools and monitoring."
                accent="green"
              />
              <TourFeature
                icon={<Landmark className="w-5 h-5" />}
                title="Support & Services"
                description="Explore schemes, soil-testing resources and farmer support."
                accent="violet"
              />
            </div>

            <p className="text-xs leading-relaxed text-stone-600 mt-4 text-center">
              Some information depends on your location and live data availability. Confirm important crop decisions with your local agriculture expert.
            </p>

            <div className="flex flex-col-reverse sm:flex-row gap-3 mt-6">
              <button
                type="button"
                onClick={finishOnboarding}
                className="w-full sm:w-auto sm:flex-1 rounded-xl border border-stone-300 bg-white/80 px-4 py-3 text-sm font-semibold text-stone-700 hover:bg-white transition-colors"
              >
                Skip tour
              </button>
              <button
                type="button"
                onClick={finishOnboarding}
                className="btn btn-primary touch-target w-full sm:flex-[1.4] text-base"
              >
                Go to Dashboard <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function TourFeature({
  icon,
  title,
  description,
  accent,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  accent: 'blue' | 'amber' | 'green' | 'violet';
}) {
  const accentClasses = {
    blue: 'bg-sky-100 text-sky-800 border-sky-200',
    amber: 'bg-amber-100 text-amber-800 border-amber-200',
    green: 'bg-green-100 text-green-800 border-green-200',
    violet: 'bg-violet-100 text-violet-800 border-violet-200',
  }[accent];

  return (
    <div className="flex items-start gap-3 rounded-2xl border border-stone-200 bg-white/90 p-4 shadow-sm">
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${accentClasses}`}>
        {icon}
      </span>
      <div className="min-w-0">
        <h3 className="font-semibold text-stone-900">{title}</h3>
        <p className="text-sm leading-relaxed text-stone-600 mt-1">{description}</p>
      </div>
    </div>
  );
}

function PermissionItem({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) {
  return (
    <div className="flex items-center gap-3 p-3 rounded-xl bg-white border border-stone-200">
      <div className="w-10 h-10 rounded-lg bg-stone-100 flex items-center justify-center text-stone-600 flex-shrink-0">
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <h3 className="font-medium text-stone-800 text-sm">{title}</h3>
        <p className="text-xs text-stone-500">{description}</p>
      </div>
    </div>
  );
}
