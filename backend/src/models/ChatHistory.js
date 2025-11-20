import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema({
  role: {
    type: String,
    required: true,
    enum: ['user', 'assistant']
  },
  content: {
    type: String,
    required: true,
    maxlength: [2000, 'Message content cannot be more than 2000 characters']
  },
  timestamp: {
    type: Date,
    default: Date.now
  },
  metadata: {
    intent: String, // workout, nutrition, motivation, etc.
    confidence: Number,
    responseTime: Number // in milliseconds
  }
});

const chatHistorySchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: true
  },
  sessionId: {
    type: String,
    required: true,
    unique: true
  },
  messages: [messageSchema],
  context: {
    fitnessGoal: String,
    currentBMI: Number,
    recentWorkouts: [String],
    recentMeals: [String],
    injuries: [String],
    allergies: [String]
  },
  isActive: {
    type: Boolean,
    default: true
  },
  startedAt: {
    type: Date,
    default: Date.now
  },
  endedAt: {
    type: Date
  },
  totalMessages: {
    type: Number,
    default: 0
  },
  averageResponseTime: {
    type: Number,
    default: 0
  },
  satisfaction: {
    rating: { type: Number, min: 1, max: 5 },
    feedback: String,
    ratedAt: Date
  },
  topics: [{
    type: String,
    enum: ['workout', 'nutrition', 'motivation', 'injury', 'progress', 'general']
  }],
  aiModel: {
    type: String,
    default: 'perplexity'
  },
  language: {
    type: String,
    default: 'en'
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for session duration
chatHistorySchema.virtual('sessionDuration').get(function() {
  if (!this.endedAt) return null;
  return Math.round((this.endedAt - this.startedAt) / 1000 / 60); // in minutes
});

// Virtual for last activity
chatHistorySchema.virtual('lastActivity').get(function() {
  if (this.messages.length === 0) return this.startedAt;
  return this.messages[this.messages.length - 1].timestamp;
});

// Pre-save middleware to update message count and topics
chatHistorySchema.pre('save', function(next) {
  this.totalMessages = this.messages.length;

  // Extract topics from messages
  const topicKeywords = {
    workout: ['workout', 'exercise', 'training', 'fitness', 'gym'],
    nutrition: ['diet', 'food', 'meal', 'nutrition', 'calories', 'protein'],
    motivation: ['motivation', 'inspire', 'encourage', 'goal', 'progress'],
    injury: ['injury', 'pain', 'hurt', 'recovery', 'physical therapy'],
    progress: ['progress', 'improvement', 'results', 'tracking', 'measurement']
  };

  const extractedTopics = new Set();
  this.messages.forEach(message => {
    const content = message.content.toLowerCase();
    Object.keys(topicKeywords).forEach(topic => {
      if (topicKeywords[topic].some(keyword => content.includes(keyword))) {
        extractedTopics.add(topic);
      }
    });
  });

  this.topics = Array.from(extractedTopics);

  // Calculate average response time
  const assistantMessages = this.messages.filter(m => m.role === 'assistant' && m.metadata?.responseTime);
  if (assistantMessages.length > 0) {
    this.averageResponseTime = assistantMessages.reduce((sum, msg) => sum + msg.metadata.responseTime, 0) / assistantMessages.length;
  }

  next();
});

// Instance method to add message
chatHistorySchema.methods.addMessage = function(role, content, metadata = {}) {
  this.messages.push({
    role,
    content,
    metadata,
    timestamp: new Date()
  });
  return this.save();
};

// Instance method to end session
chatHistorySchema.methods.endSession = function(satisfaction = null) {
  this.isActive = false;
  this.endedAt = new Date();
  if (satisfaction) {
    this.satisfaction = satisfaction;
  }
  return this.save();
};

// Static method to get user's recent chats
chatHistorySchema.statics.getRecentChats = function(userId, limit = 10) {
  return this.find({ user: userId })
    .sort({ updatedAt: -1 })
    .limit(limit)
    .select('sessionId startedAt endedAt totalMessages topics satisfaction');
};

// Static method to get active session
chatHistorySchema.statics.getActiveSession = function(userId) {
  return this.findOne({ user: userId, isActive: true });
};

// Static method to create new session
chatHistorySchema.statics.createSession = function(userId, context = {}) {
  const sessionId = `${userId}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

  return this.create({
    user: userId,
    sessionId,
    context,
    isActive: true
  });
};

// Static method to get chat analytics
chatHistorySchema.statics.getChatAnalytics = function(userId, startDate, endDate) {
  return this.aggregate([
    {
      $match: {
        user: mongoose.Types.ObjectId(userId),
        startedAt: { $gte: startDate, $lte: endDate }
      }
    },
    {
      $group: {
        _id: null,
        totalSessions: { $sum: 1 },
        totalMessages: { $sum: '$totalMessages' },
        averageSessionDuration: { $avg: { $divide: [{ $subtract: ['$endedAt', '$startedAt'] }, 60000] } },
        averageMessagesPerSession: { $avg: '$totalMessages' },
        topTopics: { $push: '$topics' },
        averageSatisfaction: { $avg: '$satisfaction.rating' }
      }
    }
  ]);
};

// Index for efficient queries
chatHistorySchema.index({ user: 1, updatedAt: -1 });
chatHistorySchema.index({ sessionId: 1 });
chatHistorySchema.index({ isActive: 1, user: 1 });

export default mongoose.model('ChatHistory', chatHistorySchema);
