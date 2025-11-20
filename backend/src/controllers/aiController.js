import aiService from '../services/aiService.js';
import User from '../models/User.js';

// Classify user prompt into intents
function classifyIntent(text = '') {
  const t = String(text).toLowerCase();
  if (t.includes('bmi') || t.includes('body mass index')) return 'bmi';
  if (t.includes('workout') || t.includes('exercise') || t.includes('training') || t.includes('gym')) return 'workout';
  if (t.includes('diet') || t.includes('nutrition') || t.includes('food') || t.includes('eat') || t.includes('meal') || t.includes('calorie')) return 'nutrition';
  if (t.includes('motivation') || t.includes('motivated') || t.includes('motivate') || t.includes('inspire') || t.includes('encourage')) return 'motivation';
  if (t.includes('fitness') || t.includes('fit')) return 'fitness';
  return 'other';
}

export const chat = async (req, res, next) => {
  try {
    const { prompt, context = {}, conversationHistory = [] } = req.body || {};
    if (!prompt || typeof prompt !== 'string') {
      return res.status(400).json({ success: false, error: 'prompt is required' });
    }

    // Classify (for potential analytics), but do not restrict topics
    const intent = classifyIntent(prompt);

    // Enrich context from DB if available
    let userCtx = { ...context };
    try {
      if (req.user?.id) {
        const user = await User.findById(req.user.id).lean();
        if (user) {
          userCtx = {
            ...userCtx,
            fitnessGoal: user.fitnessGoal,
            bmi: user.bmi,
            bmiCategory: user.bmiCategory,
            accidentHistory: user.accidentHistory,
            allergies: user.allergies,
          };
        }
      }
    } catch {}

    const reply = await aiService.generateChatResponse(prompt, userCtx, conversationHistory);
    return res.status(200).json({ success: true, reply, meta: { intent } });
  } catch (error) {
    next(error);
  }
};

// @desc    Generate combined workout and diet based on BMI, goal, and allergies
// @route   POST /api/ai/plan
// @access  Private
export const generatePlan = async (req, res, next) => {
  try {
    // Accept overrides from body; fall back to user's profile
    const { fitnessGoal, bmi, bmiCategory, allergies, age, height, weight, accidentHistory } = req.body || {};
    let profile = { fitnessGoal, bmi, bmiCategory, allergies, age, height, weight, accidentHistory };
    try {
      const user = await User.findById(req.user.id).lean();
      if (user) {
        profile = {
          fitnessGoal: profile.fitnessGoal ?? user.fitnessGoal,
          bmi: profile.bmi ?? user.bmi,
          bmiCategory: profile.bmiCategory ?? user.bmiCategory,
          allergies: profile.allergies ?? user.allergies,
          age: profile.age ?? user.age,
          height: profile.height ?? user.height,
          weight: profile.weight ?? user.weight,
          accidentHistory: profile.accidentHistory ?? user.accidentHistory,
        };
      }
    } catch {}

    // Generate workout and diet via AI
    const [workout, diet] = await Promise.all([
      aiService.generateWorkout(profile),
      aiService.generateDiet(profile)
    ]);

    // Filter diet meals to respect allergies (basic pass; controllers do deeper persist logic)
    const allergyList = String(profile.allergies || '')
      .split(',')
      .map((a) => a.trim().toLowerCase())
      .filter(Boolean);
    const filteredMeals = (diet.meals || []).map((m) => {
      const ingredients = (m.ingredients || []).filter((ing) => {
        const name = String(ing.name || '').toLowerCase();
        return !allergyList.some((al) => name.includes(al));
      });
      return { ...m, ingredients };
    });

    return res.status(200).json({
      success: true,
      plan: {
        workout,
        diet: { ...diet, meals: filteredMeals }
      }
    });
  } catch (error) {
    next(error);
  }
};
