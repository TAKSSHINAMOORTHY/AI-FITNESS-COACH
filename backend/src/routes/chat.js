import express from 'express';
import {
  startChatSession,
  sendMessage,
  sendQuickMessage,
  getChatHistory,
  getActiveSession,
  getChatSession,
  endChatSession,
  rateChatSession,
  getChatAnalytics,
  getPopularTopics
} from '../controllers/chatController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

// Protect all routes
router.use(protect);

// Quick chat endpoint (no session required)
router.route('/')
  .post(sendQuickMessage);

router.route('/session')
  .post(startChatSession);

router.route('/message')
  .post(sendMessage);

router.route('/history')
  .get(getChatHistory);

router.route('/active')
  .get(getActiveSession);

router.route('/analytics')
  .get(getChatAnalytics);

router.route('/topics')
  .get(getPopularTopics);

router.route('/session/:sessionId')
  .get(getChatSession);

router.route('/session/:sessionId/end')
  .put(endChatSession);

router.route('/session/:sessionId/rate')
  .put(rateChatSession);

export default router;
