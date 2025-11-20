#!/usr/bin/env node

/**
 * VigorCoach AI Backend API Testing Script
 * Tests all API endpoints with sample data
 */

import axios from 'axios';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Configuration
const BASE_URL = process.env.BASE_URL || 'http://localhost:5000';
const API_BASE = `${BASE_URL}/api`;

let authToken = '';
let testUserId = '';

// Colors for console output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m'
};

// Test results tracking
const testResults = {
  total: 0,
  passed: 0,
  failed: 0,
  errors: []
};

// Helper functions
const log = (message, color = 'reset') => {
  console.log(`${colors[color]}${message}${colors.reset}`);
};

const logTest = (testName, passed, details = '') => {
  testResults.total++;
  if (passed) {
    testResults.passed++;
    log(`✅ ${testName}`, 'green');
  } else {
    testResults.failed++;
    testResults.errors.push(`❌ ${testName}: ${details}`);
    log(`❌ ${testName}: ${details}`, 'red');
  }
};

const makeRequest = async (method, endpoint, data = null, headers = {}) => {
  try {
    const config = {
      method,
      url: `${API_BASE}${endpoint}`,
      headers: {
        'Content-Type': 'application/json',
        ...headers
      }
    };

    if (data) {
      config.data = data;
    }

    const response = await axios(config);
    return { success: true, data: response.data, status: response.status };
  } catch (error) {
    return {
      success: false,
      error: error.response?.data?.error || error.message,
      status: error.response?.status || 500,
      data: error.response?.data
    };
  }
};

// Test Data
const testUser = {
  name: 'Test User',
  email: 'test@vigorcoach.ai',
  password: 'TestPassword123!',
  phone: '+1234567890',
  age: 25,
  height: 175,
  weight: 70,
  fitnessGoal: 'weight_loss',
  accidentHistory: [
    {
      type: 'knee_injury',
      description: 'Minor knee sprain during running',
      date: new Date('2023-06-15'),
      recoveryStatus: 'recovered',
      restrictions: ['high_impact_cardio']
    }
  ],
  allergies: [
    {
      type: 'food',
      allergen: 'nuts',
      severity: 'moderate',
      description: 'Allergic to all tree nuts'
    }
  ]
};

const testWorkout = {
  title: 'Test Cardio Workout',
  description: 'High-intensity cardio session',
  duration: 45,
  difficulty: 'intermediate',
  exercises: [
    {
      name: 'Running',
      sets: 1,
      reps: null,
      duration: 20,
      restTime: 0,
      caloriesPerMinute: 10,
      instructions: 'Maintain moderate pace'
    },
    {
      name: 'Burpees',
      sets: 3,
      reps: 15,
      duration: null,
      restTime: 60,
      caloriesPerMinute: 12,
      instructions: 'Full body movement'
    }
  ]
};

const testDietPlan = {
  title: 'Test Weight Loss Diet',
  description: 'Balanced diet for weight loss',
  totalCalories: 1800,
  meals: [
    {
      name: 'Breakfast',
      foods: [
        {
          name: 'Oatmeal',
          quantity: 100,
          unit: 'grams',
          calories: 350,
          protein: 12,
          carbs: 60,
          fat: 6
        }
      ],
      mealCalories: 350,
      scheduledTime: '08:00'
    }
  ],
  scheduledFor: new Date()
};

// Test Functions
const testHealthCheck = async () => {
  log('\n🏥 Testing Health Check...', 'blue');
  const result = await makeRequest('GET', '/health');
  logTest('Health Check', result.success && result.data.success);
};

const testUserRegistration = async () => {
  log('\n👤 Testing User Registration...', 'blue');
  const result = await makeRequest('POST', '/auth/register', testUser);

  if (result.success && result.data.success) {
    testUserId = result.data.user.id;
    logTest('User Registration', true);
    return true;
  } else {
    logTest('User Registration', false, result.error);
    return false;
  }
};

const testUserLogin = async () => {
  log('\n🔐 Testing User Login...', 'blue');
  const loginData = {
    email: testUser.email,
    password: testUser.password
  };

  const result = await makeRequest('POST', '/auth/login', loginData);

  if (result.success && result.data.success && result.data.token) {
    authToken = result.data.token;
    logTest('User Login', true);
    return true;
  } else {
    logTest('User Login', false, result.error);
    return false;
  }
};

const testProtectedRoutes = async () => {
  log('\n🛡️  Testing Protected Routes...', 'blue');
  const headers = { Authorization: `Bearer ${authToken}` };

  // Test user profile
  const profileResult = await makeRequest('GET', '/user/profile', null, headers);
  logTest('Get User Profile', profileResult.success && profileResult.data.success);

  // Test dashboard
  const dashboardResult = await makeRequest('GET', '/user/dashboard', null, headers);
  logTest('Get Dashboard', dashboardResult.success && dashboardResult.data.success);

  // Test user stats
  const statsResult = await makeRequest('GET', '/user/stats', null, headers);
  logTest('Get User Stats', statsResult.success && statsResult.data.success);
};

const testWorkoutAPIs = async () => {
  log('\n💪 Testing Workout APIs...', 'blue');
  const headers = { Authorization: `Bearer ${authToken}` };

  // Create workout
  const createResult = await makeRequest('POST', '/workout', testWorkout, headers);
  let workoutId = null;

  if (createResult.success && createResult.data.success) {
    workoutId = createResult.data.workout._id;
    logTest('Create Workout', true);
  } else {
    logTest('Create Workout', false, createResult.error);
  }

  // Get workouts
  const getResult = await makeRequest('GET', '/workout', null, headers);
  logTest('Get Workouts', getResult.success && getResult.data.success);

  // Generate AI workout
  const aiWorkoutData = {
    fitnessGoal: 'weight_loss',
    duration: 30,
    difficulty: 'beginner',
    preferences: {
      equipment: ['bodyweight'],
      focusAreas: ['cardio']
    }
  };

  const aiResult = await makeRequest('POST', '/workout/generate', aiWorkoutData, headers);
  logTest('Generate AI Workout', aiResult.success && aiResult.data.success);

  // Complete workout (if we have a workout ID)
  if (workoutId) {
    const completeResult = await makeRequest('POST', `/workout/${workoutId}/complete`, {}, headers);
    logTest('Complete Workout', completeResult.success && completeResult.data.success);
  }
};

const testDietAPIs = async () => {
  log('\n🥗 Testing Diet APIs...', 'blue');
  const headers = { Authorization: `Bearer ${authToken}` };

  // Create diet plan
  const createResult = await makeRequest('POST', '/diet', testDietPlan, headers);
  let dietId = null;

  if (createResult.success && createResult.data.success) {
    dietId = createResult.data.dietPlan._id;
    logTest('Create Diet Plan', true);
  } else {
    logTest('Create Diet Plan', false, createResult.error);
  }

  // Get diet plans
  const getResult = await makeRequest('GET', '/diet', null, headers);
  logTest('Get Diet Plans', getResult.success && getResult.data.success);

  // Generate AI diet plan
  const aiDietData = {
    fitnessGoal: 'weight_loss',
    allergies: ['nuts'],
    calorieTarget: 1800,
    preferences: {
      dietType: 'balanced',
      mealsPerDay: 3
    }
  };

  const aiResult = await makeRequest('POST', '/diet/generate', aiDietData, headers);
  logTest('Generate AI Diet Plan', aiResult.success && aiResult.data.success);
};

const testProgressAPIs = async () => {
  log('\n📊 Testing Progress APIs...', 'blue');
  const headers = { Authorization: `Bearer ${authToken}` };

  // Log progress
  const progressData = {
    date: new Date(),
    workout: {
      completed: true,
      duration: 45,
      caloriesBurned: 300,
      exercisesCompleted: 5,
      notes: 'Great workout session'
    },
    nutrition: {
      caloriesConsumed: 1800,
      protein: 120,
      carbs: 200,
      fat: 60,
      mealsLogged: 3
    },
    measurements: {
      weight: 69.5,
      bodyFat: 15,
      muscleMass: 55
    }
  };

  const logResult = await makeRequest('POST', '/progress', progressData, headers);
  logTest('Log Progress', logResult.success && logResult.data.success);

  // Get progress
  const getResult = await makeRequest('GET', '/progress', null, headers);
  logTest('Get Progress', getResult.success && getResult.data.success);

  // Get progress summary
  const summaryResult = await makeRequest('GET', '/progress/summary', null, headers);
  logTest('Get Progress Summary', summaryResult.success && summaryResult.data.success);
};

const testChatAPIs = async () => {
  log('\n💬 Testing Chat APIs...', 'blue');
  const headers = { Authorization: `Bearer ${authToken}` };

  // Send chat message
  const chatData = {
    message: 'What exercises are good for weight loss?',
    context: {
      currentGoal: 'weight_loss',
      recentWorkouts: ['cardio', 'strength'],
      userProfile: {
        fitnessLevel: 'intermediate',
        injuries: ['knee_injury']
      }
    }
  };

  const chatResult = await makeRequest('POST', '/chat', chatData, headers);
  logTest('Send Chat Message', chatResult.success && chatResult.data.success);

  // Get chat history
  const historyResult = await makeRequest('GET', '/chat/history', null, headers);
  logTest('Get Chat History', historyResult.success && historyResult.data.success);
};

const testAnalyticsAPIs = async () => {
  log('\n📈 Testing Analytics APIs...', 'blue');
  const headers = { Authorization: `Bearer ${authToken}` };

  // Test all analytics endpoints
  const endpoints = [
    '/analytics/dashboard',
    '/analytics/calories?days=30',
    '/analytics/workout-progress?months=3',
    '/analytics/weight-trend?days=90',
    '/analytics/nutrition?days=30',
    '/analytics/goal-progress',
    '/analytics/achievements',
    '/analytics/health-report'
  ];

  for (const endpoint of endpoints) {
    const result = await makeRequest('GET', endpoint, null, headers);
    const testName = `Analytics: ${endpoint.split('/').pop().split('?')[0]}`;
    logTest(testName, result.success && result.data.success);
  }
};

const testErrorHandling = async () => {
  log('\n⚠️  Testing Error Handling...', 'blue');

  // Test unauthorized access
  const unauthorizedResult = await makeRequest('GET', '/user/profile');
  logTest('Unauthorized Access Handling', !unauthorizedResult.success && unauthorizedResult.status === 401);

  // Test invalid login
  const invalidLoginResult = await makeRequest('POST', '/auth/login', {
    email: 'invalid@email.com',
    password: 'wrongpassword'
  });
  logTest('Invalid Login Handling', !invalidLoginResult.success && invalidLoginResult.status === 401);

  // Test invalid route
  const invalidRouteResult = await makeRequest('GET', '/invalid/route');
  logTest('Invalid Route Handling', !invalidRouteResult.success && invalidRouteResult.status === 404);
};

const cleanup = async () => {
  log('\n🧹 Cleaning up test data...', 'blue');

  if (authToken) {
    const headers = { Authorization: `Bearer ${authToken}` };

    // Delete test user account (this will cascade delete all related data)
    const deleteResult = await makeRequest('DELETE', '/user/account', null, headers);
    logTest('Cleanup: Delete Test Account', deleteResult.success && deleteResult.data.success);
  }
};

const printSummary = () => {
  log('\n' + '='.repeat(50), 'bright');
  log('📊 TEST SUMMARY', 'bright');
  log('='.repeat(50), 'bright');
  log(`Total Tests: ${testResults.total}`, 'cyan');
  log(`Passed: ${testResults.passed}`, 'green');
  log(`Failed: ${testResults.failed}`, 'red');
  log(`Success Rate: ${((testResults.passed / testResults.total) * 100).toFixed(1)}%`, 'yellow');

  if (testResults.failed > 0) {
    log('\n❌ FAILED TESTS:', 'red');
    testResults.errors.forEach(error => log(error, 'red'));
  }

  log('\n' + '='.repeat(50), 'bright');
};

// Main test execution
const runTests = async () => {
  log('🚀 Starting VigorCoach AI Backend API Tests...', 'bright');
  log(`🌐 Testing against: ${BASE_URL}`, 'cyan');

  try {
    // Basic tests
    await testHealthCheck();

    // Authentication flow
    const registrationSuccess = await testUserRegistration();
    if (!registrationSuccess) {
      log('\n⚠️  Skipping remaining tests due to registration failure', 'yellow');
      return;
    }

    const loginSuccess = await testUserLogin();
    if (!loginSuccess) {
      log('\n⚠️  Skipping remaining tests due to login failure', 'yellow');
      return;
    }

    // Protected routes and features
    await testProtectedRoutes();
    await testWorkoutAPIs();
    await testDietAPIs();
    await testProgressAPIs();
    await testChatAPIs();
    await testAnalyticsAPIs();

    // Error handling
    await testErrorHandling();

    // Cleanup
    await cleanup();

  } catch (error) {
    log(`\n💥 Unexpected error during testing: ${error.message}`, 'red');
    testResults.failed++;
    testResults.errors.push(`Unexpected error: ${error.message}`);
  } finally {
    printSummary();

    // Exit with appropriate code
    process.exit(testResults.failed === 0 ? 0 : 1);
  }
};

// Handle command line arguments
if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(`
VigorCoach AI Backend API Testing Script

Usage: node test-api.js [options]

Options:
  --help, -h          Show this help message
  --base-url <url>    Base URL for the API (default: http://localhost:5000)

Environment Variables:
  BASE_URL           Base URL for the API

Examples:
  node test-api.js
  node test-api.js --base-url http://localhost:5000
  BASE_URL=http://production.api.com node test-api.js
`);
  process.exit(0);
}

// Parse command line arguments
const baseUrlIndex = process.argv.indexOf('--base-url');
if (baseUrlIndex !== -1 && process.argv[baseUrlIndex + 1]) {
  process.env.BASE_URL = process.argv[baseUrlIndex + 1];
}

// Run the tests
runTests().catch(error => {
  log(`\n💥 Fatal error: ${error.message}`, 'red');
  process.exit(1);
});
