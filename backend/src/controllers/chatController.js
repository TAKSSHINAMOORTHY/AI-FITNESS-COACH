import ChatHistory from '../models/ChatHistory.js';
import User from '../models/User.js';
import aiService from '../services/aiService.js';
import mongoose from 'mongoose';

// @desc    Start new chat session
// @route   POST /api/chat/session
// @access  Private
export const startChatSession = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);

    // End any active sessions first
    await ChatHistory.updateMany(
      { user: req.user.id, isActive: true },
      { isActive: false, endedAt: new Date() }
    );

    // Create context for the chat
    const context = {
      fitnessGoal: user.fitnessGoal,
      currentBMI: user.bmi,
      recentWorkouts: [],
      recentMeals: [],
      injuries: user.accidentHistory ? user.accidentHistory.split(',').map(i => i.trim()) : [],
      allergies: user.allergies ? user.allergies.split(',').map(a => a.trim()) : []
    };

    // Create new session
    const chatSession = await ChatHistory.createSession(req.user.id, context);

    // Add welcome message
    await chatSession.addMessage(
      'assistant',
      `Hi ${user.name}! 👋 I'm your AI assistant. Ask me anything — fitness, nutrition, motivation, or any general question. How can I help today?`,
      { intent: 'greeting', confidence: 1.0, responseTime: 0 }
    );

    res.status(201).json({
      success: true,
      session: {
        sessionId: chatSession.sessionId,
        context: chatSession.context,
        messages: chatSession.messages
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Send message to chat
// @route   POST /api/chat/message
// @access  Private
export const sendMessage = async (req, res, next) => {
  try {
    const { sessionId, message } = req.body;

    if (!sessionId || !message) {
      return res.status(400).json({
        success: false,
        error: 'Session ID and message are required'
      });
    }

    // Find active session
    const chatSession = await ChatHistory.findOne({
      sessionId,
      user: req.user.id,
      isActive: true
    });

    if (!chatSession) {
      return res.status(404).json({
        success: false,
        error: 'Chat session not found or expired'
      });
    }

    // Add user message
    await chatSession.addMessage('user', message);

    // Classify early (for metadata/analytics), but do not restrict topics
    const intent = classifyIntent(message);

    // Generate AI response for allowed intents only
    const startTime = Date.now();
    let aiResponse;
    try {
      aiResponse = await aiService.generateChatResponse(message, chatSession.context);
    } catch (e) {
      // Fallback locally if AI service is unavailable
      aiResponse = `Here’s some guidance for your goal ${chatSession.context?.fitnessGoal || ''}: stay consistent, aim for balanced workouts (cardio + strength), track your nutrition, and maintain motivation. What would you like to focus on next?`;
    }
    const responseTime = Date.now() - startTime;

    // Add assistant message
  await chatSession.addMessage('assistant', aiResponse, { intent, confidence: 0.8, responseTime });

    // Get updated session
    const updatedSession = await ChatHistory.findById(chatSession._id);

    res.status(200).json({
      success: true,
      message: {
        role: 'assistant',
        content: aiResponse,
        timestamp: new Date(),
        metadata: { intent, responseTime }
      },
      session: {
        sessionId: updatedSession.sessionId,
        totalMessages: updatedSession.totalMessages,
        lastActivity: updatedSession.lastActivity
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Quick chat message without session (compat)
// @route   POST /api/chat
// @access  Private
export const sendQuickMessage = async (req, res, next) => {
  try {
    const { message, context = {} } = req.body || {};
    if (!message) {
      return res.status(400).json({ success: false, error: 'message is required' });
    }
    // Classify for metadata; allow all topics
    const intent = classifyIntent(message);
    const startTime = Date.now();
    let reply;
    try {
      // Merge basic user profile for better responses
      let ctx = { ...context };
      try {
        const user = await User.findById(req.user.id).lean();
        if (user) {
          ctx = {
            ...ctx,
            fitnessGoal: user.fitnessGoal,
            bmi: user.bmi,
            bmiCategory: user.bmiCategory,
            accidentHistory: user.accidentHistory,
            allergies: user.allergies,
          };
        }
      } catch {}
      reply = await aiService.generateChatResponse(message, ctx);
    } catch (e) {
      reply = 'I can help with workouts, nutrition, and recovery. What would you like to focus on today?';
    }
    const responseTime = Date.now() - startTime;
    return res.status(200).json({ success: true, reply, meta: { responseTime, intent } });
  } catch (error) {
    next(error);
  }
};

// @desc    Get chat history
// @route   GET /api/chat/history
// @access  Private
export const getChatHistory = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;

    const chatHistory = await ChatHistory.getRecentChats(req.user.id, limit);

    res.status(200).json({
      success: true,
      count: chatHistory.length,
      chatHistory
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get active chat session
// @route   GET /api/chat/active
// @access  Private
export const getActiveSession = async (req, res, next) => {
  try {
    const activeSession = await ChatHistory.getActiveSession(req.user.id);

    if (!activeSession) {
      return res.status(404).json({
        success: false,
        error: 'No active chat session found'
      });
    }

    res.status(200).json({
      success: true,
      session: {
        sessionId: activeSession.sessionId,
        messages: activeSession.messages,
        context: activeSession.context,
        startedAt: activeSession.startedAt,
        totalMessages: activeSession.totalMessages
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get specific chat session
// @route   GET /api/chat/session/:sessionId
// @access  Private
export const getChatSession = async (req, res, next) => {
  try {
    const { sessionId } = req.params;

    const chatSession = await ChatHistory.findOne({
      sessionId,
      user: req.user.id
    });

    if (!chatSession) {
      return res.status(404).json({
        success: false,
        error: 'Chat session not found'
      });
    }

    res.status(200).json({
      success: true,
      session: {
        sessionId: chatSession.sessionId,
        messages: chatSession.messages,
        context: chatSession.context,
        startedAt: chatSession.startedAt,
        endedAt: chatSession.endedAt,
        totalMessages: chatSession.totalMessages,
        topics: chatSession.topics,
        satisfaction: chatSession.satisfaction
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    End chat session
// @route   PUT /api/chat/session/:sessionId/end
// @access  Private
export const endChatSession = async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    const { satisfaction } = req.body;

    const chatSession = await ChatHistory.findOne({
      sessionId,
      user: req.user.id,
      isActive: true
    });

    if (!chatSession) {
      return res.status(404).json({
        success: false,
        error: 'Active chat session not found'
      });
    }

    await chatSession.endSession(satisfaction);

    res.status(200).json({
      success: true,
      message: 'Chat session ended successfully',
      session: {
        sessionId: chatSession.sessionId,
        duration: chatSession.sessionDuration,
        totalMessages: chatSession.totalMessages
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Rate chat session
// @route   PUT /api/chat/session/:sessionId/rate
// @access  Private
export const rateChatSession = async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    const { rating, feedback } = req.body;

    if (!rating || rating < 1 || rating > 5) {
      return res.status(400).json({
        success: false,
        error: 'Rating must be between 1 and 5'
      });
    }

    const chatSession = await ChatHistory.findOneAndUpdate(
      { sessionId, user: req.user.id },
      {
        satisfaction: {
          rating,
          feedback: feedback || '',
          ratedAt: new Date()
        }
      },
      { new: true }
    );

    if (!chatSession) {
      return res.status(404).json({
        success: false,
        error: 'Chat session not found'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Session rated successfully',
      satisfaction: chatSession.satisfaction
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get chat analytics
// @route   GET /api/chat/analytics
// @access  Private
export const getChatAnalytics = async (req, res, next) => {
  try {
    const startDate = req.query.startDate ? new Date(req.query.startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const endDate = req.query.endDate ? new Date(req.query.endDate) : new Date();

    const analytics = await ChatHistory.getChatAnalytics(req.user.id, startDate, endDate);

    res.status(200).json({
      success: true,
      dateRange: { startDate, endDate },
      analytics: analytics[0] || {
        totalSessions: 0,
        totalMessages: 0,
        averageSessionDuration: 0,
        averageMessagesPerSession: 0,
        averageSatisfaction: 0
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get popular topics
// @route   GET /api/chat/topics
// @access  Private
export const getPopularTopics = async (req, res, next) => {
  try {
    const topics = await ChatHistory.aggregate([
      {
        $match: { user: mongoose.Types.ObjectId(req.user.id) }
      },
      {
        $unwind: '$topics'
      },
      {
        $group: {
          _id: '$topics',
          count: { $sum: 1 },
          lastDiscussed: { $max: '$updatedAt' }
        }
      },
      {
        $sort: { count: -1 }
      },
      {
        $limit: 10
      }
    ]);

    res.status(200).json({
      success: true,
      topics
    });
  } catch (error) {
    next(error);
  }
};

// Helper function to classify message intent
function classifyIntent(message) {
  const msg = message.toLowerCase();

  if (msg.includes('bmi') || msg.includes('body mass index')) return 'bmi';
  if (msg.includes('workout') || msg.includes('exercise') || msg.includes('training')) return 'workout';
  if (msg.includes('diet') || msg.includes('food') || msg.includes('meal') || msg.includes('nutrition')) return 'nutrition';
  if (msg.includes('motivation') || msg.includes('inspire') || msg.includes('encourage') || msg.includes('mindset')) return 'motivation';
  if (msg.includes('fitness') || msg.includes('fit')) return 'fitness';
  if (msg.includes('injury') || msg.includes('pain') || msg.includes('hurt')) return 'injury';
  if (msg.includes('progress') || msg.includes('improvement') || msg.includes('results')) return 'progress';
  return 'general';
}
