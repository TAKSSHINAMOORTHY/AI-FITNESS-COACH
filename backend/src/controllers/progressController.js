import Progress from '../models/Progress.js';
import Workout from '../models/Workout.js';
import DietPlan from '../models/DietPlan.js';
import moment from 'moment';
import mongoose from 'mongoose';

// @desc    Log daily progress
// @route   POST /api/progress
// @access  Private
export const logProgress = async (req, res, next) => {
  try {
    const {
      date,
      measurements,
      workout,
      nutrition,
      wellness,
      goals,
      notes
    } = req.body;

    const progressDate = date ? new Date(date) : new Date();
    progressDate.setHours(0, 0, 0, 0);

    // Check if progress already exists for this date
    let progress = await Progress.findOne({
      user: req.user.id,
      date: progressDate
    });

    if (progress) {
      // Update existing progress
      Object.assign(progress, {
        measurements: { ...progress.measurements, ...measurements },
        workout: { ...progress.workout, ...workout },
        nutrition: { ...progress.nutrition, ...nutrition },
        wellness: { ...progress.wellness, ...wellness },
        goals: { ...progress.goals, ...goals },
        notes: notes || progress.notes
      });
    } else {
      // Create new progress entry
      progress = new Progress({
        user: req.user.id,
        date: progressDate,
        measurements: measurements || {},
        workout: workout || {},
        nutrition: nutrition || {},
        wellness: wellness || {},
        goals: goals || {},
        notes: notes || ''
      });
    }

    await progress.save();

    res.status(201).json({
      success: true,
      progress
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get user progress
// @route   GET /api/progress
// @access  Private
export const getProgress = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 30;
    const startIndex = (page - 1) * limit;

    const query = { user: req.user.id };

    // Filter by date range
    if (req.query.startDate && req.query.endDate) {
      query.date = {
        $gte: new Date(req.query.startDate),
        $lte: new Date(req.query.endDate)
      };
    }

    const progress = await Progress.find(query)
      .sort({ date: -1 })
      .skip(startIndex)
      .limit(limit)
      .populate('workout.workoutId', 'title totalCalories totalDuration');

    const total = await Progress.countDocuments(query);

    res.status(200).json({
      success: true,
      count: progress.length,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      },
      progress
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get today's progress
// @route   GET /api/progress/today
// @access  Private
export const getTodaysProgress = async (req, res, next) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let progress = await Progress.findOne({
      user: req.user.id,
      date: today
    }).populate('workout.workoutId', 'title totalCalories totalDuration');

    // If no progress for today, create empty entry
    if (!progress) {
      progress = new Progress({
        user: req.user.id,
        date: today,
        measurements: {},
        workout: {},
        nutrition: {},
        wellness: {},
        goals: {}
      });
      await progress.save();
    }

    res.status(200).json({
      success: true,
      progress
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get weekly summary
// @route   GET /api/progress/weekly
// @access  Private
export const getWeeklySummary = async (req, res, next) => {
  try {
    const weekStart = req.query.weekStart ? new Date(req.query.weekStart) : moment().startOf('week').toDate();

    const summary = await Progress.getWeeklySummary(req.user.id, weekStart);

    res.status(200).json({
      success: true,
      weekStart,
      summary: summary[0] || {
        totalWorkouts: 0,
        totalCaloriesBurned: 0,
        totalCaloriesConsumed: 0,
        averageSleep: 0,
        averageStress: 0,
        averageEnergy: 0
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get monthly trends
// @route   GET /api/progress/monthly
// @access  Private
export const getMonthlyTrends = async (req, res, next) => {
  try {
    const year = parseInt(req.query.year) || new Date().getFullYear();
    const month = parseInt(req.query.month) || new Date().getMonth() + 1;

    const trends = await Progress.getMonthlyTrends(req.user.id, year, month);

    res.status(200).json({
      success: true,
      year,
      month,
      trends
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get progress summary (simple)
// @route   GET /api/progress/summary
// @access  Private
export const getProgressSummary = async (req, res, next) => {
  try {
    const days = parseInt(req.query.days, 10) || 7;
    const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const summary = await Progress.aggregate([
      { $match: { user: new mongoose.Types.ObjectId(req.user.id), date: { $gte: startDate } } },
      {
        $group: {
          _id: null,
          days: { $sum: 1 },
          workoutDays: { $sum: { $cond: ['$workout.completed', 1, 0] } },
          caloriesBurned: { $sum: '$workout.caloriesBurned' },
          caloriesConsumed: { $sum: '$nutrition.caloriesConsumed' },
          avgSleep: { $avg: '$wellness.sleepHours' },
          avgStress: { $avg: '$wellness.stressLevel' }
        }
      }
    ]);

    const base = summary[0] || { days: 0, workoutDays: 0, caloriesBurned: 0, caloriesConsumed: 0, avgSleep: 0, avgStress: 0 };
    const result = {
      days: base.days,
      workoutConsistency: base.days ? Math.round((base.workoutDays / base.days) * 100) : 0,
      caloriesBurned: base.caloriesBurned,
      caloriesConsumed: base.caloriesConsumed,
      avgSleep: base.avgSleep || 0,
      avgStress: base.avgStress || 0
    };

    res.status(200).json({ success: true, summary: result });
  } catch (error) {
    next(error);
  }
};

// @desc    Update progress entry
// @route   PUT /api/progress/:id
// @access  Private
export const updateProgress = async (req, res, next) => {
  try {
    const progress = await Progress.findOneAndUpdate(
      { _id: req.params.id, user: req.user.id },
      req.body,
      { new: true, runValidators: true }
    );

    if (!progress) {
      return res.status(404).json({
        success: false,
        error: 'Progress entry not found'
      });
    }

    res.status(200).json({
      success: true,
      progress
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete progress entry
// @route   DELETE /api/progress/:id
// @access  Private
export const deleteProgress = async (req, res, next) => {
  try {
    const progress = await Progress.findOneAndDelete({
      _id: req.params.id,
      user: req.user.id
    });

    if (!progress) {
      return res.status(404).json({
        success: false,
        error: 'Progress entry not found'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Progress entry deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Log workout completion
// @route   POST /api/progress/workout
// @access  Private
export const logWorkoutCompletion = async (req, res, next) => {
  try {
    const {
      workoutId,
      duration,
      caloriesBurned,
      exercisesCompleted,
      totalExercises,
      difficulty,
      rating,
      notes
    } = req.body;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let progress = await Progress.findOne({
      user: req.user.id,
      date: today
    });

    if (!progress) {
      progress = new Progress({
        user: req.user.id,
        date: today
      });
    }

    progress.workout = {
      completed: true,
      workoutId,
      duration,
      caloriesBurned,
      exercisesCompleted,
      totalExercises,
      difficulty,
      rating,
      notes
    };

    await progress.save();

    res.status(201).json({
      success: true,
      progress
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Log nutrition intake
// @route   POST /api/progress/nutrition
// @access  Private
export const logNutrition = async (req, res, next) => {
  try {
    const {
      caloriesConsumed,
      protein,
      carbs,
      fats,
      fiber,
      water,
      mealsLogged,
      targetMet
    } = req.body;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let progress = await Progress.findOne({
      user: req.user.id,
      date: today
    });

    if (!progress) {
      progress = new Progress({
        user: req.user.id,
        date: today
      });
    }

    progress.nutrition = {
      caloriesConsumed,
      protein,
      carbs,
      fats,
      fiber,
      water,
      mealsLogged,
      targetMet
    };

    await progress.save();

    res.status(201).json({
      success: true,
      progress
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Log wellness data
// @route   POST /api/progress/wellness
// @access  Private
export const logWellness = async (req, res, next) => {
  try {
    const {
      sleepHours,
      sleepQuality,
      stressLevel,
      energyLevel,
      mood,
      hydration
    } = req.body;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let progress = await Progress.findOne({
      user: req.user.id,
      date: today
    });

    if (!progress) {
      progress = new Progress({
        user: req.user.id,
        date: today
      });
    }

    progress.wellness = {
      sleepHours,
      sleepQuality,
      stressLevel,
      energyLevel,
      mood,
      hydration
    };

    await progress.save();

    res.status(201).json({
      success: true,
      progress
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get progress statistics
// @route   GET /api/progress/stats
// @access  Private
export const getProgressStats = async (req, res, next) => {
  try {
    const startDate = req.query.startDate ? new Date(req.query.startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const endDate = req.query.endDate ? new Date(req.query.endDate) : new Date();

    const stats = await Progress.aggregate([
      {
        $match: {
          user: mongoose.Types.ObjectId(req.user.id),
          date: { $gte: startDate, $lte: endDate }
        }
      },
      {
        $group: {
          _id: null,
          totalDays: { $sum: 1 },
          workoutDays: { $sum: { $cond: ['$workout.completed', 1, 0] } },
          totalCaloriesBurned: { $sum: '$workout.caloriesBurned' },
          totalCaloriesConsumed: { $sum: '$nutrition.caloriesConsumed' },
          averageWeight: { $avg: '$measurements.weight' },
          averageSleep: { $avg: '$wellness.sleepHours' },
          averageStress: { $avg: '$wellness.stressLevel' },
          averageEnergy: { $avg: '$wellness.energyLevel' },
          totalAchievements: { $sum: { $size: '$achievements' } }
        }
      }
    ]);

    const result = stats[0] || {
      totalDays: 0,
      workoutDays: 0,
      totalCaloriesBurned: 0,
      totalCaloriesConsumed: 0,
      averageWeight: 0,
      averageSleep: 0,
      averageStress: 0,
      averageEnergy: 0,
      totalAchievements: 0
    };

    result.workoutConsistency = result.totalDays > 0 ?
      Math.round((result.workoutDays / result.totalDays) * 100) : 0;

    res.status(200).json({
      success: true,
      dateRange: { startDate, endDate },
      stats: result
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get achievements
// @route   GET /api/progress/achievements
// @access  Private
export const getAchievements = async (req, res, next) => {
  try {
    const progress = await Progress.find({
      user: req.user.id,
      achievements: { $exists: true, $ne: [] }
    }).select('achievements date').sort({ date: -1 });

    const allAchievements = progress.reduce((acc, entry) => {
      return acc.concat(entry.achievements.map(achievement => ({
        ...achievement,
        earnedOn: entry.date
      })));
    }, []);

    res.status(200).json({
      success: true,
      count: allAchievements.length,
      achievements: allAchievements
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Add achievement
// @route   POST /api/progress/achievement
// @access  Private
export const addAchievement = async (req, res, next) => {
  try {
    const { type, description } = req.body;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let progress = await Progress.findOne({
      user: req.user.id,
      date: today
    });

    if (!progress) {
      progress = new Progress({
        user: req.user.id,
        date: today
      });
    }

    await progress.addAchievement(type, description);

    res.status(201).json({
      success: true,
      progress
    });
  } catch (error) {
    next(error);
  }
};
