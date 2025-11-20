import express from 'express';
import {
  logProgress,
  getProgress,
  getTodaysProgress,
  getWeeklySummary,
  getMonthlyTrends,
  getProgressSummary,
  updateProgress,
  deleteProgress,
  logWorkoutCompletion,
  logNutrition,
  logWellness,
  getProgressStats,
  getAchievements,
  addAchievement
} from '../controllers/progressController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

// Protect all routes
router.use(protect);

router.route('/')
  .get(getProgress)
  .post(logProgress);

router.route('/today')
  .get(getTodaysProgress);

router.route('/weekly')
  .get(getWeeklySummary);

router.route('/monthly')
  .get(getMonthlyTrends);

router.route('/summary')
  .get(getProgressSummary);

router.route('/stats')
  .get(getProgressStats);

router.route('/achievements')
  .get(getAchievements)
  .post(addAchievement);

router.route('/workout')
  .post(logWorkoutCompletion);

router.route('/nutrition')
  .post(logNutrition);

router.route('/wellness')
  .post(logWellness);

router.route('/:id')
  .put(updateProgress)
  .delete(deleteProgress);

export default router;
