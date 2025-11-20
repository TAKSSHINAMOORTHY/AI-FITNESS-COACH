import axios from 'axios';

class AIService {
  constructor() {
    this.apiUrl = process.env.PERPLEXITY_API_URL;
    // Support multiple keys via comma-separated env var; fallback to single key
    const keysEnv = process.env.PERPLEXITY_API_KEYS || '';
    const singleKey = process.env.PERPLEXITY_API_KEY || '';
    const keys = keysEnv
      .split(',')
      .map(k => k.trim())
      .filter(Boolean);
    if (!keys.length && singleKey) keys.push(singleKey);
    this.apiKeys = keys;

    this.client = axios.create({
      baseURL: this.apiUrl,
      headers: {
        'Content-Type': 'application/json',
      }
    });
  }

  // Try request with each key until one succeeds; minimal jitter backoff between attempts
  async postJSON(path, data) {
    if (!this.apiKeys || !this.apiKeys.length) {
      throw new Error('PERPLEXITY_API_KEY(S) not configured');
    }
    let lastError;
    for (let i = 0; i < this.apiKeys.length; i++) {
      const key = this.apiKeys[i];
      try {
        const res = await this.client.post(path, data, {
          headers: { Authorization: `Bearer ${key}` },
          timeout: 30000,
        });
        return res;
      } catch (err) {
        lastError = err;
        const status = err?.response?.status;
        // Retry with next key on auth/rate limit/server errors; otherwise break
        const retryable = status === 401 || status === 403 || status === 429 || (status >= 500 && status < 600) || !status;
        if (retryable && i < this.apiKeys.length - 1) {
          // small backoff
          await new Promise(r => setTimeout(r, 150 + Math.random() * 200));
          continue;
        }
        break;
      }
    }
    throw lastError || new Error('Perplexity request failed');
  }

  async generateWorkout(userProfile) {
    const { fitnessGoal, accidentHistory, age, bmi, bmiCategory } = userProfile;

    const prompt = `Generate a personalized workout plan for a ${age}-year-old person with BMI ${bmi} (${bmiCategory}) whose fitness goal is ${fitnessGoal}. ${accidentHistory ? `They have the following injury history: ${accidentHistory}. Please modify exercises to avoid aggravating these conditions.` : ''}

Please provide a JSON response with the following structure:
{
  "title": "Workout Title",
  "description": "Brief description",
  "difficulty": "beginner/intermediate/advanced",
  "totalDuration": 45,
  "exercises": [
    {
      "name": "Exercise Name",
      "type": "Cardio/Strength/Flexibility/etc",
      "sets": 3,
      "reps": "12",
      "calories": 25,
      "duration": 5,
      "instructions": "How to perform the exercise"
    }
  ],
  "modifications": {
    "injuryConsiderations": ["Any specific modifications for injuries"],
    "customizations": "Additional notes"
  }
}

Focus on exercises that can be done at home with minimal equipment. Ensure the workout is safe and appropriate for their fitness level and any physical limitations.`;

    try {
      const response = await this.postJSON('', {
        model: 'llama-3.1-sonar-small-128k-online',
        messages: [
          {
            role: 'system',
            content: 'You are a professional fitness trainer and exercise physiologist. Provide safe, effective workout plans tailored to individual needs and limitations.'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        max_tokens: 2000,
        temperature: 0.7
      });

      const content = response.data.choices[0].message.content;

      // Try to extract JSON from the response
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          return JSON.parse(jsonMatch[0]);
        } catch (parseError) {
          console.error('JSON parsing error:', parseError);
          return this.generateFallbackWorkout(fitnessGoal, accidentHistory);
        }
      }

      return this.generateFallbackWorkout(fitnessGoal, accidentHistory);
    } catch (error) {
      console.error('AI workout generation error:', error);
      return this.generateFallbackWorkout(fitnessGoal, accidentHistory);
    }
  }

  async generateDiet(userProfile) {
    const { fitnessGoal, allergies, age, bmi, bmiCategory } = userProfile;

    const prompt = `Generate a personalized daily diet plan for a ${age}-year-old person with BMI ${bmi} (${bmiCategory}) whose fitness goal is ${fitnessGoal}. ${allergies ? `They have the following allergies: ${allergies}. Please provide safe alternatives.` : ''}

Please provide a JSON response with the following structure:
{
  "title": "Diet Plan Title",
  "description": "Brief description",
  "dailyTargets": {
    "calories": 1600,
    "protein": 120,
    "carbs": 180,
    "fats": 60
  },
  "meals": [
    {
      "name": "Meal Name",
      "type": "Breakfast/Lunch/Dinner/Snack",
      "time": "8:00 AM",
      "calories": 300,
      "macros": {
        "protein": 20,
        "carbs": 40,
        "fats": 12
      },
      "description": "Detailed meal description",
      "ingredients": [
        {"name": "Ingredient", "quantity": "1", "unit": "cup"}
      ],
      "allergyAlternatives": [
        {"allergen": "nuts", "alternative": "seeds", "description": "Use sunflower seeds instead"}
      ]
    }
  ],
  "customizations": {
    "allergyModifications": ["List of modifications made for allergies"],
    "specialRequests": "Any additional notes"
  }
}

Focus on nutritious, whole foods that support the fitness goal and accommodate any allergies.`;

    try {
      const response = await this.postJSON('', {
        model: 'llama-3.1-sonar-small-128k-online',
        messages: [
          {
            role: 'system',
            content: 'You are a certified nutritionist and dietitian. Provide balanced, healthy meal plans tailored to individual fitness goals and dietary restrictions.'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        max_tokens: 2000,
        temperature: 0.7
      });

      const content = response.data.choices[0].message.content;

      // Try to extract JSON from the response
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          return JSON.parse(jsonMatch[0]);
        } catch (parseError) {
          console.error('JSON parsing error:', parseError);
          return this.generateFallbackDiet(fitnessGoal, allergies);
        }
      }

      return this.generateFallbackDiet(fitnessGoal, allergies);
    } catch (error) {
      console.error('AI diet generation error:', error);
      return this.generateFallbackDiet(fitnessGoal, allergies);
    }
  }

  async generateChatResponse(message, userContext, conversationHistory = []) {
    const { fitnessGoal, bmi, bmiCategory, accidentHistory, allergies, name } = userContext || {};

    // Check if question is related to allowed topics
    const msg = String(message).toLowerCase();
    const isAllowedTopic = 
      msg.includes('workout') || msg.includes('exercise') || msg.includes('training') || msg.includes('gym') || msg.includes('fitness') ||
      msg.includes('diet') || msg.includes('nutrition') || msg.includes('food') || msg.includes('eat') || msg.includes('meal') || msg.includes('calorie') ||
      msg.includes('motivat') || msg.includes('inspire') || msg.includes('encourage') || msg.includes('goal') ||
      msg.includes('give me') || msg.includes('need') || msg.includes('help') || msg.includes('support') || msg.includes('keep going') ||
      msg.includes('weight') || msg.includes('muscle') || msg.includes('strength') || msg.includes('cardio') || msg.includes('protein');

    // If not an allowed topic, return polite refusal with variation
    if (!isAllowedTopic) {
      const refusals = [
        "I'm specialized in fitness, nutrition, workouts, diet, meals, and motivation topics. Please ask me questions related to your fitness journey! 💪",
        "I focus on helping with workouts, nutrition, diet plans, and staying motivated. Let's keep our conversation about your fitness goals! 🏋️",
        "My expertise is in fitness training, meal planning, and motivational support. How can I help with your health and fitness journey? 🎯",
        "I'm here to assist with exercise routines, dietary advice, and fitness motivation. What fitness topic can I help you with? 🌟"
      ];
      return refusals[Math.floor(Math.random() * refusals.length)];
    }

    const ctxParts = [];
    if (name) ctxParts.push(`name: ${name}`);
    if (fitnessGoal) ctxParts.push(`fitnessGoal: ${fitnessGoal}`);
    if (bmi) ctxParts.push(`BMI: ${bmi}${bmiCategory ? ` (${bmiCategory})` : ''}`);
    if (accidentHistory) ctxParts.push(`injuries: ${accidentHistory}`);
    if (allergies) ctxParts.push(`allergies: ${allergies}`);
    const contextPrompt = ctxParts.length ? `User context: { ${ctxParts.join(', ')} }` : 'User context: {}';

    // Build conversation history context
    const historyContext = conversationHistory.length > 0 
      ? `\n\nRecent conversation:\n${conversationHistory.join('\n')}\n\nIMPORTANT: Provide a FRESH, DIFFERENT perspective or angle than your previous responses. Avoid repeating the same advice or phrasing.`
      : '';

    const prompt = `${contextPrompt}${historyContext}

User message: ${message}

You are a specialized fitness and nutrition AI assistant. ONLY answer questions related to: workouts, exercise, training, diet, nutrition, meals, food, and motivation. Answer directly and concisely (under 180 words). 

CRITICAL: If this is a repeated or similar question, provide COMPLETELY DIFFERENT advice, tips, or perspectives than before. Use varied examples, different exercises, alternative approaches, or new motivational angles. NEVER repeat the same response. Be creative and offer fresh insights each time.

Personalize using the user context. If advice could impact health, suggest consulting a professional.`;

    try {
      const response = await this.postJSON('', {
        model: 'llama-3.1-sonar-small-128k-online',
        messages: [
          {
            role: 'system',
            content: 'You are a specialized AI fitness and nutrition coach. ONLY provide advice on workouts, exercise, diet, nutrition, meals, and motivation. Politely decline to answer questions outside these topics. CRITICAL: Always provide VARIED, NON-REPETITIVE responses. If asked similar questions, offer completely different perspectives, exercises, tips, or motivational strategies each time. Be creative and fresh in every response. Always consider the user\'s specific profile, goals, and limitations.'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        max_tokens: 300,
        temperature: 0.9
      });

      return response.data.choices[0].message.content;
    } catch (error) {
      console.error('AI chat response error:', error);
      return this.generateFallbackChatResponse(message, userContext);
    }
  }

  generateFallbackWorkout(fitnessGoal, accidentHistory) {
    const fallbackWorkouts = {
      'weight-loss': {
        title: 'Beginner Weight Loss Circuit',
        description: 'A gentle circuit focused on burning calories',
        difficulty: 'beginner',
        totalDuration: 30,
        exercises: [
          {
            name: 'Marching in Place',
            type: 'Cardio',
            sets: 3,
            reps: '30 seconds',
            calories: 20,
            duration: 5,
            instructions: 'March in place, lifting knees high'
          },
          {
            name: 'Wall Push-ups',
            type: 'Upper Body',
            sets: 2,
            reps: '10',
            calories: 15,
            duration: 5,
            instructions: 'Stand arm\'s length from wall, push against it'
          }
        ],
        modifications: {
          injuryConsiderations: accidentHistory ? ['Modified for injury history'] : [],
          customizations: 'Low-impact alternatives provided'
        }
      },
      'muscle-gain': {
        title: 'Bodyweight Strength Training',
        description: 'Build muscle with bodyweight exercises',
        difficulty: 'intermediate',
        totalDuration: 40,
        exercises: [
          {
            name: 'Push-ups',
            type: 'Upper Body',
            sets: 3,
            reps: '10',
            calories: 25,
            duration: 8,
            instructions: 'Standard push-up position'
          },
          {
            name: 'Squats',
            type: 'Lower Body',
            sets: 3,
            reps: '12',
            calories: 30,
            duration: 8,
            instructions: 'Feet shoulder-width apart, squat down'
          }
        ],
        modifications: {
          injuryConsiderations: accidentHistory ? ['Modified for injury history'] : [],
          customizations: 'Progressive overload recommended'
        }
      }
    };

    return fallbackWorkouts[fitnessGoal] || fallbackWorkouts['weight-loss'];
  }

  generateFallbackDiet(fitnessGoal, allergies) {
    const fallbackDiets = {
      'weight-loss': {
        title: 'Balanced Weight Loss Plan',
        description: 'Nutritious meals for healthy weight loss',
        dailyTargets: { calories: 1400, protein: 100, carbs: 140, fats: 50 },
        meals: [
          {
            name: 'Greek Yogurt Bowl',
            type: 'Breakfast',
            time: '8:00 AM',
            calories: 250,
            macros: { protein: 20, carbs: 25, fats: 8 },
            description: 'Greek yogurt with berries',
            ingredients: [{ name: 'Greek yogurt', quantity: '1', unit: 'cup' }],
            allergyAlternatives: allergies ? [{ allergen: 'dairy', alternative: 'coconut yogurt', description: 'Use dairy-free alternative' }] : []
          }
        ],
        customizations: {
          allergyModifications: allergies ? ['Modified for allergies'] : [],
          specialRequests: 'Focus on whole foods'
        }
      }
    };

    return fallbackDiets[fitnessGoal] || fallbackDiets['weight-loss'];
  }

  generateFallbackChatResponse(message, userContext = {}) {
    const name = userContext?.name ? `, ${userContext.name}` : '';
    const m = String(message).toLowerCase();
    
    // Motivation questions - CHECK FIRST
    if (m.includes('motivat') || m.includes('inspire') || m.includes('encourage') || 
        m.includes('give me') || m.includes('need') || m.includes('help me') || 
        m.includes('support') || m.includes('keep going')) {
      const motivationResponses = [
        `You're doing amazing${name}! 💪 Every workout counts, every healthy meal matters. Your goal is within reach - one day at a time!`,
        `Believe in yourself${name}! 🌟 You're already winning by showing up. Small consistent steps lead to big transformations!`,
        `You've got this${name}! 🔥 Progress isn't linear - celebrate every victory. You're stronger than you think!`,
        `Remember why you started${name}! 🎯 Bad days don't erase good days - keep pushing forward!`,
        `The power is within you${name}! ⚡ Every rep, every healthy choice builds the new you. Stay focused!`
      ];
      return motivationResponses[Math.floor(Math.random() * motivationResponses.length)];
    }
    
    // Random variation for diet/nutrition questions
    if (m.includes('diet') || m.includes('nutrition') || m.includes('calorie') || m.includes('eat')) {
      const dietResponses = [
        `Aim for balanced meals: lean protein, colorful veggies, complex carbs, and healthy fats. Stay hydrated and plan meals ahead${name}.`,
        `Focus on whole foods and portion control. Track macros: 40% carbs, 30% protein, 30% fats. Meal prep helps${name}!`,
        `Try the plate method: half veggies, quarter protein, quarter grains. Eat mindfully${name}.`,
        `Prioritize protein at every meal. Include fiber-rich foods and drink water before meals${name}!`
      ];
      return dietResponses[Math.floor(Math.random() * dietResponses.length)];
    }
    
    // Random variation for workout/exercise questions
    if (m.includes('workout') || m.includes('exercise') || m.includes('training')) {
      const workoutResponses = [
        `Start with 2–3 full‑body sessions weekly: push, pull, legs, plus cardio. Progress gradually${name}.`,
        `Mix compound movements with cardio intervals. Aim for 3-4 sessions with rest days${name}!`,
        `Try circuit training: 30s work, 15s rest. Rotate upper, lower, core. Build consistency${name}.`,
        `Focus on progressive overload: increase reps/weight weekly. Warm up properly${name}!`
      ];
      return workoutResponses[Math.floor(Math.random() * workoutResponses.length)];
    }
    
    // Random variation for BMI questions
    if (m.includes('bmi')) {
      const bmiResponses = [
        `BMI is a rough tool. Combine it with waist-to-height ratio and how you feel${name}.`,
        `BMI has limitations. Focus on body composition and energy levels${name}.`,
        `BMI is one metric. Consider fitness level and overall health markers${name}.`
      ];
      return bmiResponses[Math.floor(Math.random() * bmiResponses.length)];
    }
    
    // Random generic responses
    const generics = [
      `Thanks${name}! Focus on your goal, take consistent steps, track progress!`,
      `Great question${name}! Break goals into milestones, stay consistent!`,
      `I'm here to help${name}! One habit at a time, build momentum!`
    ];
    return generics[Math.floor(Math.random() * generics.length)];
  }
}

export default new AIService();
