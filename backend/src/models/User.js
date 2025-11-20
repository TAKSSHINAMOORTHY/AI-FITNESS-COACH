import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Please add a name'],
    trim: true,
    maxlength: [50, 'Name cannot be more than 50 characters']
  },
  email: {
    type: String,
    required: [true, 'Please add an email'],
    unique: true,
    lowercase: true,
    match: [
      /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/,
      'Please add a valid email'
    ]
  },
  password: {
    type: String,
    required: [true, 'Please add a password'],
    minlength: 6,
    select: false
  },
  phone: {
    type: String,
    required: [true, 'Please add a phone number'],
    trim: true
  },
  age: {
    type: Number,
    required: [true, 'Please add your age'],
    min: [13, 'Age must be at least 13'],
    max: [120, 'Age must be less than 120']
  },
  height: {
    type: Number,
    required: [true, 'Please add your height in cm'],
    min: [100, 'Height must be at least 100 cm'],
    max: [250, 'Height must be less than 250 cm']
  },
  weight: {
    type: Number,
    required: [true, 'Please add your weight in kg'],
    min: [30, 'Weight must be at least 30 kg'],
    max: [300, 'Weight must be less than 300 kg']
  },
  bmi: {
    type: Number,
    required: true
  },
  bmiCategory: {
    type: String,
    required: true,
    enum: ['Underweight', 'Normal weight', 'Overweight', 'Obese']
  },
  fitnessGoal: {
    type: String,
    required: [true, 'Please select a fitness goal'],
    enum: ['weight-loss', 'muscle-gain', 'maintenance', 'endurance', 'strength', 'flexibility']
  },
  accidentHistory: {
    type: String,
    default: '',
    maxlength: [500, 'Accident history cannot be more than 500 characters']
  },
  allergies: {
    type: String,
    default: '',
    maxlength: [500, 'Allergies cannot be more than 500 characters']
  },
  role: {
    type: String,
    enum: ['user', 'admin'],
    default: 'user'
  },
  isActive: {
    type: Boolean,
    default: true
  },
  lastLogin: {
    type: Date,
    default: Date.now
  },
  preferences: {
    units: {
      type: String,
      enum: ['metric', 'imperial'],
      default: 'metric'
    },
    notifications: {
      workout: { type: Boolean, default: true },
      diet: { type: Boolean, default: true },
      progress: { type: Boolean, default: true }
    },
    privacy: {
      shareProgress: { type: Boolean, default: false },
      publicProfile: { type: Boolean, default: false }
    },
    // New: dietary preferences including unsuitable/disliked foods
    diet: {
      unsuitable: { type: [String], default: [] },
      dietaryPattern: {
        type: String,
        enum: ['none', 'omnivore', 'vegetarian', 'vegan', 'pescatarian', 'keto', 'halal', 'kosher'],
        default: 'none'
      }
    }
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for current BMI calculation
userSchema.virtual('currentBMI').get(function() {
  return (this.weight / Math.pow(this.height / 100, 2)).toFixed(1);
});

// Pre-save middleware to hash password
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) {
    next();
  }

  const salt = await bcrypt.genSalt(parseInt(process.env.BCRYPT_ROUNDS) || 10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

// Pre-save middleware to calculate BMI
userSchema.pre('save', function(next) {
  if (this.isModified('height') || this.isModified('weight')) {
    this.bmi = (this.weight / Math.pow(this.height / 100, 2));

    if (this.bmi < 18.5) {
      this.bmiCategory = 'Underweight';
    } else if (this.bmi < 25) {
      this.bmiCategory = 'Normal weight';
    } else if (this.bmi < 30) {
      this.bmiCategory = 'Overweight';
    } else {
      this.bmiCategory = 'Obese';
    }
  }
  next();
});

// Instance method to get signed JWT token
userSchema.methods.getSignedJwtToken = function() {
  return jwt.sign(
    { id: this._id, role: this.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRE || '15m' }
  );
};

// Instance method to match user entered password to hashed password in database
userSchema.methods.matchPassword = async function(enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

// Update last login
userSchema.methods.updateLastLogin = function() {
  this.lastLogin = new Date();
  return this.save({ validateBeforeSave: false });
};

export default mongoose.model('User', userSchema);
