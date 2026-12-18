import { MessageSquare, Trash2 } from 'lucide-react';
import { AuthGate } from '../components/AuthGate.tsx';
import { NutriAiPanel } from '../components/NutriAiPanel.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useChat } from '../context/ChatContext.tsx';

export function NutritionistPage() {
  const { user } = useAuth();
  const {
    sessions,
    activeSessionId,
    selectSession,
    removeSession,
    startNewConversation,
  } = useChat();

  if (!user) {
    return <AuthGate featureTitle="AI Nutritionist (NUTRI AI)" />;
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#14261C]">
          AI Nutritionist — NUTRI AI
        </h1>
        <p className="text-sm text-[#4D5E53]">
          Conversational nutrition assistant supporting English and Hindi with multi-turn context and saved conversation history.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:h-[660px]">
        {/* Session History Sidebar */}
        <div className="lg:col-span-4 bg-white border border-[#E4E6DF] rounded-xl p-4 flex flex-col gap-3 max-h-[260px] lg:max-h-none overflow-hidden">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#14261C]">Conversation History</h2>
            <button
              type="button"
              onClick={startNewConversation}
              className="text-xs font-medium text-[#1B6B46] hover:underline"
            >
              + New Chat
            </button>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 pr-1">
            {sessions.length === 0 ? (
              <div className="text-xs text-[#4D5E53] bg-[#FAFBF9] rounded-lg p-4">
                Start a conversation on the right to save your nutrition consultations here.
              </div>
            ) : (
              sessions.map((s) => (
                <div
                  key={s.id}
                  className={`p-3 rounded-lg border flex items-start justify-between gap-2 transition-colors ${
                    activeSessionId === s.id
                      ? 'border-[#1B6B46] bg-[#1B6B46]/5'
                      : 'border-[#E4E6DF] hover:bg-[#FAFBF9]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => void selectSession(s.id)}
                    className="text-left min-w-0 flex-1 space-y-0.5"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#14261C]">
                      <MessageSquare className="w-3.5 h-3.5 text-[#1B6B46] shrink-0" />
                      <span className="truncate">{s.title}</span>
                    </div>
                    <div className="text-[11px] text-[#4D5E53] truncate">
                      {s.language === 'hi' ? 'Hindi' : 'English'} · {s.lastMessagePreview || 'Active thread'}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeSession(s.id)}
                    className="p-1 text-[#4D5E53] hover:text-[#B91C1C]"
                    aria-label="Delete session"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Main Chat Workspace */}
        <div className="lg:col-span-8 border border-[#E4E6DF] rounded-xl overflow-hidden bg-white">
          <NutriAiPanel />
        </div>
      </div>
    </div>
  );
}
