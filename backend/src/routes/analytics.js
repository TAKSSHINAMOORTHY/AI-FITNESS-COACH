import express from 'express';
import {
  getDashboardAnalytics,
  getCalorieChartData,
  getWorkoutProgressData,
  getWeightTrendData,
  getNutritionBreakdown,
  getGoalProgress,
  getAchievementStats,
  getHealthReport
} from '../controllers/analyticsController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

// Protect all routes
router.use(protect);

router.route('/dashboard')
  .get(getDashboardAnalytics);

router.route('/calories')
  .get(getCalorieChartData);

router.route('/workout-progress')
  .get(getWorkoutProgressData);

router.route('/weight-trend')
  .get(getWeightTrendData);

router.route('/nutrition')
  .get(getNutritionBreakdown);

router.route('/goal-progress')
  .get(getGoalProgress);

router.route('/achievements')
  .get(getAchievementStats);

router.route('/health-report')
  .get(getHealthReport);

export default router;
