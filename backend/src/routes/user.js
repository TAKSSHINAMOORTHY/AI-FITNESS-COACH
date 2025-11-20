import express from 'express';
import { authMiddleware } from '../middleware/auth.js';
import {
  getUserProfile,
  updateUserProfile,
  getDashboardSummary,
  getUserStats,
  deleteUserAccount,
  getUserTimeline
} from '../controllers/userController.js';

const router = express.Router();

// Apply auth middleware to all routes
router.use(authMiddleware);

// User profile routes
router.route('/profile')
  .get(getUserProfile)
  .put(updateUserProfile);

// Dashboard and statistics
router.get('/dashboard', getDashboardSummary);
router.get('/stats', getUserStats);
router.get('/timeline', getUserTimeline);

// Account management
router.delete('/account', deleteUserAccount);

export default router;
