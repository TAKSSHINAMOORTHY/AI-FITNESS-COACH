import mongoose from 'mongoose';

const mealSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  type: {
    type: String,
    required: true,
    enum: ['Breakfast', 'Lunch', 'Dinner', 'Snack']
  },
  time: {
    type: String,
    required: true
  },
  calories: {
    type: Number,
    required: true,
    min: 0
  },
  macros: {
    protein: { type: Number, required: true, min: 0 },
    carbs: { type: Number, required: true, min: 0 },
    fats: { type: Number, required: true, min: 0 }
  },
  description: {
    type: String,
    required: true
  },
  ingredients: [{
    name: String,
    quantity: String,
    unit: String
  }],
  instructions: {
    type: String,
    default: ''
  },
  allergyAlternatives: [{
    allergen: String,
    alternative: String,
    description: String
  }],
  nutritionalBenefits: [String],
  preparationTime: {
    type: Number, // in minutes
    default: 15
  }
});

const dietPlanSchema = new mongoose.Schema({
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
    enum: ['weight-loss', 'muscle-gain', 'maintenance', 'endurance', 'strength', 'flexibility']
  },
  meals: [mealSchema],
  dailyTargets: {
    calories: { type: Number, required: true },
    protein: { type: Number, required: true },
    carbs: { type: Number, required: true },
    fats: { type: Number, required: true },
    fiber: { type: Number, default: 25 },
    water: { type: Number, default: 2000 } // in ml
  },
  restrictions: {
    allergies: [String],
    dietary: [String], // vegetarian, vegan, keto, etc.
    dislikes: [String]
  },
  isCompleted: {
    type: Boolean,
    default: false
  },
  completedAt: {
    type: Date
  },
  consumedMeals: [{
    mealId: mongoose.Schema.ObjectId,
    consumedAt: Date,
    actualCalories: Number,
    rating: { type: Number, min: 1, max: 5 },
    notes: String
  }],
  scheduledFor: {
    type: Date,
    default: Date.now
  },
  aiGenerated: {
    type: Boolean,
    default: false
  },
  aiPrompt: {
    type: String
  },
  customizations: {
    allergyModifications: [String],
    portionAdjustments: String,
    specialRequests: String
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for completion percentage
dietPlanSchema.virtual('completionPercentage').get(function() {
  if (this.meals.length === 0) return 0;
  return Math.round((this.consumedMeals.length / this.meals.length) * 100);
});

// Virtual for total daily nutrition
dietPlanSchema.virtual('actualNutrition').get(function() {
  // Sum using actualCalories if recorded; for macros, fall back to planned values
  let calories = 0, protein = 0, carbs = 0, fats = 0;
  this.consumedMeals.forEach((cm) => {
    const meal = this.meals.id(cm.mealId);
    if (meal) {
      calories += typeof cm.actualCalories === 'number' ? cm.actualCalories : (meal.calories || 0);
      protein += meal.macros?.protein || 0;
      carbs += meal.macros?.carbs || 0;
      fats += meal.macros?.fats || 0;
    }
  });
  return { calories, protein, carbs, fats };
});

// Virtual for planned daily nutrition
dietPlanSchema.virtual('plannedNutrition').get(function() {
  return {
    calories: this.meals.reduce((total, meal) => total + meal.calories, 0),
    protein: this.meals.reduce((total, meal) => total + meal.macros.protein, 0),
    carbs: this.meals.reduce((total, meal) => total + meal.macros.carbs, 0),
    fats: this.meals.reduce((total, meal) => total + meal.macros.fats, 0)
  };
});

// Instance method to mark diet plan as completed
dietPlanSchema.methods.markCompleted = function() {
  this.isCompleted = true;
  this.completedAt = new Date();
  return this.save();
};

// Instance method to add consumed meal
dietPlanSchema.methods.addConsumedMeal = function(mealId, data) {
  const existingIndex = this.consumedMeals.findIndex(
    cm => cm.mealId.toString() === mealId.toString()
  );

  if (existingIndex >= 0) {
    this.consumedMeals[existingIndex] = { ...this.consumedMeals[existingIndex], ...data };
  } else {
    this.consumedMeals.push({
      mealId,
      consumedAt: new Date(),
      ...data
    });
  }

  return this.save();
};

// Static method to get diet plans by goal
dietPlanSchema.statics.getByGoal = function(goal, limit = 10) {
  return this.find({ fitnessGoal: goal, aiGenerated: true })
    .sort({ createdAt: -1 })
    .limit(limit);
};

// Static method to get plans with allergy considerations
dietPlanSchema.statics.getByAllergies = function(allergies, goal) {
  const allergyArray = allergies.split(',').map(a => a.trim().toLowerCase());

  return this.find({
    fitnessGoal: goal,
    'restrictions.allergies': { $in: allergyArray }
  });
};

// Index for efficient queries
dietPlanSchema.index({ user: 1, createdAt: -1 });
dietPlanSchema.index({ fitnessGoal: 1, aiGenerated: 1 });
dietPlanSchema.index({ scheduledFor: 1 });

export default mongoose.model('DietPlan', dietPlanSchema);
