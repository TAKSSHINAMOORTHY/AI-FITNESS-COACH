import Progress from '../models/Progress.js';
import Workout from '../models/Workout.js';
import DietPlan from '../models/DietPlan.js';
import User from '../models/User.js';
import mongoose from 'mongoose';
import moment from 'moment';

// @desc    Get dashboard analytics
// @route   GET /api/analytics/dashboard
// @access  Private
export const getDashboardAnalytics = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const thirtyDaysAgo = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);

    // Get today's progress
    const todayProgress = await Progress.findOne({
      user: userId,
      date: today
    });

    // Get weekly workout count
    const weekStart = moment().startOf('week').toDate();
    const weekEnd = moment().endOf('week').toDate();

    const weeklyWorkouts = await Progress.countDocuments({
      user: userId,
      date: { $gte: weekStart, $lte: weekEnd },
      'workout.completed': true
    });

    // Get total workouts completed
    const totalWorkouts = await Progress.countDocuments({
      user: userId,
      'workout.completed': true
    });

    // Get 30-day statistics
    const monthlyStats = await Progress.aggregate([
      {
        $match: {
          user: new mongoose.Types.ObjectId(userId),
          date: { $gte: thirtyDaysAgo, $lte: today }
        }
      },
      {
        $group: {
          _id: null,
          totalCaloriesBurned: { $sum: '$workout.caloriesBurned' },
          totalCaloriesConsumed: { $sum: '$nutrition.caloriesConsumed' },
          workoutDays: { $sum: { $cond: ['$workout.completed', 1, 0] } },
          averageWeight: { $avg: '$measurements.weight' },
          averageSleep: { $avg: '$wellness.sleepHours' }
        }
      }
    ]);

    const stats = monthlyStats[0] || {
      totalCaloriesBurned: 0,
      totalCaloriesConsumed: 0,
      workoutDays: 0,
      averageWeight: 0,
      averageSleep: 0
    };

    // Get user's initial weight for comparison
    const user = await User.findById(userId);
    const initialWeight = user?.weight || 0;

    res.status(200).json({
      success: true,
      analytics: {
        today: {
          caloriesBurned: todayProgress?.workout?.caloriesBurned || 0,
          caloriesConsumed: todayProgress?.nutrition?.caloriesConsumed || 0,
          workoutCompleted: todayProgress?.workout?.completed || false,
          mealsLogged: todayProgress?.nutrition?.mealsLogged || 0,
          waterIntake: todayProgress?.wellness?.waterIntake || 0,
          sleepHours: todayProgress?.wellness?.sleepHours || 0
        },
        weekly: {
          workoutsCompleted: weeklyWorkouts || 0,
          weeklyGoal: 5, // Default goal
          progressPercentage: Math.min((weeklyWorkouts / 5) * 100, 100) || 0
        },
        monthly: {
          totalWorkouts: totalWorkouts || 0,
          totalCaloriesBurned: stats.totalCaloriesBurned || 0,
          totalCaloriesConsumed: stats.totalCaloriesConsumed || 0,
          workoutDays: stats.workoutDays || 0,
          averageWeight: stats.averageWeight || initialWeight || 0,
          averageSleep: stats.averageSleep || 0,
          weightChange: (stats.averageWeight || initialWeight) - initialWeight || 0
        },
        streaks: {
          currentWorkoutStreak: await calculateWorkoutStreak(userId) || 0,
          longestWorkoutStreak: await calculateLongestStreak(userId) || 0
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get calorie chart data
// @route   GET /api/analytics/calories
// @access  Private
export const getCalorieChartData = async (req, res, next) => {
  try {
    const userId = req.user.id;
  const days = parseInt(req.query.days) || 7;
  const endDate = new Date();
  endDate.setHours(23, 59, 59, 999);
  // Inclusive window of exactly `days` entries: subtract (days - 1) days
  const startDate = new Date(endDate.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
  startDate.setHours(0, 0, 0, 0);

    const calorieData = await Progress.find({
      user: userId,
      date: { $gte: startDate, $lte: endDate }
    })
    .select('date workout.caloriesBurned nutrition.caloriesConsumed')
    .sort({ date: 1 });

    // Build a lookup keyed by local-midnight timestamp to avoid timezone drift
    const dayKey = (d) => {
      const x = new Date(d);
      x.setHours(0, 0, 0, 0);
      return x.getTime();
    };
    const byDay = new Map();
    for (const entry of calorieData) {
      byDay.set(dayKey(entry.date), entry);
    }

    // Local date formatter (YYYY-MM-DD) to avoid UTC date shift
    const fmtLocal = (d) => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    };

    // Create a complete dataset with zeros for missing days, keyed by local dates
    const chartData = [];
    const currentDate = new Date(startDate);
    while (currentDate <= endDate) {
      const key = dayKey(currentDate);
      const dataForDay = byDay.get(key);
      const dateStr = fmtLocal(new Date(currentDate));
      chartData.push({
        date: dateStr,
        caloriesBurned: dataForDay?.workout?.caloriesBurned || 0,
        caloriesConsumed: dataForDay?.nutrition?.caloriesConsumed || 0,
        netCalories: (dataForDay?.nutrition?.caloriesConsumed || 0) - (dataForDay?.workout?.caloriesBurned || 0)
      });
      currentDate.setDate(currentDate.getDate() + 1);
    }

    res.status(200).json({
      success: true,
      chartData,
      summary: {
        totalDays: chartData.length,
        avgCaloriesBurned: Math.round((chartData.reduce((sum, day) => sum + day.caloriesBurned, 0) / chartData.length) || 0),
        avgCaloriesConsumed: Math.round((chartData.reduce((sum, day) => sum + day.caloriesConsumed, 0) / chartData.length) || 0),
        totalCaloriesBurned: chartData.reduce((sum, day) => sum + day.caloriesBurned, 0) || 0,
        totalCaloriesConsumed: chartData.reduce((sum, day) => sum + day.caloriesConsumed, 0) || 0
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get workout progress chart data
// @route   GET /api/analytics/workout-progress
// @access  Private
export const getWorkoutProgressData = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const months = parseInt(req.query.months) || 6;
    const endDate = new Date();
    const startDate = new Date(endDate.getFullYear(), endDate.getMonth() - months, 1);

    const workoutData = await Progress.aggregate([
      {
        $match: {
          user: new mongoose.Types.ObjectId(userId),
          date: { $gte: startDate, $lte: endDate }
        }
      },
      {
        $group: {
          _id: {
            year: { $year: '$date' },
            month: { $month: '$date' }
          },
          totalWorkouts: { $sum: { $cond: ['$workout.completed', 1, 0] } },
          totalCaloriesBurned: { $sum: '$workout.caloriesBurned' },
          averageDuration: { $avg: '$workout.duration' }
        }
      },
      {
        $sort: { '_id.year': 1, '_id.month': 1 }
      }
    ]);

    const chartData = workoutData.map(entry => ({
      month: `${entry._id.year}-${entry._id.month.toString().padStart(2, '0')}`,
      totalWorkouts: entry.totalWorkouts,
      totalCaloriesBurned: entry.totalCaloriesBurned,
      averageDuration: Math.round(entry.averageDuration || 0)
    }));

    res.status(200).json({
      success: true,
      chartData
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get weight trend data
// @route   GET /api/analytics/weight-trend
// @access  Private
export const getWeightTrendData = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const days = parseInt(req.query.days) || 30;
    const endDate = new Date();
    const startDate = new Date(endDate.getTime() - days * 24 * 60 * 60 * 1000);

    // Get user's initial weight
    const user = await User.findById(userId);
    const initialWeight = user?.weight || 0;
    const userHeight = user?.height || 170; // Default height for BMI calculation

    const weightData = await Progress.find({
      user: userId,
      date: { $gte: startDate, $lte: endDate },
      'measurements.weight': { $exists: true, $ne: null }
    })
    .select('date measurements.weight')
    .sort({ date: 1 });

    // If no weight data exists, create initial entry with user's starting weight
    let chartData = [];

    if (weightData.length === 0 && initialWeight > 0) {
      chartData = [{
        date: startDate.toISOString().split('T')[0],
        weight: initialWeight,
        bmi: calculateBMI(initialWeight, userHeight)
      }];
    } else {
      chartData = weightData.map(entry => ({
        date: entry.date.toISOString().split('T')[0],
        weight: entry.measurements.weight || initialWeight,
        bmi: calculateBMI(entry.measurements.weight || initialWeight, userHeight)
      }));
    }

    // Calculate trend
    const weightChange = chartData.length > 1
      ? chartData[chartData.length - 1].weight - chartData[0].weight
      : 0;

    res.status(200).json({
      success: true,
      chartData,
      summary: {
        startWeight: chartData[0]?.weight || initialWeight,
        currentWeight: chartData[chartData.length - 1]?.weight || initialWeight,
        weightChange: Math.round(weightChange * 10) / 10,
        totalEntries: chartData.length,
        trend: weightChange > 0 ? 'increasing' : weightChange < 0 ? 'decreasing' : 'stable'
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get nutrition breakdown
// @route   GET /api/analytics/nutrition
// @access  Private
export const getNutritionBreakdown = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const days = parseInt(req.query.days) || 7;
    const endDate = new Date();
    const startDate = new Date(endDate.getTime() - days * 24 * 60 * 60 * 1000);

    const nutritionData = await Progress.aggregate([
      {
        $match: {
          user: new mongoose.Types.ObjectId(userId),
          date: { $gte: startDate, $lte: endDate }
        }
      },
      {
        $group: {
          _id: null,
          totalCalories: { $sum: '$nutrition.caloriesConsumed' },
          totalProtein: { $sum: '$nutrition.protein' },
          totalCarbs: { $sum: '$nutrition.carbs' },
          totalFats: { $sum: '$nutrition.fats' },
          days: { $sum: 1 }
        }
      }
    ]);

    const result = nutritionData[0] || {
      totalCalories: 0,
      totalProtein: 0,
      totalCarbs: 0,
      totalFats: 0,
      days: 0
    };

    const averages = {
      avgCalories: result.days > 0 ? Math.round(result.totalCalories / result.days) : 0,
      avgProtein: result.days > 0 ? Math.round(result.totalProtein / result.days) : 0,
      avgCarbs: result.days > 0 ? Math.round(result.totalCarbs / result.days) : 0,
      avgFats: result.days > 0 ? Math.round(result.totalFats / result.days) : 0
    };

    // Calculate macro percentages
    const totalMacroCalories = (averages.avgProtein * 4) + (averages.avgCarbs * 4) + (averages.avgFats * 9);
    const macroBreakdown = {
      proteinPercent: totalMacroCalories > 0 ? Math.round((averages.avgProtein * 4 / totalMacroCalories) * 100) : 0,
      carbsPercent: totalMacroCalories > 0 ? Math.round((averages.avgCarbs * 4 / totalMacroCalories) * 100) : 0,
      fatsPercent: totalMacroCalories > 0 ? Math.round((averages.avgFats * 9 / totalMacroCalories) * 100) : 0
    };

    res.status(200).json({
      success: true,
      nutritionBreakdown: {
        ...averages,
        ...macroBreakdown,
        totalDays: result.days
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get fitness goal progress
// @route   GET /api/analytics/goal-progress
// @access  Private
export const getGoalProgress = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const user = await User.findById(userId);
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    // Get progress based on fitness goal
    let goalMetrics = {};

    switch (user.fitnessGoal) {
      case 'weight-loss':
        const weightProgress = await Progress.find({
          user: userId,
          'measurements.weight': { $exists: true },
          date: { $gte: thirtyDaysAgo }
        })
        .select('date measurements.weight')
        .sort({ date: 1 });

        if (weightProgress.length >= 2) {
          const startWeight = weightProgress[0].measurements.weight;
          const currentWeight = weightProgress[weightProgress.length - 1].measurements.weight;
          goalMetrics = {
            startWeight,
            currentWeight,
            weightLost: startWeight - currentWeight,
            progressPercent: Math.min(100, Math.max(0, ((startWeight - currentWeight) / (startWeight * 0.1)) * 100))
          };
        }
        break;

      case 'muscle-gain':
        const muscleProgress = await Progress.aggregate([
          {
            $match: {
              user: new mongoose.Types.ObjectId(userId),
              date: { $gte: thirtyDaysAgo },
              'workout.completed': true
            }
          },
          {
            $group: {
              _id: null,
              totalWorkouts: { $sum: 1 },
              totalDuration: { $sum: '$workout.duration' },
              averageRating: { $avg: '$workout.rating' }
            }
          }
        ]);

        goalMetrics = muscleProgress[0] || {
          totalWorkouts: 0,
          totalDuration: 0,
          averageRating: 0
        };
        break;

      case 'endurance':
        const enduranceProgress = await Progress.aggregate([
          {
            $match: {
              user: new mongoose.Types.ObjectId(userId),
              date: { $gte: thirtyDaysAgo },
              'workout.completed': true
            }
          },
          {
            $group: {
              _id: null,
              totalDuration: { $sum: '$workout.duration' },
              totalCaloriesBurned: { $sum: '$workout.caloriesBurned' },
              avgDuration: { $avg: '$workout.duration' }
            }
          }
        ]);

        goalMetrics = enduranceProgress[0] || {
          totalDuration: 0,
          totalCaloriesBurned: 0,
          avgDuration: 0
        };
        break;

      default:
        goalMetrics = { message: 'Goal progress tracking not specified for this goal type' };
    }

    res.status(200).json({
      success: true,
      goal: user.fitnessGoal,
      progress: goalMetrics
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get achievement statistics
// @route   GET /api/analytics/achievements
// @access  Private
export const getAchievementStats = async (req, res, next) => {
  try {
    const userId = req.user.id;

    const achievementStats = await Progress.aggregate([
      {
        $match: {
          user: new mongoose.Types.ObjectId(userId),
          achievements: { $exists: true, $ne: [] }
        }
      },
      {
        $unwind: '$achievements'
      },
      {
        $group: {
          _id: '$achievements.type',
          count: { $sum: 1 },
          latestUnlocked: { $max: '$achievements.unlockedAt' },
          descriptions: { $push: '$achievements.description' }
        }
      },
      {
        $sort: { count: -1 }
      }
    ]);

    const totalAchievements = achievementStats.reduce((sum, stat) => sum + stat.count, 0);

    res.status(200).json({
      success: true,
      achievementStats: {
        total: totalAchievements,
        byType: achievementStats,
        recentAchievements: achievementStats
          .sort((a, b) => new Date(b.latestUnlocked) - new Date(a.latestUnlocked))
          .slice(0, 5)
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get comprehensive health report
// @route   GET /api/analytics/health-report
// @access  Private
export const getHealthReport = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const user = await User.findById(userId);
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    // Get comprehensive health data
    const healthData = await Progress.aggregate([
      {
        $match: {
          user: new mongoose.Types.ObjectId(userId),
          date: { $gte: thirtyDaysAgo }
        }
      },
      {
        $group: {
          _id: null,
          totalDays: { $sum: 1 },
          workoutDays: { $sum: { $cond: ['$workout.completed', 1, 0] } },
          totalCaloriesBurned: { $sum: '$workout.caloriesBurned' },
          totalCaloriesConsumed: { $sum: '$nutrition.caloriesConsumed' },
          avgSleep: { $avg: '$wellness.sleepHours' },
          avgStress: { $avg: '$wellness.stressLevel' },
          avgEnergy: { $avg: '$wellness.energyLevel' },
          avgWeight: { $avg: '$measurements.weight' }
        }
      }
    ]);

    const result = healthData[0] || {};
    const workoutConsistency = result.totalDays > 0 ? (result.workoutDays / result.totalDays) * 100 : 0;
    const calorieBalance = result.totalCaloriesConsumed - result.totalCaloriesBurned;

    const healthScore = calculateHealthScore({
      workoutConsistency,
      sleepQuality: result.avgSleep >= 7 ? 100 : (result.avgSleep / 7) * 100,
      stressLevel: result.avgStress ? (10 - result.avgStress) * 10 : 100,
      energyLevel: result.avgEnergy ? result.avgEnergy * 10 : 0,
      calorieBalance: Math.abs(calorieBalance) < 300 ? 100 : Math.max(0, 100 - Math.abs(calorieBalance) / 10)
    });

    res.status(200).json({
      success: true,
      healthReport: {
        overview: {
          healthScore: Math.round(healthScore),
          period: '30 days',
          currentBMI: user.bmi,
          fitnessGoal: user.fitnessGoal
        },
        fitness: {
          workoutDays: result.workoutDays || 0,
          workoutConsistency: Math.round(workoutConsistency),
          totalCaloriesBurned: result.totalCaloriesBurned || 0
        },
        nutrition: {
          totalCaloriesConsumed: result.totalCaloriesConsumed || 0,
          calorieBalance: Math.round(calorieBalance),
          avgDailyCalories: result.totalDays > 0 ? Math.round(result.totalCaloriesConsumed / result.totalDays) : 0
        },
        wellness: {
          avgSleep: Math.round((result.avgSleep || 0) * 10) / 10,
          avgStress: Math.round((result.avgStress || 0) * 10) / 10,
          avgEnergy: Math.round((result.avgEnergy || 0) * 10) / 10
        },
        recommendations: generateHealthRecommendations(result, user.fitnessGoal)
      }
    });
  } catch (error) {
    next(error);
  }
};

// Helper function to calculate BMI
function calculateBMI(weight, height) {
  if (!weight || !height || weight <= 0 || height <= 0) return 0;
  const heightInMeters = height / 100;
  return Math.round((weight / (heightInMeters * heightInMeters)) * 10) / 10;
}

// Helper function to calculate health score
function calculateHealthScore({ workoutConsistency, sleepQuality, stressLevel, energyLevel, calorieBalance }) {
  const weights = {
    workout: 0.3,
    sleep: 0.25,
    stress: 0.2,
    energy: 0.15,
    calories: 0.1
  };

  return (
    workoutConsistency * weights.workout +
    sleepQuality * weights.sleep +
    stressLevel * weights.stress +
    energyLevel * weights.energy +
    calorieBalance * weights.calories
  );
}

// Helper function to generate health recommendations
function generateHealthRecommendations(data, goal) {
  const recommendations = [];

  if ((data.workoutDays || 0) < 15) {
    recommendations.push('Increase workout frequency to at least 4-5 times per week');
  }

  if ((data.avgSleep || 0) < 7) {
    recommendations.push('Aim for 7-9 hours of sleep per night for better recovery');
  }

  if ((data.avgStress || 0) > 7) {
    recommendations.push('Consider stress management techniques like meditation or yoga');
  }

  if ((data.avgEnergy || 0) < 6) {
    recommendations.push('Focus on balanced nutrition and adequate hydration');
  }

  const calorieBalance = (data.totalCaloriesConsumed || 0) - (data.totalCaloriesBurned || 0);
  if (goal === 'weight-loss' && calorieBalance > 0) {
    recommendations.push('Create a moderate calorie deficit through diet and exercise');
  } else if (goal === 'muscle-gain' && calorieBalance < 300) {
    recommendations.push('Increase caloric intake to support muscle growth');
  }

  return recommendations;
}

// Helper function to calculate current workout streak
async function calculateWorkoutStreak(userId) {
  try {
    const progressEntries = await Progress.find({
      user: userId,
      'workout.completed': true
    })
    .select('date')
    .sort({ date: -1 })
    .limit(365); // Look at last year max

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
  } catch (error) {
    console.error('Error calculating workout streak:', error);
    return 0;
  }
}

// Helper function to calculate longest workout streak
async function calculateLongestStreak(userId) {
  try {
    const progressEntries = await Progress.find({
      user: userId,
      'workout.completed': true
    })
    .select('date')
    .sort({ date: 1 }); // Ascending order

    if (progressEntries.length === 0) return 0;

    let longestStreak = 0;
    let currentStreak = 1;
    let prevDate = new Date(progressEntries[0].date);

    for (let i = 1; i < progressEntries.length; i++) {
      const currentDate = new Date(progressEntries[i].date);
      const daysDiff = Math.floor((currentDate - prevDate) / (1000 * 60 * 60 * 24));

      if (daysDiff === 1) {
        currentStreak++;
      } else {
        longestStreak = Math.max(longestStreak, currentStreak);
        currentStreak = 1;
      }

      prevDate = currentDate;
    }

    return Math.max(longestStreak, currentStreak);
  } catch (error) {
    console.error('Error calculating longest streak:', error);
    return 0;
  }
}
