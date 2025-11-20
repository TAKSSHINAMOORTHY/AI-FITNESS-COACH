import mongoose from 'mongoose';

const progressSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: true
  },
  date: {
    type: Date,
    required: true,
    default: Date.now
  },
  measurements: {
    weight: { type: Number, min: 0 },
    bodyFatPercentage: { type: Number, min: 0, max: 100 },
    muscleMass: { type: Number, min: 0 },
    waistCircumference: { type: Number, min: 0 },
    chestCircumference: { type: Number, min: 0 },
    armCircumference: { type: Number, min: 0 },
    thighCircumference: { type: Number, min: 0 }
  },
  workout: {
    completed: { type: Boolean, default: false },
    workoutId: { type: mongoose.Schema.ObjectId, ref: 'Workout' },
    duration: { type: Number, default: 0 }, // in minutes
    caloriesBurned: { type: Number, default: 0 },
    exercisesCompleted: { type: Number, default: 0 },
    totalExercises: { type: Number, default: 0 },
    difficulty: { type: String, enum: ['easy', 'moderate', 'hard'] },
    rating: { type: Number, min: 1, max: 5 },
    notes: { type: String, maxlength: 500 }
  },
  nutrition: {
    caloriesConsumed: { type: Number, default: 0 },
    protein: { type: Number, default: 0 },
    carbs: { type: Number, default: 0 },
    fats: { type: Number, default: 0 },
    fiber: { type: Number, default: 0 },
    water: { type: Number, default: 0 }, // in ml
    mealsLogged: { type: Number, default: 0 },
    targetMet: { type: Boolean, default: false }
  },
  wellness: {
    sleepHours: { type: Number, min: 0, max: 24 },
    sleepQuality: { type: Number, min: 1, max: 10 },
    stressLevel: { type: Number, min: 1, max: 10 },
    energyLevel: { type: Number, min: 1, max: 10 },
    mood: { type: String, enum: ['excellent', 'good', 'fair', 'poor'] },
    hydration: { type: Number, min: 1, max: 10 }
  },
  goals: {
    weeklyWorkoutTarget: { type: Number, default: 3 },
    weeklyWorkoutsCompleted: { type: Number, default: 0 },
    calorieTarget: { type: Number },
    weightTarget: { type: Number },
    targetDate: { type: Date }
  },
  achievements: [{
    type: String,
    unlockedAt: { type: Date, default: Date.now },
    description: String
  }],
  photos: [{
    url: String,
    type: { type: String, enum: ['progress', 'before', 'after'] },
    uploadedAt: { type: Date, default: Date.now }
  }],
  notes: {
    type: String,
    maxlength: 1000
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for BMI calculation
progressSchema.virtual('bmi').get(function() {
  if (!this.measurements.weight || !this.user.height) return null;
  return (this.measurements.weight / Math.pow(this.user.height / 100, 2)).toFixed(1);
});

// Virtual for weekly progress
progressSchema.virtual('weeklyProgress').get(function() {
  const weekStart = new Date(this.date);
  weekStart.setDate(weekStart.getDate() - weekStart.getDay());

  return {
    week: weekStart,
    workoutsCompleted: this.goals.weeklyWorkoutsCompleted,
    workoutTarget: this.goals.weeklyWorkoutTarget,
    completion: (this.goals.weeklyWorkoutsCompleted / this.goals.weeklyWorkoutTarget) * 100
  };
});

// Virtual for calorie balance
progressSchema.virtual('calorieBalance').get(function() {
  return this.nutrition.caloriesConsumed - this.workout.caloriesBurned;
});

// Static method to get progress for date range
progressSchema.statics.getProgressRange = function(userId, startDate, endDate) {
  return this.find({
    user: userId,
    date: {
      $gte: startDate,
      $lte: endDate
    }
  }).sort({ date: 1 });
};

// Static method to get weekly summary
progressSchema.statics.getWeeklySummary = function(userId, weekStart) {
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);

  return this.aggregate([
    {
      $match: {
        user: mongoose.Types.ObjectId(userId),
        date: { $gte: weekStart, $lt: weekEnd }
      }
    },
    {
      $group: {
        _id: null,
        totalWorkouts: { $sum: { $cond: ['$workout.completed', 1, 0] } },
        totalCaloriesBurned: { $sum: '$workout.caloriesBurned' },
        totalCaloriesConsumed: { $sum: '$nutrition.caloriesConsumed' },
        averageSleep: { $avg: '$wellness.sleepHours' },
        averageStress: { $avg: '$wellness.stressLevel' },
        averageEnergy: { $avg: '$wellness.energyLevel' }
      }
    }
  ]);
};

// Static method to get monthly trends
progressSchema.statics.getMonthlyTrends = function(userId, year, month) {
  const startDate = new Date(year, month - 1, 1);
  const endDate = new Date(year, month, 0);

  return this.aggregate([
    {
      $match: {
        user: mongoose.Types.ObjectId(userId),
        date: { $gte: startDate, $lte: endDate }
      }
    },
    {
      $group: {
        _id: { $dayOfMonth: '$date' },
        weight: { $last: '$measurements.weight' },
        caloriesBurned: { $sum: '$workout.caloriesBurned' },
        caloriesConsumed: { $sum: '$nutrition.caloriesConsumed' },
        workoutsCompleted: { $sum: { $cond: ['$workout.completed', 1, 0] } }
      }
    },
    { $sort: { '_id': 1 } }
  ]);
};

// Instance method to add achievement
progressSchema.methods.addAchievement = function(achievement, description) {
  this.achievements.push({
    type: achievement,
    description: description,
    unlockedAt: new Date()
  });
  return this.save();
};

// Pre-save middleware to check achievements
progressSchema.pre('save', function(next) {
  // Check for workout streaks
  if (this.workout.completed && this.goals.weeklyWorkoutsCompleted >= 7) {
    if (!this.achievements.some(a => a.type === 'week_warrior')) {
      this.achievements.push({
        type: 'week_warrior',
        description: 'Completed 7 workouts in a week!',
        unlockedAt: new Date()
      });
    }
  }

  // Check for calorie goals
  if (this.nutrition.targetMet) {
    if (!this.achievements.some(a => a.type === 'nutrition_master')) {
      this.achievements.push({
        type: 'nutrition_master',
        description: 'Met your daily nutrition goals!',
        unlockedAt: new Date()
      });
    }
  }

  next();
});

// Index for efficient queries
progressSchema.index({ user: 1, date: -1 });
progressSchema.index({ 'workout.completed': 1, date: -1 });
progressSchema.index({ date: 1 });

export default mongoose.model('Progress', progressSchema);
