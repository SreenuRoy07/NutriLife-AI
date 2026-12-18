import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { streamNutriChat } from '../lib/api.ts';
import {
  addChatMessage,
  createChatSession,
  deleteChatSession,
  listChatMessages,
  listChatSessions,
  updateChatSession,
} from '../lib/firestoreService.ts';
import type { ChatMessage, ChatSession } from '../types/nutrition.ts';
import { useAuth } from './AuthContext.tsx';

export type ChatStage = 'understanding' | 'preparing' | 'streaming' | null;

export interface LocalChatMsg {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  failed?: boolean;
  errorText?: string;
  followUps?: string[];
  stopped?: boolean;
}

interface ChatContextValue {
  isDrawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  toggleDrawer: () => void;
  language: 'en' | 'hi';
  setLanguage: (lang: 'en' | 'hi') => void;
  sessions: ChatSession[];
  activeSessionId: string | null;
  messages: LocalChatMsg[];
  isStreaming: boolean;
  chatStage: ChatStage;
  isLoadingSessions: boolean;
  chatError: string | null;
  sendMessage: (text: string) => Promise<void>;
  retryLastFailed: () => Promise<void>;
  regenerateMessage: (assistantMsgId: string) => Promise<void>;
  stopGeneration: () => void;
  startNewConversation: () => void;
  clearCurrentConversation: () => Promise<void>;
  selectSession: (sessionId: string) => Promise<void>;
  removeSession: (sessionId: string) => Promise<void>;
  refreshSessions: () => Promise<void>;
}

const ChatContext = createContext<ChatContextValue | null>(null);

function formatNowTime(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatFirestoreTimestamp(ts: unknown): string {
  if (
    ts &&
    typeof ts === 'object' &&
    'toDate' in ts &&
    typeof (ts as { toDate: () => Date }).toDate === 'function'
  ) {
    return (ts as { toDate: () => Date }).toDate().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return formatNowTime();
}

function parseAssistantResponse(
  rawText: string,
  isComplete: boolean
): { displayContent: string; followUps: string[] } {
  const partialTagIndex = rawText.search(/\[FOLLOW(?:UPS)?:?/i);
  if (partialTagIndex === -1) {
    return { displayContent: rawText.trimEnd(), followUps: [] };
  }

  const cleanText = rawText.slice(0, partialTagIndex).trimEnd();
  if (!isComplete) {
    return { displayContent: cleanText, followUps: [] };
  }

  const tail = rawText.slice(partialTagIndex);
  const fullMatch = tail.match(/\[FOLLOWUPS:\s*([^\]]+)\]/i);
  const followUps = fullMatch
    ? fullMatch[1]
        .split('|')
        .map((item) => item.trim())
        .filter((item) => item.length > 0 && item.length <= 90)
        .slice(0, 3)
    : [];

  return { displayContent: cleanText, followUps };
}

export function ChatProvider({ children }: { children: ReactNode }) {
  const { user, profile } = useAuth();
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [language, setLanguage] = useState<'en' | 'hi'>('en');
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<LocalChatMsg[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [chatStage, setChatStage] = useState<ChatStage>(null);
  const [isLoadingSessions, setIsLoadingSessions] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const isSendingRef = useRef(false);
  const activeSessionRef = useRef<string | null>(null);

  useEffect(() => {
    activeSessionRef.current = activeSessionId;
  }, [activeSessionId]);

  const refreshSessions = useCallback(async () => {
    if (!user) {
      setSessions([]);
      return;
    }
    setIsLoadingSessions(true);
    try {
      const list = await listChatSessions(user.uid, 20);
      setSessions(list);
    } catch (err) {
      console.error('Failed to load chat sessions:', err);
    } finally {
      setIsLoadingSessions(false);
    }
  }, [user]);

  const stopGeneration = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    isSendingRef.current = false;
    setIsStreaming(false);
    setChatStage(null);
  }, []);

  useEffect(() => {
    stopGeneration();
    setActiveSessionId(null);
    setMessages([]);
    setChatError(null);
    if (user) {
      void refreshSessions();
    } else {
      setSessions([]);
    }
  }, [user?.uid, refreshSessions, stopGeneration]);

  const startNewConversation = useCallback(() => {
    stopGeneration();
    setActiveSessionId(null);
    setMessages([]);
    setChatError(null);
    setChatStage(null);
  }, [stopGeneration]);

  const removeSession = useCallback(
    async (sessionId: string) => {
      if (!user) return;
      await deleteChatSession(user.uid, sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      if (activeSessionRef.current === sessionId) {
        setActiveSessionId(null);
        setMessages([]);
      }
    },
    [user]
  );

  const clearCurrentConversation = useCallback(async () => {
    stopGeneration();
    const currentId = activeSessionRef.current;
    setActiveSessionId(null);
    setMessages([]);
    setChatError(null);
    setChatStage(null);
    if (user && currentId) {
      try {
        await deleteChatSession(user.uid, currentId);
        setSessions((prev) => prev.filter((s) => s.id !== currentId));
      } catch (err) {
        console.error('Failed to delete cleared conversation:', err);
      }
    }
  }, [stopGeneration, user]);

  const selectSession = useCallback(
    async (sessionId: string) => {
      if (!user) return;
      stopGeneration();
      setChatError(null);
      setActiveSessionId(sessionId);
      try {
        const rows: ChatMessage[] = await listChatMessages(user.uid, sessionId, 60);
        setMessages(
          rows.map((m) => {
            if (m.role === 'assistant') {
              const parsed = parseAssistantResponse(m.content, true);
              return {
                id: m.id,
                role: m.role,
                content: parsed.displayContent || m.content,
                timestamp: formatFirestoreTimestamp(m.createdAt),
                followUps: parsed.followUps,
              };
            }
            return {
              id: m.id,
              role: m.role,
              content: m.content,
              timestamp: formatFirestoreTimestamp(m.createdAt),
            };
          })
        );
        const found = sessions.find((s) => s.id === sessionId);
        if (found) setLanguage(found.language);
      } catch (err) {
        setChatError(err instanceof Error ? err.message : 'Unable to load chat history.');
      }
    },
    [user, sessions, stopGeneration]
  );

  const sendMessageInternal = useCallback(
    async (rawText: string, existingHistory: LocalChatMsg[]) => {
      const trimmed = rawText.trim();
      if (!trimmed || !user || isSendingRef.current) return;

      isSendingRef.current = true;
      setIsStreaming(true);
      setChatStage('understanding');
      setChatError(null);

      const userMsgId = `u_${Date.now()}`;
      const assistantMsgId = `a_${Date.now() + 1}`;
      const nowTime = formatNowTime();

      const userMsg: LocalChatMsg = {
        id: userMsgId,
        role: 'user',
        content: trimmed,
        timestamp: nowTime,
      };

      const placeholderAssistant: LocalChatMsg = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        timestamp: nowTime,
      };

      // Immediate acknowledgement in UI before any network I/O
      setMessages([...existingHistory, userMsg, placeholderAssistant]);

      const controller = new AbortController();
      abortRef.current = controller;

      // Persist user message concurrently so Firestore latency NEVER delays Gemini streaming
      let resolvedSessionId = activeSessionRef.current;
      const persistUserTurnPromise = (async (): Promise<string | null> => {
        try {
          if (!resolvedSessionId) {
            resolvedSessionId = await createChatSession(user.uid, language, trimmed.slice(0, 70));
            setActiveSessionId(resolvedSessionId);
          }
          await addChatMessage(user.uid, resolvedSessionId, 'user', trimmed, language);
          return resolvedSessionId;
        } catch (persistErr) {
          console.error('Background chat persist error (user):', persistErr);
          return resolvedSessionId;
        }
      })();

      const userContext =
        profile && profile.personalizationEnabled
          ? `Diet: ${profile.dietaryPreference}, Goal: ${profile.fitnessGoal}, Cuisine: ${profile.preferredCuisine}, Allergies: ${profile.allergies.join(', ') || 'None'}`
          : undefined;

      // Keep clean stripped content in rolling history window (max last 8 turns)
      const historyForApi = [...existingHistory, userMsg]
        .filter((m) => !m.failed && m.content.trim().length > 0)
        .slice(-8)
        .map((m) => ({
          role: m.role,
          content: parseAssistantResponse(m.content, true).displayContent || m.content,
        }));

      let accumulated = '';
      try {
        setChatStage('preparing');
        await streamNutriChat({
          messages: historyForApi,
          language,
          userContext,
          signal: controller.signal,
          onDelta: (chunk) => {
            if (!accumulated) {
              setChatStage('streaming');
            }
            accumulated += chunk;
            const parsedLive = parseAssistantResponse(accumulated, false);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId ? { ...m, content: parsedLive.displayContent } : m
              )
            );
          },
        });

        const parsedFinal = parseAssistantResponse(accumulated, true);
        const finalReply =
          parsedFinal.displayContent ||
          (language === 'hi'
            ? 'क्षमा करें, मैं अभी उत्तर तैयार नहीं कर सकी। कृपया पुनः प्रयास करें।'
            : 'I could not generate a complete response. Please try again.');

        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content: finalReply,
                  followUps: parsedFinal.followUps,
                  timestamp: formatNowTime(),
                }
              : m
          )
        );

        const sessionId = await persistUserTurnPromise;
        if (sessionId) {
          const textToStore =
            parsedFinal.followUps.length > 0
              ? `${finalReply}\n[FOLLOWUPS: ${parsedFinal.followUps.join(' | ')}]`
              : finalReply;
          await addChatMessage(user.uid, sessionId, 'assistant', textToStore, language);
          const existingTitle =
            sessions.find((s) => s.id === sessionId)?.title || trimmed.slice(0, 70);
          await updateChatSession(user.uid, sessionId, {
            title: existingTitle,
            language,
            lastMessagePreview: finalReply.slice(0, 140),
            messageCount: existingHistory.length + 2,
          });
          await refreshSessions();
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          const partial = parseAssistantResponse(accumulated, true).displayContent;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? {
                    ...m,
                    content:
                      partial ||
                      (language === 'hi' ? 'प्रतिक्रिया रोक दी गई।' : 'Generation stopped.'),
                    stopped: true,
                    failed: false,
                  }
                : m
            )
          );
        } else {
          const message = err instanceof Error ? err.message : 'Unable to reach NUTRI AI.';
          setChatError(message);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? { ...m, content: message, failed: true, errorText: message }
                : m
            )
          );
        }
      } finally {
        abortRef.current = null;
        isSendingRef.current = false;
        setIsStreaming(false);
        setChatStage(null);
      }
    },
    [user, language, profile, sessions, refreshSessions]
  );

  const sendMessage = useCallback(
    async (text: string) => {
      await sendMessageInternal(text, messages);
    },
    [sendMessageInternal, messages]
  );

  const retryLastFailed = useCallback(async () => {
    const lastUserIdx = [...messages].reverse().findIndex((m) => m.role === 'user');
    if (lastUserIdx === -1) return;
    const actualIdx = messages.length - 1 - lastUserIdx;
    const lastUserMsg = messages[actualIdx];
    const trimmedHistory = messages.slice(0, actualIdx);
    await sendMessageInternal(lastUserMsg.content, trimmedHistory);
  }, [messages, sendMessageInternal]);

  const regenerateMessage = useCallback(
    async (assistantMsgId: string) => {
      if (isStreaming) return;
      const targetIdx = messages.findIndex((m) => m.id === assistantMsgId);
      if (targetIdx <= 0) return;
      let userIdx = targetIdx - 1;
      while (userIdx >= 0 && messages[userIdx].role !== 'user') {
        userIdx -= 1;
      }
      if (userIdx < 0) return;
      const userPrompt = messages[userIdx].content;
      const trimmedHistory = messages.slice(0, userIdx);
      await sendMessageInternal(userPrompt, trimmedHistory);
    },
    [messages, isStreaming, sendMessageInternal]
  );

  return (
    <ChatContext.Provider
      value={{
        isDrawerOpen,
        openDrawer: () => setIsDrawerOpen(true),
        closeDrawer: () => setIsDrawerOpen(false),
        toggleDrawer: () => setIsDrawerOpen((o) => !o),
        language,
        setLanguage,
        sessions,
        activeSessionId,
        messages,
        isStreaming,
        chatStage,
        isLoadingSessions,
        chatError,
        sendMessage,
        retryLastFailed,
        regenerateMessage,
        stopGeneration,
        startNewConversation,
        clearCurrentConversation,
        selectSession,
        removeSession,
        refreshSessions,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
}

export function useChat(): ChatContextValue {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error('useChat must be used inside ChatProvider');
  return ctx;
}
