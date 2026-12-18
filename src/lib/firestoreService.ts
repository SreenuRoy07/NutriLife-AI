import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import type {
  ChatMessage,
  ChatSession,
  MealPlanItem,
  NutritionLogEntry,
  SavedFoodAnalysis,
  SavedMealPlan,
  SavedRecipe,
  UserProfile,
  WellnessLogEntry,
} from '../types/nutrition.ts';

function clampStr(val: string, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function clampNum(val: number, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function clampStringList(arr: string[], maxItems = 20, maxItemLen = 150): string[] {
  return (Array.isArray(arr) ? arr : [])
    .map((s) => clampStr(s, maxItemLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const defaultProfile: UserProfile = {
      uid: user.uid,
      name: clampStr(user.displayName || 'NutriLife Member', 120) || 'NutriLife Member',
      email: clampStr(user.email || '', 200),
      age: 28,
      heightCm: 170,
      weightKg: 68,
      dietaryPreference: 'balanced',
      allergies: [],
      restrictions: [],
      fitnessGoal: 'balanced_diet',
      activityLevel: 'moderate',
      preferredCuisine: 'Indian & Global',
      dailyCalorieTarget: 2000,
      dailyProteinTarget: 90,
      dailyCarbsTarget: 240,
      dailyFatTarget: 65,
      dailyWaterTargetMl: 2500,
      personalizationEnabled: true,
    };

    await setDoc(ref, {
      ...defaultProfile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return defaultProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    await updateDoc(ref, {
      name: clampStr(updates.name, 120) || 'NutriLife Member',
      email: clampStr(updates.email, 200),
      age: Math.round(clampNum(updates.age, 10, 120)),
      heightCm: clampNum(updates.heightCm, 50, 280),
      weightKg: clampNum(updates.weightKg, 20, 400),
      dietaryPreference: updates.dietaryPreference,
      allergies: clampStringList(updates.allergies, 20),
      restrictions: clampStringList(updates.restrictions, 20),
      fitnessGoal: updates.fitnessGoal,
      activityLevel: updates.activityLevel,
      preferredCuisine: clampStr(updates.preferredCuisine, 100),
      dailyCalorieTarget: Math.round(clampNum(updates.dailyCalorieTarget, 800, 8000)),
      dailyProteinTarget: Math.round(clampNum(updates.dailyProteinTarget, 10, 500)),
      dailyCarbsTarget: Math.round(clampNum(updates.dailyCarbsTarget, 10, 1000)),
      dailyFatTarget: Math.round(clampNum(updates.dailyFatTarget, 10, 400)),
      dailyWaterTargetMl: Math.round(clampNum(updates.dailyWaterTargetMl, 500, 10000)),
      personalizationEnabled: Boolean(updates.personalizationEnabled),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveFoodAnalysis(
  uid: string,
  payload: Omit<SavedFoodAnalysis, 'id' | 'uid' | 'createdAt'>
): Promise<string> {
  const path = `users/${uid}/foodAnalyses`;
  try {
    const cleanDetails: Record<string, unknown> = {};
    const entries = Object.entries(payload.details || {}).slice(0, 25);
    for (const [k, v] of entries) {
      cleanDetails[k] = v;
    }

    const docRef = await addDoc(collection(db, 'users', uid, 'foodAnalyses'), {
      uid,
      type: payload.type,
      title: clampStr(payload.title, 200) || 'Food Analysis',
      servingSize: clampStr(payload.servingSize, 120),
      summary: clampStr(payload.summary, 2000),
      calories: clampNum(payload.calories, 0, 25000),
      protein: clampNum(payload.protein, 0, 2000),
      carbs: clampNum(payload.carbs, 0, 3000),
      fat: clampNum(payload.fat, 0, 2000),
      fiber: clampNum(payload.fiber, 0, 1000),
      sugar: clampNum(payload.sugar, 0, 2000),
      sodium: clampNum(payload.sodium, 0, 50000),
      verdict: payload.verdict,
      isEstimate: Boolean(payload.isEstimate),
      details: cleanDetails,
      createdAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listFoodAnalyses(uid: string, maxRows = 25): Promise<SavedFoodAnalysis[]> {
  const path = `users/${uid}/foodAnalyses`;
  try {
    const q = query(
      collection(db, 'users', uid, 'foodAnalyses'),
      where('uid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SavedFoodAnalysis, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteFoodAnalysis(uid: string, analysisId: string): Promise<void> {
  const path = `users/${uid}/foodAnalyses/${analysisId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'foodAnalyses', analysisId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addNutritionLog(
  uid: string,
  entry: Omit<NutritionLogEntry, 'id' | 'uid' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const path = `users/${uid}/nutritionLogs`;
  try {
    const docRef = await addDoc(collection(db, 'users', uid, 'nutritionLogs'), {
      uid,
      date: entry.date,
      mealType: entry.mealType,
      foodName: clampStr(entry.foodName, 180) || 'Food Item',
      servingSize: clampStr(entry.servingSize, 100) || '1 serving',
      calories: clampNum(entry.calories, 0, 15000),
      protein: clampNum(entry.protein, 0, 1000),
      carbs: clampNum(entry.carbs, 0, 2000),
      fat: clampNum(entry.fat, 0, 1000),
      fiber: clampNum(entry.fiber, 0, 500),
      sugar: clampNum(entry.sugar, 0, 1000),
      isEstimate: Boolean(entry.isEstimate),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateNutritionLog(
  uid: string,
  logId: string,
  updates: Omit<NutritionLogEntry, 'id' | 'uid' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const path = `users/${uid}/nutritionLogs/${logId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'nutritionLogs', logId), {
      date: updates.date,
      mealType: updates.mealType,
      foodName: clampStr(updates.foodName, 180) || 'Food Item',
      servingSize: clampStr(updates.servingSize, 100) || '1 serving',
      calories: clampNum(updates.calories, 0, 15000),
      protein: clampNum(updates.protein, 0, 1000),
      carbs: clampNum(updates.carbs, 0, 2000),
      fat: clampNum(updates.fat, 0, 1000),
      fiber: clampNum(updates.fiber, 0, 500),
      sugar: clampNum(updates.sugar, 0, 1000),
      isEstimate: Boolean(updates.isEstimate),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteNutritionLog(uid: string, logId: string): Promise<void> {
  const path = `users/${uid}/nutritionLogs/${logId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'nutritionLogs', logId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listNutritionLogs(uid: string, maxRows = 120): Promise<NutritionLogEntry[]> {
  const path = `users/${uid}/nutritionLogs`;
  try {
    const q = query(
      collection(db, 'users', uid, 'nutritionLogs'),
      where('uid', '==', uid),
      orderBy('date', 'desc'),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NutritionLogEntry, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getWellnessLog(uid: string, date: string): Promise<WellnessLogEntry> {
  const path = `users/${uid}/wellnessLogs/${date}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'wellnessLogs', date));
    if (snap.exists()) {
      return snap.data() as WellnessLogEntry;
    }
    return {
      uid,
      date,
      steps: 0,
      waterMl: 0,
      sleepHours: 0,
      activeMinutes: 0,
      activities: [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveWellnessLog(
  uid: string,
  date: string,
  data: Omit<WellnessLogEntry, 'uid' | 'date' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const path = `users/${uid}/wellnessLogs/${date}`;
  try {
    const ref = doc(db, 'users', uid, 'wellnessLogs', date);
    const existing = await getDoc(ref);
    const payload = {
      steps: Math.round(clampNum(data.steps, 0, 200000)),
      waterMl: Math.round(clampNum(data.waterMl, 0, 20000)),
      sleepHours: clampNum(data.sleepHours, 0, 24),
      activeMinutes: Math.round(clampNum(data.activeMinutes, 0, 1440)),
      activities: (data.activities || []).slice(0, 20),
      updatedAt: serverTimestamp(),
    };

    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        uid,
        date,
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listWellnessLogs(uid: string, maxRows = 30): Promise<WellnessLogEntry[]> {
  const path = `users/${uid}/wellnessLogs`;
  try {
    const q = query(
      collection(db, 'users', uid, 'wellnessLogs'),
      where('uid', '==', uid),
      orderBy('date', 'desc'),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as WellnessLogEntry);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveMealPlan(
  uid: string,
  plan: {
    title: string;
    goal: string;
    dietaryPreference: string;
    cuisine: string;
    totalCalories: number;
    meals: MealPlanItem[];
  }
): Promise<string> {
  const path = `users/${uid}/mealPlans`;
  try {
    const docRef = await addDoc(collection(db, 'users', uid, 'mealPlans'), {
      uid,
      title: clampStr(plan.title, 180) || 'Personalized Meal Plan',
      goal: clampStr(plan.goal, 80) || 'balanced_diet',
      dietaryPreference: clampStr(plan.dietaryPreference, 80) || 'balanced',
      cuisine: clampStr(plan.cuisine, 100),
      totalCalories: clampNum(plan.totalCalories, 0, 10000),
      meals: plan.meals.slice(0, 7),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listMealPlans(uid: string, maxRows = 15): Promise<SavedMealPlan[]> {
  const path = `users/${uid}/mealPlans`;
  try {
    const q = query(
      collection(db, 'users', uid, 'mealPlans'),
      where('uid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SavedMealPlan, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteMealPlan(uid: string, planId: string): Promise<void> {
  const path = `users/${uid}/mealPlans/${planId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'mealPlans', planId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveRecipe(
  uid: string,
  recipe: Omit<SavedRecipe, 'id' | 'uid' | 'createdAt'>
): Promise<string> {
  const path = `users/${uid}/recipes`;
  try {
    const docRef = await addDoc(collection(db, 'users', uid, 'recipes'), {
      uid,
      name: clampStr(recipe.name, 180) || 'Healthy Recipe',
      ingredientsInput: clampStr(recipe.ingredientsInput, 400),
      ingredients: clampStringList(recipe.ingredients, 30, 160),
      instructions: clampStringList(recipe.instructions, 20, 400),
      cookingTimeMin: Math.round(clampNum(recipe.cookingTimeMin, 1, 600)),
      servingSize: clampStr(recipe.servingSize, 80) || '1 serving',
      calories: clampNum(recipe.calories, 0, 10000),
      protein: clampNum(recipe.protein, 0, 1000),
      carbs: clampNum(recipe.carbs, 0, 2000),
      fat: clampNum(recipe.fat, 0, 1000),
      category: clampStr(recipe.category, 80) || 'Healthy',
      createdAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listRecipes(uid: string, maxRows = 30): Promise<SavedRecipe[]> {
  const path = `users/${uid}/recipes`;
  try {
    const q = query(
      collection(db, 'users', uid, 'recipes'),
      where('uid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SavedRecipe, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteRecipe(uid: string, recipeId: string): Promise<void> {
  const path = `users/${uid}/recipes/${recipeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'recipes', recipeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createChatSession(
  uid: string,
  language: 'en' | 'hi',
  title: string
): Promise<string> {
  const path = `users/${uid}/chatSessions`;
  try {
    const docRef = await addDoc(collection(db, 'users', uid, 'chatSessions'), {
      uid,
      title: clampStr(title, 160) || 'NUTRI AI Consultation',
      language,
      lastMessagePreview: '',
      messageCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listChatSessions(uid: string, maxRows = 20): Promise<ChatSession[]> {
  const path = `users/${uid}/chatSessions`;
  try {
    const q = query(
      collection(db, 'users', uid, 'chatSessions'),
      where('uid', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatSession, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateChatSession(
  uid: string,
  sessionId: string,
  updates: {
    title: string;
    language: 'en' | 'hi';
    lastMessagePreview: string;
    messageCount: number;
  }
): Promise<void> {
  const path = `users/${uid}/chatSessions/${sessionId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'chatSessions', sessionId), {
      title: clampStr(updates.title, 160) || 'NUTRI AI Consultation',
      language: updates.language,
      lastMessagePreview: clampStr(updates.lastMessagePreview, 240),
      messageCount: Math.round(clampNum(updates.messageCount, 0, 10000)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteChatSession(uid: string, sessionId: string): Promise<void> {
  const path = `users/${uid}/chatSessions/${sessionId}`;
  try {
    const msgSnap = await getDocs(
      query(
        collection(db, 'users', uid, 'chatSessions', sessionId, 'messages'),
        where('uid', '==', uid),
        where('sessionId', '==', sessionId),
        limit(100)
      )
    );
    await Promise.all(msgSnap.docs.map((d) => deleteDoc(d.ref)));
    await deleteDoc(doc(db, 'users', uid, 'chatSessions', sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addChatMessage(
  uid: string,
  sessionId: string,
  role: 'user' | 'assistant',
  content: string,
  language: 'en' | 'hi'
): Promise<string> {
  const path = `users/${uid}/chatSessions/${sessionId}/messages`;
  try {
    const docRef = await addDoc(
      collection(db, 'users', uid, 'chatSessions', sessionId, 'messages'),
      {
        uid,
        sessionId,
        role,
        content: clampStr(content, 12000),
        language,
        createdAt: serverTimestamp(),
      }
    );
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listChatMessages(
  uid: string,
  sessionId: string,
  maxRows = 60
): Promise<ChatMessage[]> {
  const path = `users/${uid}/chatSessions/${sessionId}/messages`;
  try {
    const q = query(
      collection(db, 'users', uid, 'chatSessions', sessionId, 'messages'),
      where('uid', '==', uid),
      where('sessionId', '==', sessionId),
      orderBy('createdAt', 'asc'),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
