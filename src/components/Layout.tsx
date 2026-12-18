import { useState, type ReactNode } from 'react';
import {
  Activity,
  ArrowLeft,
  BookOpen,
  CalendarDays,
  Camera,
  ChevronRight,
  ClipboardList,
  GitCompare,
  Home,
  LogIn,
  LogOut,
  Menu,
  MessageSquareHeart,
  ScanLine,
  Search,
  Sparkles,
  UserCircle,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useChat } from '../context/ChatContext.tsx';
import { ROUTE_META, useNavigation } from '../context/NavigationContext.tsx';
import type { RouteId } from '../types/nutrition.ts';
import { BrandLogo } from './BrandLogo.tsx';

interface NavGroup {
  heading: string;
  items: Array<{ id: RouteId; label: string; icon: typeof Home }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    heading: 'Overview',
    items: [{ id: 'home', label: 'Home Dashboard', icon: Home }],
  },
  {
    heading: 'Food Intelligence',
    items: [
      { id: 'analyzer', label: 'Food Analyzer', icon: Search },
      { id: 'image-scanner', label: 'Food Image Scanner', icon: Camera },
      { id: 'label-scanner', label: 'Label Scanner', icon: ScanLine },
      { id: 'alternatives', label: 'Healthy Alternatives', icon: Sparkles },
      { id: 'comparison', label: 'Food Comparison', icon: GitCompare },
    ],
  },
  {
    heading: 'Planning & Tracking',
    items: [
      { id: 'nutritionist', label: 'AI Nutritionist', icon: MessageSquareHeart },
      { id: 'meal-planner', label: 'Meal Planner', icon: CalendarDays },
      { id: 'tracker', label: 'Daily Tracker', icon: ClipboardList },
      { id: 'recipes', label: 'AI Recipes', icon: BookOpen },
    ],
  },
  {
    heading: 'Wellness & Account',
    items: [
      { id: 'wellness', label: 'Health Dashboard', icon: Activity },
      { id: 'profile', label: 'User Profile', icon: UserCircle },
    ],
  },
];

export function Layout({ children }: { children: ReactNode }) {
  const { user, profile, signInWithGoogle, logout, signingIn } = useAuth();
  const {
    currentRoute,
    canGoBack,
    navigate,
    goBack,
    pendingRouteConfirm,
    confirmDiscardNavigation,
    cancelDiscardNavigation,
  } = useNavigation();
  const { isDrawerOpen, toggleDrawer } = useChat();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const meta = ROUTE_META[currentRoute];

  const handleNavClick = (id: RouteId) => {
    setMobileMenuOpen(false);
    navigate(id);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFBF9] text-[#14261C]">
      {/* Sticky 3-Zone Top Header */}
      <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-sm border-b border-[#E4E6DF] px-4 lg:px-6 flex items-center justify-between gap-4">
        {/* Zone 1: Menu + Working Back Button + Brand */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden p-2 rounded-lg text-[#14261C] hover:bg-[#F4F3EC] transition-colors"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={goBack}
            disabled={!canGoBack}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#E4E6DF] text-[#14261C] hover:bg-[#F4F3EC] disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
            title={canGoBack ? 'Return to previous page' : 'No previous page in history'}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('home')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#1B6B46] rounded-md"
          >
            <BrandLogo size={28} />
            <span className="font-display text-lg font-bold tracking-tight text-[#14261C]">
              NutriLife AI
            </span>
          </button>
        </div>

        {/* Zone 2: Concise Quick Links (Desktop) */}
        <nav className="hidden xl:flex items-center gap-6 text-sm font-medium text-[#4D5E53]">
          {(['home', 'analyzer', 'image-scanner', 'meal-planner', 'comparison'] as RouteId[]).map(
            (id) => (
              <button
                key={id}
                type="button"
                onClick={() => handleNavClick(id)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  currentRoute === id
                    ? 'text-[#1B6B46] border-[#1B6B46]'
                    : 'border-transparent hover:text-[#14261C]'
                }`}
              >
                {ROUTE_META[id].label.replace(' Dashboard', '').replace('Personalized ', '')}
              </button>
            )
          )}
        </nav>

        {/* Zone 3: Primary Actions (NUTRI AI Drawer + User Account) */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={toggleDrawer}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              isDrawerOpen
                ? 'bg-[#145335] text-white'
                : 'bg-[#1B6B46] text-white hover:bg-[#145335]'
            }`}
          >
            <MessageSquareHeart className="w-4 h-4" />
            <span>NUTRI AI</span>
          </button>

          {user ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleNavClick('profile')}
                className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E4E6DF] bg-[#FAFBF9] hover:bg-[#F4F3EC] transition-colors whitespace-nowrap shrink-0"
              >
                <UserCircle className="w-4 h-4 text-[#1B6B46]" />
                <span className="max-w-[120px] truncate">
                  {profile?.name || user.displayName || 'Profile'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => void logout()}
                className="p-2 rounded-lg border border-[#E4E6DF] text-[#4D5E53] hover:text-[#14261C] hover:bg-[#F4F3EC] transition-colors"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={signingIn}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E4E6DF] bg-white hover:bg-[#F4F3EC] text-[#14261C] transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5 text-[#1B6B46]" />
              <span>{signingIn ? 'Signing in...' : 'Sign In'}</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Workspace Grid: Sidebar + Content */}
      <div className="flex-1 flex">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-[#F4F3EC]/60 border-r border-[#E4E6DF] p-4 space-y-6">
          {NAV_GROUPS.map((group) => (
            <div key={group.heading} className="space-y-1.5">
              <div className="px-3 text-xs font-semibold text-[#4D5E53]">
                {group.heading}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = currentRoute === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavClick(item.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#1B6B46] text-white'
                          : 'text-[#14261C]/85 hover:bg-[#E9EBE3] hover:text-[#14261C]'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-[#1B6B46]'}`} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </aside>

        {/* Mobile Drawer Sidebar */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-40 lg:hidden flex">
            <div
              className="fixed inset-0 bg-[#14261C]/35 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative w-72 max-w-[85vw] bg-[#FAFBF9] border-r border-[#E4E6DF] h-full overflow-y-auto p-4 space-y-5 z-50">
              <div className="flex items-center justify-between pb-2 border-b border-[#E4E6DF]">
                <div className="flex items-center gap-2">
                  <BrandLogo size={24} />
                  <span className="font-display font-bold text-[#14261C]">NutriLife AI</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-[#F4F3EC]"
                  aria-label="Close navigation menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {NAV_GROUPS.map((group) => (
                <div key={group.heading} className="space-y-1">
                  <div className="px-3 text-xs font-semibold text-[#4D5E53]">
                    {group.heading}
                  </div>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = currentRoute === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNavClick(item.id)}
                        className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors ${
                          active
                            ? 'bg-[#1B6B46] text-white'
                            : 'text-[#14261C] hover:bg-[#F4F3EC]'
                        }`}
                      >
                        <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-[#1B6B46]'}`} />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </aside>
          </div>
        )}

        {/* Content Viewport */}
        <div className="flex-1 flex flex-col min-w-0">
          <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
            {/* Breadcrumb bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#E4E6DF]">
              <div className="flex items-center gap-1.5 text-xs text-[#4D5E53]">
                <button
                  type="button"
                  onClick={() => handleNavClick('home')}
                  className="hover:text-[#14261C] transition-colors"
                >
                  Home
                </button>
                {currentRoute !== 'home' && (
                  <>
                    <ChevronRight className="w-3.5 h-3.5" />
                    <span>{meta.section}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                    <span className="font-medium text-[#14261C]">{meta.label}</span>
                  </>
                )}
              </div>
              <div className="text-xs text-[#4D5E53]">
                {user ? `Signed in as ${user.email}` : 'Guest preview'}
              </div>
            </div>

            {children}
          </main>

          {/* Clean Footer */}
          <footer className="border-t border-[#E4E6DF] bg-[#F4F3EC]/50 px-6 py-6 mt-12">
            <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs text-[#4D5E53]">
              <div className="space-y-1">
                <div className="font-display font-semibold text-sm text-[#14261C]">
                  NutriLife AI
                </div>
                <p>
                  Educational nutrition insights powered by Gemini AI and verified composition references. Not a substitute for medical diagnosis.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                {(
                  [
                    'home',
                    'analyzer',
                    'image-scanner',
                    'label-scanner',
                    'meal-planner',
                    'tracker',
                    'nutritionist',
                    'profile',
                  ] as RouteId[]
                ).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleNavClick(id)}
                    className="hover:text-[#14261C] transition-colors whitespace-nowrap"
                  >
                    {ROUTE_META[id].label}
                  </button>
                ))}
              </div>
            </div>
          </footer>
        </div>
      </div>

      {/* Unsaved Changes Confirmation Modal */}
      {pendingRouteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#14261C]/40 backdrop-blur-xs">
          <div className="max-w-md w-full bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-4">
            <h3 className="text-lg font-semibold text-[#14261C]">Discard unsaved changes?</h3>
            <p className="text-sm text-[#4D5E53]">
              You have unsaved edits on this page. Leaving now will discard your changes.
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={cancelDiscardNavigation}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-[#E4E6DF] text-[#14261C] hover:bg-[#F4F3EC]"
              >
                Stay on Page
              </button>
              <button
                type="button"
                onClick={confirmDiscardNavigation}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-[#B91C1C] text-white hover:bg-red-800"
              >
                Discard & Leave
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
