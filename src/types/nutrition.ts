export type RouteId =
  | 'home'
  | 'analyzer'
  | 'image-scanner'
  | 'label-scanner'
  | 'alternatives'
  | 'comparison'
  | 'nutritionist'
  | 'meal-planner'
  | 'tracker'
  | 'recipes'
  | 'wellness'
  | 'profile';

export type DietaryPreference =
  | 'vegetarian'
  | 'non_vegetarian'
  | 'eggetarian'
  | 'vegan'
  | 'pescatarian'
  | 'balanced';

export type FitnessGoal =
  | 'weight_management'
  | 'healthy_eating'
  | 'muscle_building'
  | 'balanced_diet'
  | 'dietary_variety';

export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  age: number;
  heightCm: number;
  weightKg: number;
  dietaryPreference: DietaryPreference;
  allergies: string[];
  restrictions: string[];
  fitnessGoal: FitnessGoal;
  activityLevel: ActivityLevel;
  preferredCuisine: string;
  dailyCalorieTarget: number;
  dailyProteinTarget: number;
  dailyCarbsTarget: number;
  dailyFatTarget: number;
  dailyWaterTargetMl: number;
  personalizationEnabled: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FoodAnalysisResult {
  foodName: string;
  servingSize: string;
  estimatedWeightGrams: number;
  dataSource: string;
  isEstimate: boolean;
  estimateExplanation: string;
  calories: number;
  protein: number;
  carbs: number;
  totalFat: number;
  saturatedFat: number;
  fiber: number;
  sugar: number;
  sodiumMg: number;
  vitaminsAndMinerals: Array<{ name: string; amount: string; note: string }>;
  healthBenefits: string[];
  potentialConcerns: string[];
  consumptionFrequency: string;
  healthierAlternatives: Array<{ name: string; whyBetter: string }>;
  practicalSuggestions: string[];
}

export interface SavedFoodAnalysis {
  id: string;
  uid: string;
  type: 'text' | 'image' | 'label' | 'alternative' | 'comparison';
  title: string;
  servingSize: string;
  summary: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  sugar: number;
  sodium: number;
  verdict: 'GREEN' | 'YELLOW' | 'RED' | 'INFO';
  isEstimate: boolean;
  details: Record<string, unknown>;
  createdAt?: unknown;
}

export interface MealImageScanResult {
  noFoodDetected?: boolean;
  visionNote?: string;
  mealTitle: string;
  identifiedItems: Array<{
    name: string;
    estimatedPortion: string;
    confidence: string;
    verifiedSource?: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  }>;
  totalEstimatedCalories: number;
  totalProtein: number;
  totalCarbs: number;
  totalFat: number;
  totalFiber: number;
  totalSugar: number;
  totalSodiumMg: number;
  estimateDisclaimer: string;
  healthierAlternatives: Array<{ item: string; suggestion: string }>;
  practicalNotes: string[];
}

export interface LabelNutrientBlock {
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  totalSugar: number | null;
  addedSugar: number | null;
  totalFat: number | null;
  saturatedFat: number | null;
  transFat: number | null;
  fiber: number | null;
  sodiumMg: number | null;
}

export interface PackagedLabelScanResult {
  isUnclearLabel?: boolean;
  clarityGuidance?: string;
  productName: string;
  servingSize: string;
  ingredients: string[];
  allergens: string[];
  perServing: LabelNutrientBlock;
  per100g: LabelNutrientBlock | null;
  missingFieldsNote: string;
  rating: 'GREEN' | 'YELLOW' | 'RED';
  ratingHeadline: string;
  ratingReasoning: string[];
  keyTakeaways: string[];
}

export interface AlternativesResult {
  originalFood: string;
  originalBaseline: {
    serving: string;
    calories: number;
    protein: number;
    fiber: number;
    notes: string;
  };
  alternatives: Array<{
    name: string;
    whyBetter: string;
    nutritionalDifferences: string;
    comparableServing: string;
    caloriesComparable: number;
    proteinGrams: number;
    fiberGrams: number;
    proteinAndFiberDifference: string;
    limitations: string;
  }>;
  contextNote: string;
}

export interface ComparisonResult {
  equivalentServingBasis: string;
  items: Array<{
    name: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber: number;
    sugar: number;
    sodiumMg: number;
    otherKeyNutrients: string;
    isEstimate: boolean;
  }>;
  goalRecommendation: string;
  goalBreakdown: Array<{ goal: string; betterOption: string; reason: string }>;
}

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface NutritionLogEntry {
  id: string;
  uid: string;
  date: string;
  mealType: MealType;
  foodName: string;
  servingSize: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  sugar: number;
  isEstimate: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ActivityEntry {
  id: string;
  name: string;
  durationMin: number;
  intensity: 'light' | 'moderate' | 'vigorous';
  notes: string;
}

export interface WellnessLogEntry {
  uid: string;
  date: string;
  steps: number;
  waterMl: number;
  sleepHours: number;
  activeMinutes: number;
  activities: ActivityEntry[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MealPlanItem {
  slot: 'breakfast' | 'mid_morning_snack' | 'lunch' | 'evening_snack' | 'dinner';
  slotLabel: string;
  foodName: string;
  portionSize: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  ingredients: string[];
  preparationInstructions: string;
}

export interface MealPlanResult {
  title: string;
  totalCalories: number;
  totalProtein: number;
  totalCarbs: number;
  totalFat: number;
  nutritionNote: string;
  meals: MealPlanItem[];
}

export interface SavedMealPlan {
  id: string;
  uid: string;
  title: string;
  goal: string;
  dietaryPreference: string;
  cuisine: string;
  totalCalories: number;
  meals: MealPlanItem[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GeneratedRecipe {
  name: string;
  category: string;
  cookingTimeMin: number;
  servingSize: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  ingredients: string[];
  instructions: string[];
  nutritionHighlight: string;
}

export interface SavedRecipe {
  id: string;
  uid: string;
  name: string;
  ingredientsInput: string;
  ingredients: string[];
  instructions: string[];
  cookingTimeMin: number;
  servingSize: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  category: string;
  createdAt?: unknown;
}

export interface ChatSession {
  id: string;
  uid: string;
  title: string;
  language: 'en' | 'hi';
  lastMessagePreview: string;
  messageCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReferenceNutritionEntry {
  name: string;
  source: string;
  referenceUnit: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  saturatedFat: number;
  fiber: number;
  sugar: number;
  sodiumMg: number;
  notes?: string;
}

export interface ScaledNutritionResult {
  entry: ReferenceNutritionEntry;
  requestedServingLabel: string;
  gramsOrMl: number;
  factor: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  saturatedFat: number;
  fiber: number;
  sugar: number;
  sodiumMg: number;
  isExactServingMath: boolean;
}

export interface ChatMessage {
  id: string;
  uid: string;
  sessionId: string;
  role: 'user' | 'assistant';
  content: string;
  language: 'en' | 'hi';
  createdAt?: unknown;
  failed?: boolean;
  followUps?: string[];
}
