import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { RouteId } from '../types/nutrition.ts';

export interface RouteMeta {
  id: RouteId;
  label: string;
  section: string;
}

export const ROUTE_META: Record<RouteId, RouteMeta> = {
  home: { id: 'home', label: 'Home Dashboard', section: 'Overview' },
  analyzer: { id: 'analyzer', label: 'AI Food Analyzer', section: 'Food Intelligence' },
  'image-scanner': { id: 'image-scanner', label: 'Food Image Scanner', section: 'Food Intelligence' },
  'label-scanner': { id: 'label-scanner', label: 'Packaged Label Scanner', section: 'Food Intelligence' },
  alternatives: { id: 'alternatives', label: 'Healthy Alternatives', section: 'Food Intelligence' },
  comparison: { id: 'comparison', label: 'Food Comparison', section: 'Food Intelligence' },
  nutritionist: { id: 'nutritionist', label: 'AI Nutritionist', section: 'Planning & Guidance' },
  'meal-planner': { id: 'meal-planner', label: 'Personalized Meal Planner', section: 'Planning & Guidance' },
  tracker: { id: 'tracker', label: 'Daily Nutrition Tracker', section: 'Planning & Guidance' },
  recipes: { id: 'recipes', label: 'AI Recipe Generator', section: 'Planning & Guidance' },
  wellness: { id: 'wellness', label: 'Fitness & Wellness', section: 'Wellness & Account' },
  profile: { id: 'profile', label: 'User Profile', section: 'Wellness & Account' },
};

function parseHashRoute(): RouteId {
  const hash = window.location.hash.replace(/^#\/?/, '').trim() as RouteId;
  return hash && hash in ROUTE_META ? hash : 'home';
}

interface NavigationContextValue {
  currentRoute: RouteId;
  historyStack: RouteId[];
  canGoBack: boolean;
  prefillQuery: string | null;
  clearPrefill: () => void;
  navigate: (route: RouteId, prefill?: string) => void;
  goBack: () => void;
  hasUnsavedChanges: boolean;
  setHasUnsavedChanges: (dirty: boolean) => void;
  pendingRouteConfirm: { target: RouteId | 'BACK' } | null;
  confirmDiscardNavigation: () => void;
  cancelDiscardNavigation: () => void;
}

const NavigationContext = createContext<NavigationContextValue | null>(null);

export function NavigationProvider({ children }: { children: ReactNode }) {
  const initialRoute = parseHashRoute();
  const [historyStack, setHistoryStack] = useState<RouteId[]>([initialRoute]);
  const [prefillQuery, setPrefillQuery] = useState<string | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [pendingRouteConfirm, setPendingRouteConfirm] = useState<{
    target: RouteId | 'BACK';
    prefill?: string;
  } | null>(null);

  const isPoppingRef = useRef(false);
  const currentRoute = historyStack[historyStack.length - 1] || 'home';

  useEffect(() => {
    if (!window.location.hash) {
      window.history.replaceState({ route: initialRoute }, '', `#${initialRoute}`);
    }
    const handlePopState = () => {
      const next = parseHashRoute();
      isPoppingRef.current = true;
      setHasUnsavedChanges(false);
      setHistoryStack((prev) => {
        if (prev.length > 1 && prev[prev.length - 2] === next) {
          return prev.slice(0, -1);
        }
        return [...prev, next];
      });
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [initialRoute]);

  const performNavigate = useCallback((route: RouteId, prefill?: string) => {
    setHasUnsavedChanges(false);
    if (prefill !== undefined) {
      setPrefillQuery(prefill);
    }
    setHistoryStack((prev) => {
      if (prev[prev.length - 1] === route) return prev;
      return [...prev, route];
    });
    if (!isPoppingRef.current) {
      window.history.pushState({ route }, '', `#${route}`);
    }
    isPoppingRef.current = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const performGoBack = useCallback(() => {
    setHasUnsavedChanges(false);
    setHistoryStack((prev) => {
      if (prev.length <= 1) return prev;
      const nextStack = prev.slice(0, -1);
      const prevRoute = nextStack[nextStack.length - 1];
      window.history.replaceState({ route: prevRoute }, '', `#${prevRoute}`);
      return nextStack;
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const navigate = useCallback(
    (route: RouteId, prefill?: string) => {
      if (route === currentRoute && prefill === undefined) return;
      if (hasUnsavedChanges) {
        setPendingRouteConfirm({ target: route, prefill });
        return;
      }
      performNavigate(route, prefill);
    },
    [currentRoute, hasUnsavedChanges, performNavigate]
  );

  const goBack = useCallback(() => {
    if (historyStack.length <= 1) return;
    if (hasUnsavedChanges) {
      setPendingRouteConfirm({ target: 'BACK' });
      return;
    }
    performGoBack();
  }, [historyStack.length, hasUnsavedChanges, performGoBack]);

  const confirmDiscardNavigation = useCallback(() => {
    if (!pendingRouteConfirm) return;
    const { target, prefill } = pendingRouteConfirm;
    setPendingRouteConfirm(null);
    if (target === 'BACK') {
      performGoBack();
    } else {
      performNavigate(target, prefill);
    }
  }, [pendingRouteConfirm, performGoBack, performNavigate]);

  const cancelDiscardNavigation = useCallback(() => {
    setPendingRouteConfirm(null);
  }, []);

  const clearPrefill = useCallback(() => setPrefillQuery(null), []);

  return (
    <NavigationContext.Provider
      value={{
        currentRoute,
        historyStack,
        canGoBack: historyStack.length > 1,
        prefillQuery,
        clearPrefill,
        navigate,
        goBack,
        hasUnsavedChanges,
        setHasUnsavedChanges,
        pendingRouteConfirm,
        confirmDiscardNavigation,
        cancelDiscardNavigation,
      }}
    >
      {children}
    </NavigationContext.Provider>
  );
}

export function useNavigation(): NavigationContextValue {
  const ctx = useContext(NavigationContext);
  if (!ctx) throw new Error('useNavigation must be used inside NavigationProvider');
  return ctx;
}
