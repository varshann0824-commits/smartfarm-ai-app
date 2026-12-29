import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mic, MapPin, Bell, Volume2, ArrowRight, ArrowLeft } from 'lucide-react';
import { BrandMark } from '@/components/BrandMark';
import { useApp, LANGUAGES, type LanguageCode } from '@/context/AppContext';
import { requestNotificationPermission } from '@/services/notificationService';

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
    navigate('/talk');
  };

  const handlePermissions = async () => {
    setIsProcessingPermissions(true);
    try {
      await requestNotificationPermission();
      await detectLocation();
    } finally {
      setIsProcessingPermissions(false);
      finishOnboarding();
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#1c2b1f]">
      <div className="relative z-10 max-w-xl mx-auto px-6 py-8">
        {/* Two-step setup: language and optional device permissions. */}
        <div className="flex items-center gap-2 mb-8" aria-label={`Step ${step} of 2`}>
          {[1, 2].map((s) => (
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
              <div className="mx-auto mb-4 grid h-20 w-20 place-items-center rounded-[1.65rem] bg-gradient-to-br from-emerald-50 to-teal-50 shadow-[0_14px_36px_-16px_rgba(15,118,110,0.5)] ring-1 ring-emerald-200/70">
                <BrandMark size={64} />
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
              onClick={finishOnboarding}
              className="w-full text-center text-stone-500 text-sm mt-4 hover:text-stone-700"
            >
              Skip permissions for now
            </button>
          </div>
        )}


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
