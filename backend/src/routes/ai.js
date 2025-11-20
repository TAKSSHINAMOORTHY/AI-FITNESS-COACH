import express from 'express';
import { chat, generatePlan } from '../controllers/aiController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

router.use(protect);
router.post('/chat', chat);
router.post('/plan', generatePlan);

export default router;
