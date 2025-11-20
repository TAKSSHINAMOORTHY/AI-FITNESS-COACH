import mongoose from 'mongoose';

const exerciseSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  type: {
    type: String,
    required: true,
    enum: ['Cardio', 'Strength', 'Flexibility', 'Full Body', 'Upper Body', 'Lower Body', 'Core']
  },
  sets: {
    type: Number,
    required: true,
    min: 1
  },
  reps: {
    type: String,
    required: true
  },
  calories: {
    type: Number,
    required: true,
    min: 0
  },
  duration: {
    type: Number, // in minutes
    default: 0
  },
  instructions: {
    type: String,
    default: ''
  },
  modifications: [{
    condition: String, // e.g., "knee injury", "back injury"
    modification: String
  }]
});

const workoutSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: true
  },
  title: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    default: ''
  },
  fitnessGoal: {
    type: String,
    required: true,
    enum: ['weight-loss', 'muscle-gain', 'maintenance', 'endurance', 'strength']
  },
  difficulty: {
    type: String,
    enum: ['beginner', 'intermediate', 'advanced'],
    default: 'beginner'
  },
  exercises: [exerciseSchema],
  totalDuration: {
    type: Number, // in minutes
    required: true
  },
  totalCalories: {
    type: Number,
    required: true
  },
  tags: [{
    type: String,
    trim: true
  }],
  isCompleted: {
    type: Boolean,
    default: false
  },
  completedAt: {
    type: Date
  },
  completedExercises: [{
    exerciseId: mongoose.Schema.ObjectId,
    completedAt: Date,
    actualSets: Number,
    actualReps: String,
    notes: String
  }],
  rating: {
    type: Number,
    min: 1,
    max: 5
  },
  feedback: {
    type: String,
    maxlength: 500
  },
  scheduledFor: {
    type: Date
  },
  aiGenerated: {
    type: Boolean,
    default: false
  },
  aiPrompt: {
    type: String // Store the original AI prompt for reference
  },
  modifications: {
    injuryConsiderations: [String],
    equipmentUsed: [String],
    customizations: String
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for completion percentage
workoutSchema.virtual('completionPercentage').get(function() {
  if (this.exercises.length === 0) return 0;
  return Math.round((this.completedExercises.length / this.exercises.length) * 100);
});

// Virtual for estimated duration based on exercises
workoutSchema.virtual('estimatedDuration').get(function() {
  return this.exercises.reduce((total, exercise) => {
    return total + (exercise.duration || 5); // default 5 minutes per exercise
  }, 0);
});

// Pre-save middleware to calculate totals
workoutSchema.pre('save', function(next) {
  if (this.exercises && this.exercises.length > 0) {
    this.totalCalories = this.exercises.reduce((total, exercise) => total + exercise.calories, 0);
    this.totalDuration = this.exercises.reduce((total, exercise) => total + (exercise.duration || 5), 0);
  }
  next();
});

// Instance method to mark workout as completed
workoutSchema.methods.markCompleted = function() {
  this.isCompleted = true;
  this.completedAt = new Date();
  return this.save();
};

// Instance method to add completed exercise
workoutSchema.methods.addCompletedExercise = function(exerciseId, data) {
  const existingIndex = this.completedExercises.findIndex(
    ce => ce.exerciseId.toString() === exerciseId.toString()
  );

  if (existingIndex >= 0) {
    this.completedExercises[existingIndex] = { ...this.completedExercises[existingIndex], ...data };
  } else {
    this.completedExercises.push({
      exerciseId,
      completedAt: new Date(),
      ...data
    });
  }

  return this.save();
};

// Static method to get workouts by goal
workoutSchema.statics.getByGoal = function(goal, limit = 10) {
  return this.find({ fitnessGoal: goal, aiGenerated: true })
    .sort({ createdAt: -1 })
    .limit(limit);
};

// Index for efficient queries
workoutSchema.index({ user: 1, createdAt: -1 });
workoutSchema.index({ fitnessGoal: 1, aiGenerated: 1 });
workoutSchema.index({ scheduledFor: 1 });

export default mongoose.model('Workout', workoutSchema);
