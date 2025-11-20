import Workout from '../models/Workout.js';
import User from '../models/User.js';
import aiService from '../services/aiService.js';
import mongoose from 'mongoose';

// @desc    Generate AI workout recommendation
// @route   POST /api/workout/generate
// @access  Private
export const generateWorkout = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);

    const userProfile = {
      fitnessGoal: user.fitnessGoal,
      accidentHistory: user.accidentHistory,
      age: user.age,
      bmi: user.bmi,
      bmiCategory: user.bmiCategory,
      weight: user.weight,
      height: user.height
    };

    // Generate workout using AI service
    const aiWorkout = await aiService.generateWorkout(userProfile);

    // Create workout in database
    const workout = await Workout.create({
      user: req.user.id,
      title: aiWorkout.title,
      description: aiWorkout.description,
      fitnessGoal: user.fitnessGoal,
      difficulty: aiWorkout.difficulty || 'beginner',
      exercises: aiWorkout.exercises,
      totalDuration: aiWorkout.totalDuration,
      totalCalories: aiWorkout.exercises?.reduce((sum, ex) => sum + (ex.calories || 0), 0) || 0,
      aiGenerated: true,
      aiPrompt: `Generate workout for ${user.fitnessGoal} goal with BMI ${user.bmi}`,
      modifications: aiWorkout.modifications || {}
    });

    res.status(201).json({
      success: true,
      workout
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create workout (manual)
// @route   POST /api/workout
// @access  Private
export const createWorkout = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    const {
      title,
      description,
      duration,
      difficulty = 'beginner',
      exercises = []
    } = req.body;

    const mappedExercises = (exercises || []).map((ex) => {
      const name = ex.name || 'Exercise';
      const isCardio = typeof ex.duration === 'number' && ex.duration > 0 || /run|cardio|cycle|jump/i.test(name);
      const type = isCardio ? 'Cardio' : (/squat|press|deadlift|push|pull|burpee|bench|curl/i.test(name) ? 'Strength' : 'Full Body');
      const sets = typeof ex.sets === 'number' && ex.sets > 0 ? ex.sets : 1;
      const reps = ex.reps !== undefined && ex.reps !== null ? String(ex.reps) : (isCardio ? 'N/A' : '10');
      const durationMin = typeof ex.duration === 'number' ? ex.duration : 0;
      const calories = (typeof ex.caloriesPerMinute === 'number' && durationMin > 0)
        ? Math.round(ex.caloriesPerMinute * durationMin)
        : (typeof ex.calories === 'number' ? ex.calories : 0);
      return {
        name,
        type,
        sets,
        reps,
        calories,
        duration: durationMin,
        instructions: ex.instructions || ''
      };
    });
    const totalDuration = mappedExercises.reduce((s, ex) => s + (ex.duration || 0), 0) || (typeof duration === 'number' ? duration : 0);
    const totalCalories = mappedExercises.reduce((s, ex) => s + (ex.calories || 0), 0);

    const workout = await Workout.create({
      user: req.user.id,
      title: title || 'Workout',
      description: description || '',
      fitnessGoal: user.fitnessGoal,
      difficulty,
      exercises: mappedExercises,
      totalDuration,
      totalCalories,
      aiGenerated: false
    });

    res.status(201).json({ success: true, workout });
  } catch (error) {
    next(error);
  }
};

// @desc    Get user workouts
// @route   GET /api/workout
// @access  Private
export const getWorkouts = async (req, res, next) => {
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
      query.createdAt = {
        $gte: new Date(req.query.startDate),
        $lte: new Date(req.query.endDate)
      };
    }

    const workouts = await Workout.find(query)
      .sort({ createdAt: -1 })
      .skip(startIndex)
      .limit(limit);

    const total = await Workout.countDocuments(query);

    res.status(200).json({
      success: true,
      count: workouts.length,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      },
      workouts
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single workout
// @route   GET /api/workout/:id
// @access  Private
export const getWorkout = async (req, res, next) => {
  try {
    const workout = await Workout.findOne({
      _id: req.params.id,
      user: req.user.id
    });

    if (!workout) {
      return res.status(404).json({
        success: false,
        error: 'Workout not found'
      });
    }

    res.status(200).json({
      success: true,
      workout
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get today's workout
// @route   GET /api/workout/today
// @access  Private
export const getTodaysWorkout = async (req, res, next) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    let workout = await Workout.findOne({
      user: req.user.id,
      createdAt: { $gte: today, $lt: tomorrow }
    }).sort({ createdAt: -1 });

    // If no workout for today, generate one
    if (!workout) {
      const user = await User.findById(req.user.id);
      const userProfile = {
        fitnessGoal: user.fitnessGoal,
        accidentHistory: user.accidentHistory,
        age: user.age,
        bmi: user.bmi,
        bmiCategory: user.bmiCategory
      };

      const aiWorkout = await aiService.generateWorkout(userProfile);

      workout = await Workout.create({
        user: req.user.id,
        title: aiWorkout.title,
        description: aiWorkout.description,
        fitnessGoal: user.fitnessGoal,
        difficulty: aiWorkout.difficulty || 'beginner',
        exercises: aiWorkout.exercises,
        totalDuration: aiWorkout.totalDuration,
        totalCalories: aiWorkout.exercises?.reduce((sum, ex) => sum + (ex.calories || 0), 0) || 0,
        aiGenerated: true,
        modifications: aiWorkout.modifications || {}
      });
    }

    res.status(200).json({
      success: true,
      workout
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Complete workout
// @route   PUT /api/workout/:id/complete
// @access  Private
export const completeWorkout = async (req, res, next) => {
  try {
    const { rating, feedback } = req.body;

    const workout = await Workout.findOne({
      _id: req.params.id,
      user: req.user.id
    });

    if (!workout) {
      return res.status(404).json({
        success: false,
        error: 'Workout not found'
      });
    }

    workout.isCompleted = true;
    workout.completedAt = new Date();
    if (rating) workout.rating = rating;
    if (feedback) workout.feedback = feedback;

    await workout.save();

    res.status(200).json({
      success: true,
      workout
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Complete exercise
// @route   PUT /api/workout/:workoutId/exercise/:exerciseId/complete
// @access  Private
export const completeExercise = async (req, res, next) => {
  try {
    const { workoutId, exerciseId } = req.params;
    const { actualSets, actualReps, notes } = req.body;

    const workout = await Workout.findOne({
      _id: workoutId,
      user: req.user.id
    });

    if (!workout) {
      return res.status(404).json({
        success: false,
        error: 'Workout not found'
      });
    }

    await workout.addCompletedExercise(exerciseId, {
      actualSets,
      actualReps,
      notes
    });

    res.status(200).json({
      success: true,
      workout
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update workout
// @route   PUT /api/workout/:id
// @access  Private
export const updateWorkout = async (req, res, next) => {
  try {
    const workout = await Workout.findOneAndUpdate(
      { _id: req.params.id, user: req.user.id },
      req.body,
      { new: true, runValidators: true }
    );

    if (!workout) {
      return res.status(404).json({
        success: false,
        error: 'Workout not found'
      });
    }

    res.status(200).json({
      success: true,
      workout
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete workout
// @route   DELETE /api/workout/:id
// @access  Private
export const deleteWorkout = async (req, res, next) => {
  try {
    const workout = await Workout.findOneAndDelete({
      _id: req.params.id,
      user: req.user.id
    });

    if (!workout) {
      return res.status(404).json({
        success: false,
        error: 'Workout not found'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Workout deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get workout recommendations by goal
// @route   GET /api/workout/recommendations/:goal
// @access  Private
export const getWorkoutRecommendations = async (req, res, next) => {
  try {
    const { goal } = req.params;
    const limit = parseInt(req.query.limit, 10) || 5;

    const workouts = await Workout.getByGoal(goal, limit);

    res.status(200).json({
      success: true,
      count: workouts.length,
      workouts
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get workout statistics
// @route   GET /api/workout/stats
// @access  Private
export const getWorkoutStats = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const startDate = req.query.startDate ? new Date(req.query.startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const endDate = req.query.endDate ? new Date(req.query.endDate) : new Date();

    const stats = await Workout.aggregate([
      {
        $match: {
          user: mongoose.Types.ObjectId(userId),
          createdAt: { $gte: startDate, $lte: endDate }
        }
      },
      {
        $group: {
          _id: null,
          totalWorkouts: { $sum: 1 },
          completedWorkouts: { $sum: { $cond: ['$isCompleted', 1, 0] } },
          totalCaloriesBurned: { $sum: { $cond: ['$isCompleted', '$totalCalories', 0] } },
          totalDuration: { $sum: { $cond: ['$isCompleted', '$totalDuration', 0] } },
          averageRating: { $avg: '$rating' },
          favoriteGoal: { $push: '$fitnessGoal' }
        }
      }
    ]);

    const result = stats[0] || {
      totalWorkouts: 0,
      completedWorkouts: 0,
      totalCaloriesBurned: 0,
      totalDuration: 0,
      averageRating: 0
    };

    result.completionRate = result.totalWorkouts > 0 ?
      Math.round((result.completedWorkouts / result.totalWorkouts) * 100) : 0;

    res.status(200).json({
      success: true,
      stats: result
    });
  } catch (error) {
    next(error);
  }
};
