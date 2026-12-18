import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Eraser,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useChat } from '../context/ChatContext.tsx';
import { copyTextToClipboard } from '../lib/shareUtils.ts';
import { BrandLogo } from './BrandLogo.tsx';

const SUGGESTED_QUESTIONS_EN = [
  'Is eating rice every day healthy?',
  'How can I add more protein to an Indian vegetarian diet?',
  'How do I read added sugars on a packaged snack label?',
  'Suggest a balanced South Indian breakfast under 400 calories.',
];

const SUGGESTED_QUESTIONS_HI = [
  'क्या रोज़ चावल खाना स्वस्थ है?',
  'शाकाहारी भारतीय आहार में प्रोटीन कैसे बढ़ाएं?',
  'पैकेट वाले खाने के लेबल को सही तरीके से कैसे पढ़ें?',
  'शाम की हल्की भूख के लिए स्वस्थ नाश्ता सुझाएं।',
];

const QUICK_REPLIES_EN = ['Give healthy swap', 'Show calories per serving', 'High-protein option'];
const QUICK_REPLIES_HI = ['स्वस्थ विकल्प बताएं', 'एक सर्विंग की कैलोरी', 'प्रोटीन बढ़ाने का तरीका'];

export function NutriAiPanel({ compact = false }: { compact?: boolean }) {
  const { user, signInWithGoogle } = useAuth();
  const {
    language,
    setLanguage,
    messages,
    isStreaming,
    chatStage,
    chatError,
    sendMessage,
    retryLastFailed,
    regenerateMessage,
    stopGeneration,
    startNewConversation,
    clearCurrentConversation,
    sessions,
    activeSessionId,
    selectSession,
    removeSession,
  } = useChat();

  const [inputText, setInputText] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming, chatStage]);

  const handleSubmit = async (overrideText?: string) => {
    const trimmed = (overrideText ?? inputText).trim();
    if (!trimmed || isStreaming) return;
    if (!overrideText) setInputText('');
    await sendMessage(trimmed);
  };

  const handleCopy = async (id: string, text: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    }
  };

  if (!user) {
    return (
      <div className="flex flex-col items-center justify-center text-center p-6 space-y-4 h-full">
        <BrandLogo size={36} />
        <div className="space-y-1.5">
          <h3 className="text-base font-semibold text-[#14261C]">Sign in to chat with NUTRI AI</h3>
          <p className="text-xs text-[#4D5E53] max-w-xs">
            Sign in with Google to ask nutrition questions in English or Hindi and save your chat history securely.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void signInWithGoogle()}
          className="px-4 py-2 text-xs font-medium bg-[#1B6B46] text-white rounded-lg hover:bg-[#145335]"
        >
          Continue with Google
        </button>
      </div>
    );
  }

  const suggestions = language === 'hi' ? SUGGESTED_QUESTIONS_HI : SUGGESTED_QUESTIONS_EN;
  const stageLabel =
    chatStage === 'understanding'
      ? language === 'hi'
        ? 'आपका प्रश्न समझ रहा हूँ...'
        : 'Understanding your question...'
      : chatStage === 'preparing'
      ? language === 'hi'
        ? 'उत्तर तैयार कर रहा हूँ...'
        : 'Preparing your answer...'
      : language === 'hi'
      ? 'उत्तर लिखा जा रहा है...'
      : 'Writing response...';

  const lastMessage = messages[messages.length - 1];
  const showFollowUps =
    !isStreaming &&
    lastMessage?.role === 'assistant' &&
    !lastMessage.failed &&
    lastMessage.content.trim().length > 0;
  const activeFollowUps =
    showFollowUps && lastMessage.followUps && lastMessage.followUps.length > 0
      ? lastMessage.followUps
      : language === 'hi'
      ? QUICK_REPLIES_HI
      : QUICK_REPLIES_EN;

  return (
    <div className="flex flex-col h-full bg-white">
      {/* Toolbar */}
      <div className="px-4 py-3 border-b border-[#E4E6DF] bg-[#FAFBF9] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <BrandLogo size={26} />
          <div>
            <div className="text-sm font-bold text-[#14261C]">NUTRI AI</div>
            <div className="text-[11px] text-[#4D5E53]">
              {isStreaming ? stageLabel : 'Interactive Nutrition Companion'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Language Switcher */}
          <div className="flex items-center bg-[#ECEEE8] rounded-lg p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`px-2 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                language === 'en' ? 'bg-white text-[#14261C]' : 'text-[#4D5E53]'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLanguage('hi')}
              className={`px-2 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                language === 'hi' ? 'bg-white text-[#14261C]' : 'text-[#4D5E53]'
              }`}
            >
              हिन्दी
            </button>
          </div>

          {compact && (
            <button
              type="button"
              onClick={() => setShowHistory((s) => !s)}
              className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC] whitespace-nowrap"
            >
              {showHistory ? 'Back to Chat' : `History (${sessions.length})`}
            </button>
          )}

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => void clearCurrentConversation()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC] text-[#4D5E53] hover:text-[#B91C1C] whitespace-nowrap"
              title="Clear this conversation"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}

          <button
            type="button"
            onClick={startNewConversation}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC] whitespace-nowrap"
            title="Start a new conversation"
          >
            <MessageSquarePlus className="w-3.5 h-3.5 text-[#1B6B46]" />
            <span>New Chat</span>
          </button>
        </div>
      </div>

      {/* Optional Compact History View */}
      {showHistory && compact ? (
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          <div className="text-xs font-semibold text-[#4D5E53] mb-2">Previous Conversations</div>
          {sessions.length === 0 ? (
            <p className="text-xs text-[#4D5E53]">No saved conversations yet.</p>
          ) : (
            sessions.map((s) => (
              <div
                key={s.id}
                className={`p-3 rounded-lg border flex items-center justify-between gap-2 ${
                  activeSessionId === s.id
                    ? 'border-[#1B6B46] bg-[#1B6B46]/5'
                    : 'border-[#E4E6DF] hover:bg-[#FAFBF9]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    void selectSession(s.id);
                    setShowHistory(false);
                  }}
                  className="text-left min-w-0 flex-1"
                >
                  <div className="text-xs font-semibold text-[#14261C] truncate">{s.title}</div>
                  <div className="text-[11px] text-[#4D5E53] truncate">
                    {s.language.toUpperCase()} · {s.lastMessagePreview || 'Conversation'}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => void removeSession(s.id)}
                  className="p-1.5 text-[#4D5E53] hover:text-[#B91C1C]"
                  aria-label="Delete conversation"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      ) : (
        <>
          {/* Message Stream */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.length === 0 ? (
              <div className="space-y-4 py-4">
                <div className="bg-[#F4F3EC] rounded-xl p-4 text-xs text-[#14261C] leading-relaxed">
                  {language === 'hi'
                    ? 'नमस्ते! मैं NUTRI AI हूँ। आप मुझसे भोजन के पोषण, कैलोरी, स्वस्थ विकल्प, या संतुलित आहार के बारे में कोई भी प्रश्न पूछ सकते हैं।'
                    : 'Hello! I am NUTRI AI. Ask me about calories, Indian or global meals, nutrition labels, healthier swaps, or fitness nutrition—and ask natural follow-ups anytime.'}
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-medium text-[#4D5E53]">
                    {language === 'hi' ? 'सुझाए गए प्रश्न:' : 'Quick Starters:'}
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    {suggestions.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => void handleSubmit(q)}
                        className="text-left text-xs px-3.5 py-2.5 rounded-lg border border-[#E4E6DF] hover:border-[#1B6B46] hover:bg-[#FAFBF9] text-[#14261C] transition-colors"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              messages.map((msg, idx) => {
                const isLastAssistant = idx === messages.length - 1 && msg.role === 'assistant';
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.role === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-[90%] rounded-xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap transition-all ${
                        msg.role === 'user'
                          ? 'bg-[#1B6B46] text-white'
                          : msg.failed
                          ? 'bg-red-50 border border-red-200 text-red-800'
                          : 'bg-[#F4F3EC] text-[#14261C]'
                      }`}
                    >
                      {msg.content ? (
                        <>
                          {msg.content}
                          {isLastAssistant && isStreaming && (
                            <span className="inline-block w-1.5 h-3.5 bg-[#1B6B46] ml-1 align-middle animate-pulse rounded-sm" />
                          )}
                        </>
                      ) : (
                        <span className="inline-flex items-center gap-2 text-xs text-[#4D5E53]">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1B6B46]" />
                          <span>{stageLabel}</span>
                        </span>
                      )}
                    </div>

                    {/* Message metadata & quick actions */}
                    <div className="flex items-center gap-2 mt-1 px-1 text-[10px] text-[#4D5E53]">
                      <span>{msg.role === 'user' ? 'You' : 'NUTRI AI'}</span>
                      <span>·</span>
                      <span>{msg.timestamp}</span>

                      {msg.role === 'assistant' && !msg.failed && msg.content && !(isLastAssistant && isStreaming) && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleCopy(msg.id, msg.content)}
                            className="inline-flex items-center gap-1 hover:text-[#1B6B46] font-medium ml-1"
                            title="Copy response"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="w-3 h-3 text-[#1B6B46]" />
                                <span className="text-[#1B6B46]">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void regenerateMessage(msg.id)}
                            disabled={isStreaming}
                            className="inline-flex items-center gap-1 hover:text-[#1B6B46] font-medium disabled:opacity-40"
                            title="Regenerate response"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Regenerate</span>
                          </button>
                        </>
                      )}

                      {msg.failed && (
                        <button
                          type="button"
                          onClick={() => void retryLastFailed()}
                          className="inline-flex items-center gap-1 text-[#1B6B46] font-medium hover:underline"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Retry</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {/* Contextual Interactive Follow-Up Replies */}
            {showFollowUps && activeFollowUps.length > 0 && (
              <div className="pt-1 space-y-1.5">
                <div className="inline-flex items-center gap-1 text-[11px] font-medium text-[#4D5E53]">
                  <Sparkles className="w-3 h-3 text-[#1B6B46]" />
                  <span>{language === 'hi' ? 'आगे पूछें:' : 'Continue conversation:'}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeFollowUps.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => void handleSubmit(chip)}
                      className="text-left text-xs px-3 py-1.5 rounded-lg border border-[#1B6B46]/30 bg-white hover:bg-[#1B6B46] hover:text-white text-[#14261C] transition-colors"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {chatError && (
            <div className="mx-4 mb-2 px-3 py-2 rounded-lg bg-red-50 border border-red-200 flex items-center justify-between gap-2 text-xs text-red-800">
              <span className="flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{chatError}</span>
              </span>
              <button
                type="button"
                onClick={() => void retryLastFailed()}
                className="font-medium underline shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSubmit();
            }}
            className="p-3 border-t border-[#E4E6DF] bg-[#FAFBF9] flex items-center gap-2"
          >
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                language === 'hi'
                  ? 'पोषण से जुड़ा सवाल पूछें...'
                  : 'Ask a question or follow up ("what about three?")...'
              }
              disabled={isStreaming}
              className="flex-1 min-h-[40px] px-3.5 py-2 text-sm bg-white border border-[#E4E6DF] rounded-lg focus:outline-none focus:border-[#1B6B46] disabled:opacity-60"
            />
            {isStreaming ? (
              <button
                type="button"
                onClick={stopGeneration}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-medium rounded-lg bg-[#B91C1C] text-white hover:bg-red-800 whitespace-nowrap shrink-0"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!inputText.trim()}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-medium rounded-lg bg-[#1B6B46] text-white hover:bg-[#145335] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            )}
          </form>
        </>
      )}
    </div>
  );
}
