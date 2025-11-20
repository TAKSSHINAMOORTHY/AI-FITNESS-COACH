import User from '../models/User.js';
import Progress from '../models/Progress.js';
import Workout from '../models/Workout.js';
import DietPlan from '../models/DietPlan.js';
import ChatHistory from '../models/ChatHistory.js';
import mongoose from 'mongoose';

// @desc    Get user profile
// @route   GET /api/user/profile
// @access  Private
export const getUserProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);

    res.status(200).json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        age: user.age,
        height: user.height,
        weight: user.weight,
        bmi: user.bmi,
        bmiCategory: user.bmiCategory,
        fitnessGoal: user.fitnessGoal,
        accidentHistory: user.accidentHistory,
        allergies: user.allergies,
        preferences: user.preferences,
        lastLogin: user.lastLogin,
        createdAt: user.createdAt
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update user profile
// @route   PUT /api/user/profile
// @access  Private
export const updateUserProfile = async (req, res, next) => {
  try {
    // Load current user to support derived fields
    const current = await User.findById(req.user.id).select('height weight');

    // Normalize fitnessGoal (accept underscores and hyphens; store hyphenated)
    let normalizedGoal = req.body.fitnessGoal;
    if (typeof normalizedGoal === 'string') {
      normalizedGoal = normalizedGoal.replace('_', '-');
    }

    const fieldsToUpdate = {
      name: req.body.name,
      phone: req.body.phone,
      age: req.body.age,
      height: req.body.height,
      weight: req.body.weight,
      fitnessGoal: normalizedGoal,
      accidentHistory: req.body.accidentHistory,
      allergies: req.body.allergies
    };

    // Remove undefined fields
    Object.keys(fieldsToUpdate).forEach(key =>
      fieldsToUpdate[key] === undefined && delete fieldsToUpdate[key]
    );

    // Recompute BMI if height or weight is being updated (or exists currently)
    const nextHeight = fieldsToUpdate.height ?? current?.height;
    const nextWeight = fieldsToUpdate.weight ?? current?.weight;
    if (typeof nextHeight === 'number' && typeof nextWeight === 'number' && nextHeight > 0) {
      const bmi = nextWeight / Math.pow(nextHeight / 100, 2);
      let bmiCategory = 'Normal weight';
      if (bmi < 18.5) bmiCategory = 'Underweight';
      else if (bmi < 25) bmiCategory = 'Normal weight';
      else if (bmi < 30) bmiCategory = 'Overweight';
      else bmiCategory = 'Obese';
      fieldsToUpdate.bmi = bmi;
      fieldsToUpdate.bmiCategory = bmiCategory;
    }

    const user = await User.findByIdAndUpdate(req.user.id, fieldsToUpdate, {
      new: true,
      runValidators: true
    });

    res.status(200).json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        age: user.age,
        height: user.height,
        weight: user.weight,
        bmi: user.bmi,
        bmiCategory: user.bmiCategory,
        fitnessGoal: user.fitnessGoal,
        accidentHistory: user.accidentHistory,
        allergies: user.allergies,
        preferences: user.preferences
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get user dashboard summary
// @route   GET /api/user/dashboard
// @access  Private
export const getDashboardSummary = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() - today.getDay());

    // Get today's progress
    const todayProgress = await Progress.findOne({
      user: userId,
      date: today
    });

    // Get this week's workout count
    const weeklyWorkouts = await Progress.countDocuments({
      user: userId,
      date: { $gte: weekStart },
      'workout.completed': true
    });

    // Get total workouts
    const totalWorkouts = await Workout.countDocuments({
      user: userId,
      isCompleted: true
    });

    // Get recent workouts
    const recentWorkouts = await Workout.find({
      user: userId
    })
    .sort({ createdAt: -1 })
    .limit(5)
    .select('title isCompleted totalCalories totalDuration createdAt');

    // Get recent diet plans
    const recentDiets = await DietPlan.find({
      user: userId
    })
    .sort({ scheduledFor: -1 })
    .limit(3)
    .select('title isCompleted plannedNutrition scheduledFor');

    res.status(200).json({
      success: true,
      dashboard: {
        todayStats: {
          caloriesBurned: todayProgress?.workout?.caloriesBurned || 0,
          caloriesConsumed: todayProgress?.nutrition?.caloriesConsumed || 0,
          workoutCompleted: todayProgress?.workout?.completed || false,
          mealsLogged: todayProgress?.nutrition?.mealsLogged || 0
        },
        weeklyStats: {
          workoutsCompleted: weeklyWorkouts,
          weeklyGoal: 5 // You can make this configurable
        },
        totalStats: {
          totalWorkouts,
          currentStreak: await calculateWorkoutStreak(userId)
        },
        recentActivity: {
          workouts: recentWorkouts,
          dietPlans: recentDiets
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get user statistics
// @route   GET /api/user/stats
// @access  Private
export const getUserStats = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const user = await User.findById(userId);

    // Get all-time statistics
    const allTimeStats = await Progress.aggregate([
      {
        $match: { user: new mongoose.Types.ObjectId(userId) }
      },
      {
        $group: {
          _id: null,
          totalDays: { $sum: 1 },
          totalWorkouts: { $sum: { $cond: ['$workout.completed', 1, 0] } },
          totalCaloriesBurned: { $sum: '$workout.caloriesBurned' },
          totalCaloriesConsumed: { $sum: '$nutrition.caloriesConsumed' },
          totalWorkoutDuration: { $sum: '$workout.duration' },
          averageWeight: { $avg: '$measurements.weight' },
          firstEntry: { $min: '$date' },
          lastEntry: { $max: '$date' }
        }
      }
    ]);

    const stats = allTimeStats[0] || {
      totalDays: 0,
      totalWorkouts: 0,
      totalCaloriesBurned: 0,
      totalCaloriesConsumed: 0,
      totalWorkoutDuration: 0,
      averageWeight: user.weight
    };

    // Calculate additional metrics
    const memberSince = user.createdAt;
    const daysActive = stats.totalDays;
    const workoutConsistency = daysActive > 0 ? Math.round((stats.totalWorkouts / daysActive) * 100) : 0;

    res.status(200).json({
      success: true,
      stats: {
        memberSince,
        daysActive,
        totalWorkouts: stats.totalWorkouts,
        totalCaloriesBurned: stats.totalCaloriesBurned,
        totalWorkoutHours: Math.round(stats.totalWorkoutDuration / 60),
        workoutConsistency,
        averageWeight: Math.round(stats.averageWeight * 10) / 10,
        currentBMI: user.bmi,
        fitnessGoal: user.fitnessGoal
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete user account
// @route   DELETE /api/user/account
// @access  Private
export const deleteUserAccount = async (req, res, next) => {
  try {
    const userId = req.user.id;

    // Delete all user data
    await Promise.all([
      User.findByIdAndDelete(userId),
      Progress.deleteMany({ user: userId }),
      Workout.deleteMany({ user: userId }),
      DietPlan.deleteMany({ user: userId }),
      ChatHistory.deleteMany({ user: userId })
    ]);

    res.status(200).json({
      success: true,
      message: 'Account deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get user activity timeline
// @route   GET /api/user/timeline
// @access  Private
export const getUserTimeline = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const days = parseInt(req.query.days) || 30;
    const endDate = new Date();
    const startDate = new Date(endDate.getTime() - days * 24 * 60 * 60 * 1000);

    // Get progress entries
    const progressEntries = await Progress.find({
      user: userId,
      date: { $gte: startDate, $lte: endDate }
    })
    .select('date workout nutrition wellness achievements')
    .sort({ date: -1 });

    // Get workouts
    const workouts = await Workout.find({
      user: userId,
      createdAt: { $gte: startDate, $lte: endDate }
    })
    .select('title isCompleted totalCalories createdAt')
    .sort({ createdAt: -1 });

    // Get diet plans
    const dietPlans = await DietPlan.find({
      user: userId,
      scheduledFor: { $gte: startDate, $lte: endDate }
    })
    .select('title isCompleted plannedNutrition scheduledFor')
    .sort({ scheduledFor: -1 });

    // Combine and format timeline
    const timeline = [];

    progressEntries.forEach(entry => {
      if (entry.workout?.completed) {
        timeline.push({
          type: 'workout_completed',
          date: entry.date,
          data: {
            duration: entry.workout.duration,
            caloriesBurned: entry.workout.caloriesBurned
          }
        });
      }

      if (entry.achievements && entry.achievements.length > 0) {
        entry.achievements.forEach(achievement => {
          timeline.push({
            type: 'achievement',
            date: entry.date,
            data: achievement
          });
        });
      }
    });

    workouts.forEach(workout => {
      if (workout.isCompleted) {
        timeline.push({
          type: 'workout_created',
          date: workout.createdAt,
          data: {
            title: workout.title,
            totalCalories: workout.totalCalories
          }
        });
      }
    });

    dietPlans.forEach(diet => {
      timeline.push({
        type: 'diet_plan',
        date: diet.scheduledFor,
        data: {
          title: diet.title,
          isCompleted: diet.isCompleted
        }
      });
    });

    // Sort timeline by date
    timeline.sort((a, b) => new Date(b.date) - new Date(a.date));

    res.status(200).json({
      success: true,
      timeline: timeline.slice(0, 50) // Limit to 50 most recent entries
    });
  } catch (error) {
    next(error);
  }
};

// Helper function to calculate workout streak
async function calculateWorkoutStreak(userId) {
  const progressEntries = await Progress.find({
    user: userId,
    'workout.completed': true
  })
  .select('date')
  .sort({ date: -1 });

  if (progressEntries.length === 0) return 0;

  let streak = 0;
  let currentDate = new Date();
  currentDate.setHours(0, 0, 0, 0);

  for (const entry of progressEntries) {
    const entryDate = new Date(entry.date);
    entryDate.setHours(0, 0, 0, 0);

    const daysDiff = Math.floor((currentDate - entryDate) / (1000 * 60 * 60 * 24));

    if (daysDiff === streak) {
      streak++;
      currentDate.setDate(currentDate.getDate() - 1);
    } else if (daysDiff > streak) {
      break;
    }
  }

  return streak;
}
