import User from '../models/User.js';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

// @desc    Register user
// @route   POST /api/auth/register
// @access  Public
export const register = async (req, res, next) => {
  try {
    const {
      name,
      email,
      password,
      phone,
      age,
      height,
      weight,
      fitnessGoal,
      accidentHistory,
      allergies
    } = req.body;

    // Check if user exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        error: 'User with this email already exists'
      });
    }

    // Normalize and derive fields to satisfy schema
    let normalizedGoal = fitnessGoal;
    if (typeof normalizedGoal === 'string') {
      // Accept underscore variants like "weight_loss" and convert to hyphenated enum values
      normalizedGoal = normalizedGoal.replace(/_/g, '-');
    }

    // Convert arrays/objects to strings for accidentHistory and allergies fields
    const accidentHistoryStr = Array.isArray(accidentHistory)
      ? accidentHistory.map(a => `${a.type || 'unknown'}${a.description ? `: ${a.description}` : ''}`).join('; ')
      : (typeof accidentHistory === 'string' ? accidentHistory : '');
    const allergiesStr = Array.isArray(allergies)
      ? allergies.map(a => `${a.allergen || 'unknown'}${a.severity ? ` (${a.severity})` : ''}${a.description ? `: ${a.description}` : ''}`).join(', ')
      : (typeof allergies === 'string' ? allergies : '');

    // Compute BMI and category before validation
    // Coerce height/weight to numbers if provided as strings
    const heightNum = typeof height === 'string' ? parseFloat(height) : height;
    const weightNum = typeof weight === 'string' ? parseFloat(weight) : weight;

    let bmi, bmiCategory;
    if (typeof heightNum === 'number' && typeof weightNum === 'number' && heightNum > 0) {
      bmi = weightNum / Math.pow(heightNum / 100, 2);
      if (bmi < 18.5) bmiCategory = 'Underweight';
      else if (bmi < 25) bmiCategory = 'Normal weight';
      else if (bmi < 30) bmiCategory = 'Overweight';
      else bmiCategory = 'Obese';
    }

    // Create user
    const user = await User.create({
      name,
      email,
      password,
      phone,
      age,
      height: heightNum,
      weight: weightNum,
      fitnessGoal: normalizedGoal,
      accidentHistory: accidentHistoryStr,
      allergies: allergiesStr,
      bmi,
      bmiCategory,
    });

  // Generate access token (15m) and refresh token (7d)
  const accessToken = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRE || '15m' });
  const refreshToken = jwt.sign({ id: user._id }, process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET, { expiresIn: process.env.JWT_REFRESH_EXPIRE || '7d' });

    // Set refresh token in httpOnly cookie
    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    res.status(201).json({
      success: true,
      token: accessToken,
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
        createdAt: user.createdAt
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
export const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    // Validate email & password
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: 'Please provide an email and password'
      });
    }

    // Check for user
    const user = await User.findOne({ email }).select('+password');

    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'Invalid credentials'
      });
    }

    // Check if password matches
    const isMatch = await user.matchPassword(password);

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        error: 'Invalid credentials'
      });
    }

    // Update last login
    await user.updateLastLogin();

  // Generate access token (15m) and refresh token (7d)
  const accessToken = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRE || '15m' });
  const refreshToken = jwt.sign({ id: user._id }, process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET, { expiresIn: process.env.JWT_REFRESH_EXPIRE || '7d' });

    // Set refresh token in httpOnly cookie
    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    res.status(200).json({
      success: true,
      token: accessToken,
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
        lastLogin: user.lastLogin,
        preferences: user.preferences
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get current logged in user
// @route   GET /api/auth/me
// @access  Private
export const getMe = async (req, res, next) => {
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
        lastLogin: user.lastLogin,
        preferences: user.preferences,
        createdAt: user.createdAt
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update user details
// @route   PUT /api/auth/updatedetails
// @access  Private
export const updateDetails = async (req, res, next) => {
  try {
    // Build updates with normalization similar to register
    const {
      name,
      email,
      phone,
      age,
      height,
      weight,
      fitnessGoal,
      accidentHistory,
      allergies,
    } = req.body;

    const updates = { name, email, phone, age };

    if (height !== undefined) updates.height = typeof height === 'string' ? parseFloat(height) : height;
    if (weight !== undefined) updates.weight = typeof weight === 'string' ? parseFloat(weight) : weight;

    if (fitnessGoal !== undefined) {
      updates.fitnessGoal = typeof fitnessGoal === 'string' ? fitnessGoal.replace(/_/g, '-') : fitnessGoal;
    }

    if (accidentHistory !== undefined) {
      updates.accidentHistory = Array.isArray(accidentHistory)
        ? accidentHistory.map(a => `${a.type || 'unknown'}${a.description ? `: ${a.description}` : ''}`).join('; ')
        : (typeof accidentHistory === 'string' ? accidentHistory : '');
    }

    if (allergies !== undefined) {
      updates.allergies = Array.isArray(allergies)
        ? allergies.map(a => `${a.allergen || 'unknown'}${a.severity ? ` (${a.severity})` : ''}${a.description ? `: ${a.description}` : ''}`).join(', ')
        : (typeof allergies === 'string' ? allergies : '');
    }

    // If height/weight present, recompute BMI
    const heightNum = updates.height ?? null;
    const weightNum = updates.weight ?? null;
    if (typeof heightNum === 'number' && typeof weightNum === 'number' && heightNum > 0) {
      const bmi = weightNum / Math.pow(heightNum / 100, 2);
      let bmiCategory = 'Obese';
      if (bmi < 18.5) bmiCategory = 'Underweight';
      else if (bmi < 25) bmiCategory = 'Normal weight';
      else if (bmi < 30) bmiCategory = 'Overweight';
      updates.bmi = bmi;
      updates.bmiCategory = bmiCategory;
    }

    // Remove undefined fields
    Object.keys(updates).forEach((key) => {
      if (updates[key] === undefined) delete updates[key];
    });

    const user = await User.findByIdAndUpdate(req.user.id, updates, { new: true, runValidators: true });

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
        updatedAt: user.updatedAt,
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update password
// @route   PUT /api/auth/updatepassword
// @access  Private
export const updatePassword = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select('+password');

    // Check current password
    if (!(await user.matchPassword(req.body.currentPassword))) {
      return res.status(401).json({
        success: false,
        error: 'Password is incorrect'
      });
    }

    user.password = req.body.newPassword;
    await user.save();

    const token = user.getSignedJwtToken();

    res.status(200).json({
      success: true,
      token
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update user preferences
// @route   PUT /api/auth/preferences
// @access  Private
export const updatePreferences = async (req, res, next) => {
  try {
    const { preferences } = req.body;
    if (!preferences || typeof preferences !== 'object') {
      return res.status(400).json({ success: false, error: 'preferences payload required' });
    }

    // Fetch current and deep-merge
    const existing = await User.findById(req.user.id);
    const merged = {
      ...existing.preferences,
      ...preferences,
      notifications: { ...(existing.preferences?.notifications || {}), ...(preferences.notifications || {}) },
      privacy: { ...(existing.preferences?.privacy || {}), ...(preferences.privacy || {}) },
      diet: { ...(existing.preferences?.diet || {}), ...(preferences.diet || {}) },
    };

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { preferences: merged },
      { new: true, runValidators: true }
    );

    res.status(200).json({
      success: true,
      preferences: user.preferences
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Logout user / clear cookie
// @route   GET /api/auth/logout
// @access  Private
export const logout = async (req, res, next) => {
  try {
    // Clear refresh token cookie
    res.clearCookie('refreshToken', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
    });

    res.status(200).json({
      success: true,
      message: 'User logged out successfully'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Refresh access token
// @route   POST /api/auth/refresh
// @access  Public (uses httpOnly cookie)
export const refresh = async (req, res, next) => {
  try {
    const token = req.cookies?.refreshToken;
    if (!token) {
      return res.status(401).json({ success: false, error: 'No refresh token' });
    }
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET);
    } catch {
      return res.status(401).json({ success: false, error: 'Invalid refresh token' });
    }
    const user = await User.findById(decoded.id);
    if (!user) return res.status(401).json({ success: false, error: 'User not found' });

    const accessToken = jwt.sign(
      { id: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRE || '15m' }
    );
    return res.status(200).json({ success: true, token: accessToken });
  } catch (err) {
    next(err);
  }
};
