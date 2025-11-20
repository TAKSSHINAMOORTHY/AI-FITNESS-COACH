# VigorCoach AI - Backend API

A comprehensive REST API backend for the VigorCoach AI fitness platform built with Node.js, Express, and MongoDB. This backend provides AI-powered workout and diet recommendations, progress tracking, and intelligent fitness coaching.

## 🚀 Features

- **User Authentication & Authorization** - JWT-based secure authentication
- **AI-Powered Recommendations** - Workout and diet plans using Perplexity API
- **Progress Tracking** - Comprehensive fitness and nutrition tracking
- **Intelligent Chatbot** - AI fitness coach with conversation history
- **Analytics Dashboard** - Detailed progress analytics and insights
- **Health & Safety** - Accident history and allergy tracking
- **BMI & Health Metrics** - Automatic health calculations
- **Goal Tracking** - Personalized fitness goal monitoring

## 🛠️ Tech Stack

- **Runtime**: Node.js
- **Framework**: Express.js
- **Database**: MongoDB with Mongoose ODM
- **Authentication**: JWT (JSON Web Tokens)
- **AI Integration**: Perplexity API
- **Security**: Helmet, CORS, Rate Limiting
- **Validation**: Mongoose schema validation

## 📁 Project Structure

```
backend/
├── src/
│   ├── config/
│   │   └── database.js          # MongoDB connection
│   ├── controllers/
│   │   ├── authController.js    # Authentication logic
│   │   ├── userController.js    # User management
│   │   ├── workoutController.js # Workout operations
│   │   ├── dietController.js    # Diet plan management
│   │   ├── progressController.js# Progress tracking
│   │   ├── chatController.js    # AI chatbot
│   │   └── analyticsController.js# Analytics & insights
│   ├── middleware/
│   │   ├── auth.js             # JWT authentication
│   │   └── errorHandler.js     # Global error handling
│   ├── models/
│   │   ├── User.js             # User schema
│   │   ├── Workout.js          # Workout schema
│   │   ├── DietPlan.js         # Diet plan schema
│   │   ├── Progress.js         # Progress tracking schema
│   │   └── ChatHistory.js      # Chat history schema
│   ├── routes/
│   │   ├── auth.js             # Authentication routes
│   │   ├── user.js             # User routes
│   │   ├── workout.js          # Workout routes
│   │   ├── diet.js             # Diet routes
│   │   ├── progress.js         # Progress routes
│   │   ├── chat.js             # Chat routes
│   │   └── analytics.js        # Analytics routes
│   ├── services/
│   │   └── aiService.js        # AI service integration
│   └── server.js               # Main server file
├── package.json
├── .env.example
└── README.md
```

## ⚙️ Installation & Setup

### Prerequisites

- Node.js (v18 or higher)
- MongoDB (local or Atlas)
- Perplexity AI API key

### 1. Clone & Install

```bash
cd backend
npm install
```

### 2. Environment Configuration

Create a `.env` file in the backend directory:

```env
# Server Configuration
NODE_ENV=development
PORT=5000

# Database
MONGODB_URI=mongodb://localhost:27017/fitness

# JWT Secret (generate a secure random string)
JWT_SECRET=your_super_secure_jwt_secret_key_here

# AI Service
PERPLEXITY_API_KEY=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

# Frontend URL (for CORS)
FRONTEND_URL=http://localhost:5173
```

### 3. Start the Server

```bash
# Development mode with auto-restart
npm run dev

# Production mode
npm start
```

The server will start on `http://localhost:5000`

## 📋 API Endpoints

### Authentication
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `GET /api/auth/verify` - Verify JWT token

### User Management
- `GET /api/user/profile` - Get user profile
- `PUT /api/user/profile` - Update user profile
- `GET /api/user/dashboard` - Dashboard summary
- `GET /api/user/stats` - User statistics
- `GET /api/user/timeline` - Activity timeline
- `DELETE /api/user/account` - Delete account

### Workouts
- `GET /api/workout` - Get user workouts
- `POST /api/workout/generate` - Generate AI workout
- `POST /api/workout` - Create workout
- `PUT /api/workout/:id` - Update workout
- `DELETE /api/workout/:id` - Delete workout
- `POST /api/workout/:id/complete` - Mark complete

### Diet Plans
- `GET /api/diet` - Get diet plans
- `POST /api/diet/generate` - Generate AI diet plan
- `POST /api/diet` - Create diet plan
- `PUT /api/diet/:id` - Update diet plan
- `DELETE /api/diet/:id` - Delete diet plan
- `POST /api/diet/:id/complete` - Mark complete

### Progress Tracking
- `GET /api/progress` - Get progress entries
- `POST /api/progress` - Log daily progress
- `GET /api/progress/summary` - Progress summary
- `GET /api/progress/charts` - Chart data

### AI Chatbot
- `POST /api/chat` - Send chat message
- `GET /api/chat/history` - Get chat history
- `DELETE /api/chat/history` - Clear history

### Analytics
- `GET /api/analytics/dashboard` - Dashboard data
- `GET /api/analytics/calories` - Calorie charts
- `GET /api/analytics/workout-progress` - Workout progress
- `GET /api/analytics/weight-trend` - Weight trends
- `GET /api/analytics/nutrition` - Nutrition breakdown
- `GET /api/analytics/goal-progress` - Goal tracking
- `GET /api/analytics/achievements` - Achievements
- `GET /api/analytics/health-report` - Health report

## 🔐 Authentication

The API uses JWT (JSON Web Tokens) for authentication. Include the token in the Authorization header:

```javascript
Authorization: Bearer <your_jwt_token>
```

## 🤖 AI Integration

The backend integrates with Perplexity AI to provide:

- **Personalized Workouts**: Based on fitness goals, accidents, and preferences
- **Custom Diet Plans**: Considering allergies and nutritional needs
- **Intelligent Chatbot**: 24/7 fitness coaching and advice

### AI Request Examples

**Generate Workout:**
```json
{
  "fitnessGoal": "weight_loss",
  "duration": 45,
  "difficulty": "intermediate",
  "preferences": {
    "equipment": ["dumbbells", "resistance_bands"],
    "focusAreas": ["cardio", "strength"]
  }
}
```

**Generate Diet Plan:**
```json
{
  "fitnessGoal": "muscle_gain",
  "allergies": ["nuts", "dairy"],
  "calorieTarget": 2500,
  "preferences": {
    "dietType": "vegetarian",
    "mealsPerDay": 5
  }
}
```

## 📊 Data Models

### User Schema
- Personal information (name, email, age, height, weight)
- Health data (BMI, fitness goals, accidents, allergies)
- Preferences and settings

### Workout Schema
- Exercise details (sets, reps, duration, calories)
- AI-generated or custom workouts
- Completion tracking and performance metrics

### Diet Plan Schema
- Meal planning with nutrition breakdown
- Allergy and preference consideration
- Calorie and macro tracking

### Progress Schema
- Daily fitness and nutrition logging
- Weight and measurement tracking
- Achievement and milestone recording

## 🚦 Error Handling

The API uses standardized error responses:

```json
{
  "success": false,
  "error": "Error message",
  "statusCode": 400
}
```

Common status codes:
- `200` - Success
- `201` - Created
- `400` - Bad Request
- `401` - Unauthorized
- `403` - Forbidden
- `404` - Not Found
- `500` - Internal Server Error

## 🔒 Security Features

- **JWT Authentication** - Secure token-based auth
- **Password Hashing** - bcrypt with salt rounds
- **Rate Limiting** - Prevent API abuse
- **CORS Protection** - Cross-origin security
- **Helmet Security** - HTTP header security
- **Input Validation** - Mongoose schema validation

## 🧪 Testing

Test the API using the health check endpoint:

```bash
curl http://localhost:5000/api/health
```

Expected response:
```json
{
  "success": true,
  "message": "VigorCoach AI Backend is running",
  "timestamp": "2024-01-01T12:00:00.000Z",
  "environment": "development"
}
```

## 📈 Performance

- **MongoDB Indexing** - Optimized database queries
- **Aggregation Pipelines** - Efficient analytics processing
- **Rate Limiting** - 100 requests per 15 minutes per IP
- **Memory Management** - 10MB request size limit

## 🔧 Configuration

### MongoDB Setup
1. Install MongoDB locally or use MongoDB Atlas
2. Create database: `fitness`
3. Update `MONGODB_URI` in `.env`

### Perplexity AI Setup
1. Get API key from Perplexity AI
2. Update `PERPLEXITY_API_KEY` in `.env`

## 🚀 Deployment

### Production Checklist
- [ ] Set `NODE_ENV=production`
- [ ] Use strong `JWT_SECRET`
- [ ] Configure production MongoDB
- [ ] Set proper `FRONTEND_URL`
- [ ] Enable SSL/HTTPS
- [ ] Configure reverse proxy (nginx)
- [ ] Set up monitoring and logging

### Docker Deployment
```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 5000
CMD ["npm", "start"]
```

## 🤝 Contributing

1. Follow the existing code structure
2. Add proper error handling
3. Include JSDoc comments
4. Test all endpoints
5. Update this README if needed

## 📝 License

This project is part of the VigorCoach AI platform.

---

**VigorCoach AI Backend** - Empowering your fitness journey with AI-driven insights! 💪🤖
