import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { requireFirebaseAuth } from './server/auth.ts';
import { createRateLimiter } from './server/rateLimit.ts';
import {
  analyzeFoodQuery,
  compareFoods,
  findHealthyAlternatives,
  generateMealPlan,
  generateRecipesFromIngredients,
  mapGeminiError,
  scanMealImage,
  scanPackagedLabel,
  streamAnalyzeFoodQuery,
  streamCompareFoods,
  streamNutriAiChat,
} from './server/gemini.ts';

function withTimeout<T>(promise: Promise<T>, ms = 35_000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('TimeoutError: AI request exceeded timeout limit.')), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function createRequestAbort(req: express.Request, timeoutMs: number): {
  signal: AbortSignal;
  cleanup: () => void;
} {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('TimeoutError: AI request exceeded timeout limit.')), timeoutMs);
  const onClose = () => {
    if (!controller.signal.aborted) {
      controller.abort(new Error('AbortError: Client disconnected.'));
    }
  };
  req.on('close', onClose);
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      req.off('close', onClose);
    },
  };
}

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

function validateBase64Image(imageBase64: unknown, mimeType: unknown): { data: string; mime: string } {
  if (typeof imageBase64 !== 'string' || !imageBase64.trim()) {
    throw new Error('Image data is required.');
  }
  const normalizedMime = typeof mimeType === 'string' ? mimeType.toLowerCase().trim() : '';
  const canonicalMime = normalizedMime === 'image/jpg' ? 'image/jpeg' : normalizedMime;
  if (!ALLOWED_IMAGE_MIME_TYPES.has(canonicalMime)) {
    throw new Error('Unsupported image format. Please upload JPG, JPEG, PNG, or WEBP.');
  }
  const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '').trim();
  const estimatedBytes = Math.ceil((cleanBase64.length * 3) / 4);
  if (estimatedBytes > MAX_IMAGE_BYTES) {
    throw new Error('Image exceeds the 8MB upload limit. Please choose a smaller image.');
  }
  return { data: cleanBase64, mime: canonicalMime };
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.set('trust proxy', true);
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  const aiRouter = express.Router();
  aiRouter.use(requireFirebaseAuth);
  aiRouter.use(createRateLimiter(30, 60_000));

  aiRouter.post('/analyze-food', async (req, res) => {
    const { signal, cleanup } = createRequestAbort(req, 30_000);
    try {
      const { foodQuery, servingOverride, userProfileNote } = req.body as {
        foodQuery?: string;
        servingOverride?: string;
        userProfileNote?: string;
      };
      if (typeof foodQuery !== 'string' || foodQuery.trim().length < 2 || foodQuery.length > 200) {
        res.status(400).json({ error: 'Please enter a valid food name and quantity (2-200 characters).' });
        return;
      }
      const result = await withTimeout(
        analyzeFoodQuery(
          foodQuery.trim(),
          typeof servingOverride === 'string' ? servingOverride.trim().slice(0, 100) : undefined,
          typeof userProfileNote === 'string' ? userProfileNote.trim().slice(0, 400) : undefined,
          signal
        ),
        30_000
      );
      if (!res.headersSent) res.json(result);
    } catch (err) {
      if (res.headersSent || signal.aborted) return;
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    } finally {
      cleanup();
    }
  });

  aiRouter.post('/analyze-food/stream', async (req, res) => {
    const { foodQuery, servingOverride, userProfileNote } = req.body as {
      foodQuery?: string;
      servingOverride?: string;
      userProfileNote?: string;
    };
    if (typeof foodQuery !== 'string' || foodQuery.trim().length < 2 || foodQuery.length > 200) {
      res.status(400).json({ error: 'Please enter a valid food name and quantity (2-200 characters).' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let closed = false;
    const abortController = new AbortController();
    const timeoutId = setTimeout(() => {
      abortController.abort(new Error('TimeoutError: Food analysis timed out.'));
      if (!closed && !res.writableEnded) {
        res.write(`data: ${JSON.stringify({ type: 'error', error: 'Food analysis timed out. Please retry.' })}\n\n`);
        res.end();
      }
      closed = true;
    }, 35_000);

    req.on('close', () => {
      closed = true;
      clearTimeout(timeoutId);
      if (!abortController.signal.aborted) {
        abortController.abort(new Error('AbortError: Client disconnected.'));
      }
    });

    try {
      await streamAnalyzeFoodQuery({
        foodQuery: foodQuery.trim(),
        servingOverride: typeof servingOverride === 'string' ? servingOverride.trim().slice(0, 100) : undefined,
        userProfileNote: typeof userProfileNote === 'string' ? userProfileNote.trim().slice(0, 400) : undefined,
        signal: abortController.signal,
        onEvent: (event) => {
          if (!closed && !res.writableEnded) {
            res.write(`data: ${JSON.stringify(event)}\n\n`);
          }
        },
      });
      if (!closed && !res.writableEnded) {
        res.end();
      }
    } catch (err) {
      if (!closed && !res.writableEnded) {
        const mapped = mapGeminiError(err);
        res.write(`data: ${JSON.stringify({ type: 'error', error: mapped.message })}\n\n`);
        res.end();
      }
    } finally {
      clearTimeout(timeoutId);
    }
  });

  aiRouter.post('/scan-food-image', async (req, res) => {
    const { signal, cleanup } = createRequestAbort(req, 40_000);
    try {
      const { imageBase64, mimeType, correctionHint } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        correctionHint?: string;
      };
      const img = validateBase64Image(imageBase64, mimeType);
      const hint =
        typeof correctionHint === 'string' ? correctionHint.trim().slice(0, 250) : undefined;
      const result = await withTimeout(scanMealImage(img.data, img.mime, hint, signal), 40_000);
      if (!res.headersSent) res.json(result);
    } catch (err) {
      if (res.headersSent || signal.aborted) return;
      if (err instanceof Error && (err.message.includes('Image') || err.message.includes('Unsupported'))) {
        res.status(400).json({ error: err.message });
        return;
      }
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    } finally {
      cleanup();
    }
  });

  aiRouter.post('/scan-label', async (req, res) => {
    const { signal, cleanup } = createRequestAbort(req, 40_000);
    try {
      const { imageBase64, mimeType } = req.body as {
        imageBase64?: string;
        mimeType?: string;
      };
      const img = validateBase64Image(imageBase64, mimeType);
      const result = await withTimeout(scanPackagedLabel(img.data, img.mime, signal), 40_000);
      if (!res.headersSent) res.json(result);
    } catch (err) {
      if (res.headersSent || signal.aborted) return;
      if (err instanceof Error && (err.message.includes('Image') || err.message.includes('Unsupported'))) {
        res.status(400).json({ error: err.message });
        return;
      }
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    } finally {
      cleanup();
    }
  });

  aiRouter.post('/alternatives', async (req, res) => {
    const { signal, cleanup } = createRequestAbort(req, 30_000);
    try {
      const { foodItem, dietaryPreference } = req.body as {
        foodItem?: string;
        dietaryPreference?: string;
      };
      if (typeof foodItem !== 'string' || foodItem.trim().length < 2 || foodItem.length > 150) {
        res.status(400).json({ error: 'Please enter a valid food item (2-150 characters).' });
        return;
      }
      const result = await withTimeout(
        findHealthyAlternatives(
          foodItem.trim(),
          typeof dietaryPreference === 'string' ? dietaryPreference.trim().slice(0, 80) : undefined,
          signal
        ),
        30_000
      );
      if (!res.headersSent) res.json(result);
    } catch (err) {
      if (res.headersSent || signal.aborted) return;
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    } finally {
      cleanup();
    }
  });

  aiRouter.post('/compare-foods', async (req, res) => {
    const { signal, cleanup } = createRequestAbort(req, 30_000);
    try {
      const { foods, userGoal } = req.body as { foods?: unknown; userGoal?: string };
      if (!Array.isArray(foods) || foods.length < 2 || foods.length > 4) {
        res.status(400).json({ error: 'Please provide between 2 and 4 food items to compare.' });
        return;
      }
      const cleanedFoods = foods
        .map((f) => (typeof f === 'string' ? f.trim() : ''))
        .filter((f) => f.length >= 2 && f.length <= 120);
      if (cleanedFoods.length < 2) {
        res.status(400).json({ error: 'Each food item must be 2-120 characters.' });
        return;
      }
      const result = await withTimeout(
        compareFoods(
          cleanedFoods,
          typeof userGoal === 'string' ? userGoal.trim().slice(0, 80) : undefined,
          signal
        ),
        30_000
      );
      if (!res.headersSent) res.json(result);
    } catch (err) {
      if (res.headersSent || signal.aborted) return;
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    } finally {
      cleanup();
    }
  });

  aiRouter.post('/compare-foods/stream', async (req, res) => {
    const { foods, userGoal } = req.body as { foods?: unknown; userGoal?: string };
    if (!Array.isArray(foods) || foods.length < 2 || foods.length > 4) {
      res.status(400).json({ error: 'Please provide between 2 and 4 food items to compare.' });
      return;
    }
    const cleanedFoods = foods
      .map((f) => (typeof f === 'string' ? f.trim() : ''))
      .filter((f) => f.length >= 2 && f.length <= 120);
    if (cleanedFoods.length < 2) {
      res.status(400).json({ error: 'Each food item must be 2-120 characters.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let closed = false;
    const abortController = new AbortController();
    const timeoutId = setTimeout(() => {
      abortController.abort(new Error('TimeoutError: Food comparison timed out.'));
      if (!closed && !res.writableEnded) {
        res.write(`data: ${JSON.stringify({ type: 'error', error: 'Comparison timed out. Please retry.' })}\n\n`);
        res.end();
      }
      closed = true;
    }, 35_000);

    req.on('close', () => {
      closed = true;
      clearTimeout(timeoutId);
      if (!abortController.signal.aborted) {
        abortController.abort(new Error('AbortError: Client disconnected.'));
      }
    });

    try {
      await streamCompareFoods({
        foods: cleanedFoods,
        userGoal: typeof userGoal === 'string' ? userGoal.trim().slice(0, 80) : undefined,
        signal: abortController.signal,
        onEvent: (event) => {
          if (!closed && !res.writableEnded) {
            res.write(`data: ${JSON.stringify(event)}\n\n`);
          }
        },
      });
      if (!closed && !res.writableEnded) {
        res.end();
      }
    } catch (err) {
      if (!closed && !res.writableEnded) {
        const mapped = mapGeminiError(err);
        res.write(`data: ${JSON.stringify({ type: 'error', error: mapped.message })}\n\n`);
        res.end();
      }
    } finally {
      clearTimeout(timeoutId);
    }
  });

  aiRouter.post('/meal-plan', async (req, res) => {
    const { signal, cleanup } = createRequestAbort(req, 40_000);
    try {
      const body = req.body as Record<string, unknown>;
      const age = Math.min(100, Math.max(12, Number(body.age) || 28));
      const cookingTimeMin = Math.min(180, Math.max(5, Number(body.cookingTimeMin) || 30));
      const allergies = Array.isArray(body.allergies)
        ? body.allergies.filter((x): x is string => typeof x === 'string').slice(0, 15)
        : [];
      const restrictions = Array.isArray(body.restrictions)
        ? body.restrictions.filter((x): x is string => typeof x === 'string').slice(0, 15)
        : [];

      const result = await withTimeout(
        generateMealPlan(
          {
            age,
            dietaryPreference: String(body.dietaryPreference || 'balanced').slice(0, 80),
            allergies,
            restrictions,
            activityLevel: String(body.activityLevel || 'moderate').slice(0, 80),
            goal: String(body.goal || 'balanced_diet').slice(0, 80),
            preferredCuisine: String(body.preferredCuisine || 'Indian & South Indian').slice(0, 100),
            budget: String(body.budget || 'moderate').slice(0, 60),
            cookingTimeMin,
            regenerateSlot:
              typeof body.regenerateSlot === 'string' ? body.regenerateSlot.slice(0, 40) : undefined,
            currentMealName:
              typeof body.currentMealName === 'string' ? body.currentMealName.slice(0, 120) : undefined,
          },
          signal
        ),
        40_000
      );
      if (!res.headersSent) res.json(result);
    } catch (err) {
      if (res.headersSent || signal.aborted) return;
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    } finally {
      cleanup();
    }
  });

  aiRouter.post('/recipes', async (req, res) => {
    const { signal, cleanup } = createRequestAbort(req, 35_000);
    try {
      const { ingredients, style, dietaryPreference } = req.body as {
        ingredients?: string;
        style?: string;
        dietaryPreference?: string;
      };
      if (typeof ingredients !== 'string' || ingredients.trim().length < 2 || ingredients.length > 400) {
        res.status(400).json({ error: 'Please enter at least one ingredient (2-400 characters).' });
        return;
      }
      const result = await withTimeout(
        generateRecipesFromIngredients(
          {
            ingredients: ingredients.trim(),
            style: typeof style === 'string' ? style.trim().slice(0, 80) : 'Healthy Everyday',
            dietaryPreference:
              typeof dietaryPreference === 'string' ? dietaryPreference.trim().slice(0, 80) : undefined,
          },
          signal
        ),
        35_000
      );
      if (!res.headersSent) res.json(result);
    } catch (err) {
      if (res.headersSent || signal.aborted) return;
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    } finally {
      cleanup();
    }
  });

  aiRouter.post('/chat/stream', async (req, res) => {
    const { messages, language, userContext } = req.body as {
      messages?: Array<{ role: 'user' | 'assistant'; content: string }>;
      language?: 'en' | 'hi';
      userContext?: string;
    };

    if (!Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: 'Conversation messages are required.' });
      return;
    }

    const sanitizedMessages = messages
      .filter(
        (m) =>
          (m.role === 'user' || m.role === 'assistant') &&
          typeof m.content === 'string' &&
          m.content.trim().length > 0
      )
      .map((m) => ({ role: m.role, content: m.content.trim().slice(0, 4000) }));

    if (sanitizedMessages.length === 0) {
      res.status(400).json({ error: 'Please enter a valid message.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const abortController = new AbortController();
    const timeoutId = setTimeout(() => abortController.abort(), 45_000);
    req.on('close', () => {
      clearTimeout(timeoutId);
      abortController.abort();
    });

    try {
      await streamNutriAiChat({
        messages: sanitizedMessages,
        language: language === 'hi' ? 'hi' : 'en',
        userContext: typeof userContext === 'string' ? userContext.slice(0, 500) : undefined,
        signal: abortController.signal,
        onDelta: (text) => {
          if (!res.writableEnded) {
            res.write(`data: ${JSON.stringify({ type: 'delta', text })}\n\n`);
          }
        },
      });
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
        res.end();
      }
    } catch (err) {
      if (!res.writableEnded) {
        const mapped = mapGeminiError(err);
        res.write(`data: ${JSON.stringify({ type: 'error', error: mapped.message })}\n\n`);
        res.end();
      }
    } finally {
      clearTimeout(timeoutId);
    }
  });

  app.use('/api/gemini', aiRouter);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`NutriLife AI server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start NutriLife AI server:', err);
  process.exit(1);
});
