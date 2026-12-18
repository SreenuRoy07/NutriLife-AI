import { Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

export function AuthGate({ featureTitle }: { featureTitle: string }) {
  const { signInWithGoogle, signingIn, authError } = useAuth();

  return (
    <div className="max-w-xl mx-auto my-8 bg-white border border-[#E4E6DF] rounded-xl p-8 space-y-5">
      <div className="w-11 h-11 rounded-lg bg-[#1B6B46]/10 text-[#1B6B46] flex items-center justify-center">
        <Lock className="w-5 h-5" />
      </div>
      <div className="space-y-2">
        <h2 className="text-2xl font-semibold text-[#14261C]">
          Sign in to access {featureTitle}
        </h2>
        <p className="text-sm text-[#4D5E53] leading-relaxed">
          Your food analyses, daily calorie logs, personalized meal plans, recipes, wellness metrics, and NUTRI AI conversations are stored privately under your verified account.
        </p>
      </div>

      <div className="bg-[#F4F3EC] rounded-lg p-4 flex items-start gap-3 text-xs text-[#4D5E53]">
        <ShieldCheck className="w-4 h-4 text-[#1B6B46] shrink-0 mt-0.5" />
        <span>
          Only you can read or modify your personal nutrition data. Sign in with Google to continue.
        </span>
      </div>

      {authError && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
          {authError}
        </div>
      )}

      <button
        type="button"
        onClick={() => void signInWithGoogle()}
        disabled={signingIn}
        className="w-full sm:w-auto px-5 py-2.5 text-sm font-medium bg-[#1B6B46] text-white rounded-lg hover:bg-[#145335] disabled:opacity-60 transition-colors"
      >
        {signingIn ? 'Signing in...' : 'Continue with Google'}
      </button>
    </div>
  );
}
