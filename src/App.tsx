import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { Layout } from './components/Layout.tsx';
import { NutriAiDrawer } from './components/NutriAiDrawer.tsx';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { ChatProvider } from './context/ChatContext.tsx';
import { NavigationProvider, useNavigation } from './context/NavigationContext.tsx';
import { AlternativesPage } from './pages/AlternativesPage.tsx';
import { ComparisonPage } from './pages/ComparisonPage.tsx';
import { FoodAnalyzerPage } from './pages/FoodAnalyzerPage.tsx';
import { FoodImageScannerPage } from './pages/FoodImageScannerPage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { LabelScannerPage } from './pages/LabelScannerPage.tsx';
import { MealPlannerPage } from './pages/MealPlannerPage.tsx';
import { NutritionistPage } from './pages/NutritionistPage.tsx';
import { ProfilePage } from './pages/ProfilePage.tsx';
import { RecipesPage } from './pages/RecipesPage.tsx';
import { TrackerPage } from './pages/TrackerPage.tsx';
import { WellnessPage } from './pages/WellnessPage.tsx';

function ActivePage() {
  const { authReady } = useAuth();
  const { currentRoute } = useNavigation();

  if (!authReady) {
    return (
      <div className="py-16 flex flex-col items-center justify-center gap-3 text-sm text-[#4D5E53]">
        <div className="w-7 h-7 border-2 border-[#1B6B46] border-t-transparent rounded-full animate-spin" />
        <span>Initializing NutriLife AI...</span>
      </div>
    );
  }

  switch (currentRoute) {
    case 'home':
      return <HomePage />;
    case 'analyzer':
      return <FoodAnalyzerPage />;
    case 'image-scanner':
      return <FoodImageScannerPage />;
    case 'label-scanner':
      return <LabelScannerPage />;
    case 'alternatives':
      return <AlternativesPage />;
    case 'comparison':
      return <ComparisonPage />;
    case 'nutritionist':
      return <NutritionistPage />;
    case 'meal-planner':
      return <MealPlannerPage />;
    case 'tracker':
      return <TrackerPage />;
    case 'recipes':
      return <RecipesPage />;
    case 'wellness':
      return <WellnessPage />;
    case 'profile':
      return <ProfilePage />;
    default:
      return <HomePage />;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <NavigationProvider>
          <ChatProvider>
            <Layout>
              <ActivePage />
            </Layout>
            <NutriAiDrawer />
          </ChatProvider>
        </NavigationProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
