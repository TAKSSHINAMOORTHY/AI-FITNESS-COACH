import DietPlan from '../models/DietPlan.js';
import User from '../models/User.js';
import aiService from '../services/aiService.js';
import mongoose from 'mongoose';
import Progress from '../models/Progress.js';

// @desc    Generate AI diet recommendation
// @route   POST /api/diet/generate
// @access  Private
export const generateDiet = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);

    const userProfile = {
      fitnessGoal: user.fitnessGoal,
      allergies: user.allergies,
      age: user.age,
      bmi: user.bmi,
      bmiCategory: user.bmiCategory,
      weight: user.weight,
      height: user.height
    };

    // Generate diet using AI service
    const aiDiet = await aiService.generateDiet(userProfile);

    // Filter out foods that match user's allergies or dislikes; suggest substitutions
  const allergyList = (user.allergies || '').split(',').map(a => a.trim().toLowerCase()).filter(Boolean);
  const dislikes = Array.isArray(user.preferences?.diet?.unsuitable) ? user.preferences.diet.unsuitable.map(s => String(s).toLowerCase()) : [];
  const banned = new Set([...allergyList, ...dislikes]);
    const substitutionNote = [];
    const safeMeals = (aiDiet.meals || []).map((m) => {
      // Remove banned ingredients and record substitutions if the meal provides alternatives
      const ingredients = (m.ingredients || []).filter((ing) => {
        const name = String(ing.name || '').toLowerCase();
        return ![...banned].some(b => name.includes(b));
      });
      // If removed any, add a generic substitution note
      if ((m.ingredients || []).length !== ingredients.length) {
        const removed = (m.ingredients || [])
          .map(ing => String(ing.name || '').toLowerCase())
          .filter(name => [...banned].some(b => name.includes(b)));
        if (removed.length) substitutionNote.push(`Removed: ${[...new Set(removed)].join(', ')}; added safe alternatives`);
      }
      const allergyAlternatives = (m.allergyAlternatives || []).filter(alt => !banned.has(String(alt.allergen || '').toLowerCase()));
      // If the meal had allergens, try to add alternatives
      (m.allergyAlternatives || []).forEach(alt => {
        const allergen = String(alt.allergen || '').toLowerCase();
        if (banned.has(allergen)) {
          substitutionNote.push(`${allergen} → ${alt.alternative} (${alt.description || 'alternative'})`);
        }
      });
      return { ...m, ingredients, allergyAlternatives };
    });

    // Create diet plan in database
    const dietPlan = await DietPlan.create({
      user: req.user.id,
      title: aiDiet.title,
      description: aiDiet.description,
      fitnessGoal: user.fitnessGoal,
      meals: safeMeals,
      dailyTargets: aiDiet.dailyTargets,
      restrictions: {
        allergies: user.allergies ? user.allergies.split(',').map(a => a.trim()) : [],
        dietary: [],
        dislikes: []
      },
      aiGenerated: true,
      aiPrompt: `Generate diet for ${user.fitnessGoal} goal with BMI ${user.bmi}`,
      customizations: {
        ...(aiDiet.customizations || {}),
        allergyModifications: substitutionNote.length ? substitutionNote : (aiDiet.customizations?.allergyModifications || [])
      }
    });

    res.status(201).json({
      success: true,
      dietPlan
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create diet plan (manual)
// @route   POST /api/diet
// @access  Private
export const createDietPlan = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
  const { title, description, totalCalories, meals = [], scheduledFor } = req.body;

    // Map incoming meals to schema shape
    const mappedMeals = meals.map((m, idx) => ({
      name: m.name || `Meal ${idx + 1}`,
      type: m.name || 'Meal',
      time: m.scheduledTime || '12:00',
      calories: m.mealCalories || m.calories || 0,
      macros: {
        protein: (m.protein ?? (m.macros?.protein)) || 0,
        carbs: (m.carbs ?? (m.macros?.carbs)) || 0,
        fats: (m.fat ?? (m.macros?.fats)) || 0,
      },
      description: m.description || 'Planned meal',
      ingredients: (m.foods || []).map(f => ({ name: f.name, quantity: String(f.quantity ?? ''), unit: f.unit || '' })),
      instructions: m.instructions || ''
    }));

    // Derive daily targets if needed
    const targets = {
      calories: typeof totalCalories === 'number' ? totalCalories : mappedMeals.reduce((s, mm) => s + (mm.calories || 0), 0),
      protein: mappedMeals.reduce((s, mm) => s + (mm.macros?.protein || 0), 0),
      carbs: mappedMeals.reduce((s, mm) => s + (mm.macros?.carbs || 0), 0),
      fats: mappedMeals.reduce((s, mm) => s + (mm.macros?.fats || 0), 0),
      fiber: 25,
      water: 2000
    };

    const dietPlan = await DietPlan.create({
      user: req.user.id,
      title: title || 'Diet Plan',
  description: (description && String(description).trim()) || 'Personalized diet plan',
      fitnessGoal: user.fitnessGoal,
      meals: mappedMeals,
      dailyTargets: targets,
      restrictions: {
        allergies: user.allergies ? user.allergies.split(',').map(a => a.trim()) : [],
        dietary: [],
        dislikes: []
      },
      scheduledFor: scheduledFor ? new Date(scheduledFor) : new Date(),
      aiGenerated: false
    });

    res.status(201).json({ success: true, dietPlan });
  } catch (error) {
    next(error);
  }
};

// @desc    Get user diet plans
// @route   GET /api/diet
// @access  Private
export const getDietPlans = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const startIndex = (page - 1) * limit;

    const query = { user: req.user.id };

    // Filter by completion status
    if (req.query.completed !== undefined) {
      query.isCompleted = req.query.completed === 'true';
    }

    // Filter by date range
    if (req.query.startDate && req.query.endDate) {
      query.scheduledFor = {
        $gte: new Date(req.query.startDate),
        $lte: new Date(req.query.endDate)
      };
    }

    const dietPlans = await DietPlan.find(query)
      .sort({ scheduledFor: -1 })
      .skip(startIndex)
      .limit(limit);

    const total = await DietPlan.countDocuments(query);

    res.status(200).json({
      success: true,
      count: dietPlans.length,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      },
      dietPlans
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single diet plan
// @route   GET /api/diet/:id
// @access  Private
export const getDietPlan = async (req, res, next) => {
  try {
    const dietPlan = await DietPlan.findOne({
      _id: req.params.id,
      user: req.user.id
    });

    if (!dietPlan) {
      return res.status(404).json({
        success: false,
        error: 'Diet plan not found'
      });
    }

    res.status(200).json({
      success: true,
      dietPlan
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get today's diet plan
// @route   GET /api/diet/today
// @access  Private
export const getTodaysDiet = async (req, res, next) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    let dietPlan = await DietPlan.findOne({
      user: req.user.id,
      scheduledFor: { $gte: today, $lt: tomorrow }
    }).sort({ scheduledFor: -1 });

    // If no diet plan for today, generate one
    if (!dietPlan) {
      const user = await User.findById(req.user.id);
      const userProfile = {
        fitnessGoal: user.fitnessGoal,
        allergies: user.allergies,
        age: user.age,
        bmi: user.bmi,
        bmiCategory: user.bmiCategory
      };

      const aiDiet = await aiService.generateDiet(userProfile);

      dietPlan = await DietPlan.create({
        user: req.user.id,
        title: aiDiet.title,
        description: aiDiet.description,
        fitnessGoal: user.fitnessGoal,
        meals: aiDiet.meals,
        dailyTargets: aiDiet.dailyTargets,
        restrictions: {
          allergies: user.allergies ? user.allergies.split(',').map(a => a.trim()) : []
        },
        scheduledFor: today,
        aiGenerated: true,
        customizations: aiDiet.customizations || {}
      });
    }

    res.status(200).json({
      success: true,
      dietPlan
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Complete diet plan
// @route   PUT /api/diet/:id/complete
// @access  Private
export const completeDiet = async (req, res, next) => {
  try {
    const dietPlan = await DietPlan.findOne({
      _id: req.params.id,
      user: req.user.id
    });

    if (!dietPlan) {
      return res.status(404).json({
        success: false,
        error: 'Diet plan not found'
      });
    }

    await dietPlan.markCompleted();

    res.status(200).json({
      success: true,
      dietPlan
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Log consumed meal
// @route   PUT /api/diet/:dietId/meal/:mealId/consume
// @access  Private
export const consumeMeal = async (req, res, next) => {
  try {
    const { dietId, mealId } = req.params;
    const { actualCalories, rating, notes } = req.body;

    const dietPlan = await DietPlan.findOne({
      _id: dietId,
      user: req.user.id
    });

    if (!dietPlan) {
      return res.status(404).json({
        success: false,
        error: 'Diet plan not found'
      });
    }

    await dietPlan.addConsumedMeal(mealId, {
      actualCalories,
      rating,
      notes
    });

    // Update daily progress nutrition totals
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const meal = dietPlan.meals.id(mealId);
    const usedCalories = typeof actualCalories === 'number' ? actualCalories : (meal?.calories || 0);
    const usedProtein = meal?.macros?.protein || 0;
    const usedCarbs = meal?.macros?.carbs || 0;
    const usedFats = meal?.macros?.fats || 0;

    let progress = await Progress.findOne({ user: req.user.id, date: today });
    if (!progress) {
      progress = new Progress({ user: req.user.id, date: today });
    }
    progress.nutrition.caloriesConsumed = (progress.nutrition.caloriesConsumed || 0) + usedCalories;
    progress.nutrition.protein = (progress.nutrition.protein || 0) + usedProtein;
    progress.nutrition.carbs = (progress.nutrition.carbs || 0) + usedCarbs;
    progress.nutrition.fats = (progress.nutrition.fats || 0) + usedFats;
    progress.nutrition.mealsLogged = (progress.nutrition.mealsLogged || 0) + 1;

    // If a calorie target exists in goals, mark targetMet when within +/-10%
    const target = progress.goals?.calorieTarget;
    if (typeof target === 'number' && target > 0) {
      const consumed = progress.nutrition.caloriesConsumed;
      progress.nutrition.targetMet = consumed >= target * 0.9 && consumed <= target * 1.1;
    }
    await progress.save();

    res.status(200).json({
      success: true,
      dietPlan
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update diet plan
// @route   PUT /api/diet/:id
// @access  Private
export const updateDietPlan = async (req, res, next) => {
  try {
    const dietPlan = await DietPlan.findOneAndUpdate(
      { _id: req.params.id, user: req.user.id },
      req.body,
      { new: true, runValidators: true }
    );

    if (!dietPlan) {
      return res.status(404).json({
        success: false,
        error: 'Diet plan not found'
      });
    }

    res.status(200).json({
      success: true,
      dietPlan
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete diet plan
// @route   DELETE /api/diet/:id
// @access  Private
export const deleteDietPlan = async (req, res, next) => {
  try {
    const dietPlan = await DietPlan.findOneAndDelete({
      _id: req.params.id,
      user: req.user.id
    });

    if (!dietPlan) {
      return res.status(404).json({
        success: false,
        error: 'Diet plan not found'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Diet plan deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get diet recommendations by goal
// @route   GET /api/diet/recommendations/:goal
// @access  Private
export const getDietRecommendations = async (req, res, next) => {
  try {
    const { goal } = req.params;
    const limit = parseInt(req.query.limit, 10) || 5;

    const dietPlans = await DietPlan.getByGoal(goal, limit);

    res.status(200).json({
      success: true,
      count: dietPlans.length,
      dietPlans
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get diet statistics
// @route   GET /api/diet/stats
// @access  Private
export const getDietStats = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const startDate = req.query.startDate ? new Date(req.query.startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const endDate = req.query.endDate ? new Date(req.query.endDate) : new Date();

    const stats = await DietPlan.aggregate([
      {
        $match: {
          user: mongoose.Types.ObjectId(userId),
          scheduledFor: { $gte: startDate, $lte: endDate }
        }
      },
      {
        $group: {
          _id: null,
          totalPlans: { $sum: 1 },
          completedPlans: { $sum: { $cond: ['$isCompleted', 1, 0] } },
          totalMealsConsumed: { $sum: { $size: '$consumedMeals' } },
          averageCalories: { $avg: { $sum: '$meals.calories' } },
          averageProtein: { $avg: { $sum: '$meals.macros.protein' } }
        }
      }
    ]);

    const result = stats[0] || {
      totalPlans: 0,
      completedPlans: 0,
      totalMealsConsumed: 0,
      averageCalories: 0,
      averageProtein: 0
    };

    result.completionRate = result.totalPlans > 0 ?
      Math.round((result.completedPlans / result.totalPlans) * 100) : 0;

    res.status(200).json({
      success: true,
      stats: result
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get nutrition summary for date range
// @route   GET /api/diet/nutrition-summary
// @access  Private
export const getNutritionSummary = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const startDate = req.query.startDate ? new Date(req.query.startDate) : new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const endDate = req.query.endDate ? new Date(req.query.endDate) : new Date();

    const summary = await DietPlan.aggregate([
      {
        $match: {
          user: mongoose.Types.ObjectId(userId),
          scheduledFor: { $gte: startDate, $lte: endDate }
        }
      },
      {
        $unwind: '$consumedMeals'
      },
      {
        $lookup: {
          from: 'dietplans',
          localField: '_id',
          foreignField: '_id',
          as: 'plan'
        }
      },
      {
        $unwind: '$plan'
      },
      {
        $addFields: {
          meal: {
            $arrayElemAt: [
              {
                $filter: {
                  input: '$plan.meals',
                  cond: { $eq: ['$$this._id', '$consumedMeals.mealId'] }
                }
              },
              0
            ]
          }
        }
      },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$scheduledFor' } },
          totalCalories: { $sum: '$meal.calories' },
          totalProtein: { $sum: '$meal.macros.protein' },
          totalCarbs: { $sum: '$meal.macros.carbs' },
          totalFats: { $sum: '$meal.macros.fats' },
          mealsConsumed: { $sum: 1 }
        }
      },
      {
        $sort: { _id: 1 }
      }
    ]);

    res.status(200).json({
      success: true,
      summary
    });
  } catch (error) {
    next(error);
  }
};
