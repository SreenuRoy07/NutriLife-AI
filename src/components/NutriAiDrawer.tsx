import { X } from 'lucide-react';
import { useChat } from '../context/ChatContext.tsx';
import { NutriAiPanel } from './NutriAiPanel.tsx';

export function NutriAiDrawer() {
  const { isDrawerOpen, closeDrawer } = useChat();

  if (!isDrawerOpen) return null;

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full sm:w-[420px] bg-white border-l border-[#E4E6DF] shadow-xl flex flex-col">
      <div className="px-4 py-2.5 border-b border-[#E4E6DF] flex items-center justify-between bg-[#14261C] text-white">
        <span className="text-xs font-medium">NUTRI AI Assistant Drawer</span>
        <button
          type="button"
          onClick={closeDrawer}
          className="p-1 rounded-md hover:bg-white/10 transition-colors"
          aria-label="Close NUTRI AI drawer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 min-h-0">
        <NutriAiPanel compact />
      </div>
    </div>
  );
}
