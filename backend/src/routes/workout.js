import express from 'express';
import {
  generateWorkout,
  createWorkout,
  getWorkouts,
  getWorkout,
  getTodaysWorkout,
  completeWorkout,
  completeExercise,
  updateWorkout,
  deleteWorkout,
  getWorkoutRecommendations,
  getWorkoutStats
} from '../controllers/workoutController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

// Protect all routes
router.use(protect);

router.route('/')
  .get(getWorkouts)
  .post(createWorkout);

router.route('/generate')
  .post(generateWorkout);

router.route('/today')
  .get(getTodaysWorkout);

router.route('/recommendations/:goal')
  .get(getWorkoutRecommendations);

router.route('/stats')
  .get(getWorkoutStats);

router.route('/:id')
  .get(getWorkout)
  .put(updateWorkout)
  .delete(deleteWorkout);

router.route('/:id/complete')
  .put(completeWorkout)
  .post(completeWorkout);

router.route('/:workoutId/exercise/:exerciseId/complete')
  .put(completeExercise);

export default router;
