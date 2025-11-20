import express from 'express';
import {
  generateDiet,
  createDietPlan,
  getDietPlans,
  getDietPlan,
  getTodaysDiet,
  completeDiet,
  consumeMeal,
  updateDietPlan,
  deleteDietPlan,
  getDietRecommendations,
  getDietStats,
  getNutritionSummary
} from '../controllers/dietController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

// Protect all routes
router.use(protect);

router.route('/')
  .get(getDietPlans)
  .post(createDietPlan);

router.route('/generate')
  .post(generateDiet);

router.route('/today')
  .get(getTodaysDiet);

router.route('/recommendations/:goal')
  .get(getDietRecommendations);

router.route('/stats')
  .get(getDietStats);

router.route('/nutrition-summary')
  .get(getNutritionSummary);

router.route('/:id')
  .get(getDietPlan)
  .put(updateDietPlan)
  .delete(deleteDietPlan);

router.route('/:id/complete')
  .put(completeDiet);

router.route('/:dietId/meal/:mealId/consume')
  .put(consumeMeal);

export default router;
