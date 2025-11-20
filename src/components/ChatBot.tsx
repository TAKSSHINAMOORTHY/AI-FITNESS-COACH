import { useState, useRef, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { X, Send, MessageCircle, Bot, User } from "lucide-react";
import { chatWithAI } from "@/lib/ai";

interface ChatBotProps {
  userData: {
    name: string;
    fitnessGoal: string;
    bmi: string;
    bmiCategory: string;
    accidentHistory?: string;
    allergies?: string;
  };
  onClose: () => void;
}

interface Message {
  id: string;
  type: "user" | "bot";
  content: string;
  timestamp: Date;
}

export const ChatBot = ({ userData, onClose }: ChatBotProps) => {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "1",
      type: "bot",
      content: `Hi ${userData.name}! 👋 I'm your specialized fitness and nutrition AI assistant. I can help you with workouts, exercises, diet plans, meal recommendations, and motivational support. How can I assist with your fitness journey today? 💪`,
      timestamp: new Date(),
    }
  ]);
  const [inputValue, setInputValue] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const getContextualResponse = (userMessage: string): string => {
    const msg = userMessage.toLowerCase();

    // Motivation and general questions - CHECK THIS FIRST
    if (msg.includes('motivat') || msg.includes('inspire') || msg.includes('encourage') || 
        msg.includes('give me') || msg.includes('need') || msg.includes('help me') || 
        msg.includes('support') || msg.includes('keep going') || msg.includes('give up')) {
      const motivationResponses = [
        `You're on a great path, ${userData.name}! 💪 Remember: every workout counts, every healthy meal matters. Your goal of ${userData.fitnessGoal.replace('-', ' ')} is within reach - one day at a time. You've got this!`,
        `${userData.name}, you're already winning by showing up! 🌟 The hardest part is starting, and you're here. Keep that momentum going. Small consistent steps lead to big transformations!`,
        `Believe in yourself, ${userData.name}! 🔥 Your ${userData.fitnessGoal.replace('-', ' ')} journey is unique to you. Progress isn't linear - celebrate every small victory. You're stronger than you think!`,
        `${userData.name}, remember why you started! 🎯 Your commitment to ${userData.fitnessGoal.replace('-', ' ')} shows incredible dedication. Bad days don't erase good days - keep pushing forward!`,
        `You've got the power within you, ${userData.name}! ⚡ Every rep, every healthy choice, every day you don't give up - that's building the new you. Stay focused on your ${userData.fitnessGoal.replace('-', ' ')} goal!`
      ];
      return motivationResponses[Math.floor(Math.random() * motivationResponses.length)];
    }

    // Check if question is related to allowed topics
    const isAllowedTopic = 
      msg.includes('workout') || msg.includes('exercise') || msg.includes('training') || msg.includes('gym') || msg.includes('fitness') ||
      msg.includes('diet') || msg.includes('nutrition') || msg.includes('food') || msg.includes('eat') || msg.includes('meal') || msg.includes('calorie') ||
      msg.includes('goal') || msg.includes('weight') || msg.includes('muscle') || msg.includes('strength') || msg.includes('cardio') || 
      msg.includes('protein') || msg.includes('bmi') || msg.includes('injury') || msg.includes('pain') || msg.includes('start');

    // If not an allowed topic, return polite refusal
    if (!isAllowedTopic) {
      return "I'm specialized in fitness, nutrition, workouts, diet, meals, and motivation topics. Please ask me questions related to your fitness journey, workout routines, meal planning, or motivational support! 💪";
    }

    // Workout related questions
    if (msg.includes('workout') || msg.includes('exercise')) {
      if (userData.fitnessGoal === 'weight-loss') {
        return "For weight loss, I recommend combining cardio with strength training. Try HIIT workouts 3-4 times per week, along with bodyweight exercises. Focus on creating a calorie deficit through both exercise and diet.";
      } else if (userData.fitnessGoal === 'muscle-gain') {
        return "For muscle gain, prioritize compound movements like squats, deadlifts, and bench press. Aim for 3-4 strength training sessions per week with progressive overload. Don't forget adequate rest between sessions!";
      }
      return "Based on your fitness goal, I recommend a balanced approach combining cardio and strength training. Consistency is key - aim for at least 150 minutes of moderate exercise per week.";
    }

    // Diet related questions
    if (msg.includes('diet') || msg.includes('nutrition') || msg.includes('food') || msg.includes('eat')) {
      let response = "";
      if (userData.fitnessGoal === 'weight-loss') {
        response = "For weight loss, focus on a calorie deficit. Prioritize lean proteins, vegetables, and whole grains. ";
      } else if (userData.fitnessGoal === 'muscle-gain') {
        response = "For muscle gain, ensure adequate protein intake (0.8-1g per lb bodyweight). Include complex carbs for energy and healthy fats. ";
      } else {
        response = "Maintain a balanced diet with adequate protein, healthy fats, and complex carbohydrates. ";
      }

      if (userData.allergies) {
        response += `Note: Avoid ${userData.allergies} as per your allergy profile. `;
      }

      return response + "Stay hydrated and consider meal timing around your workouts.";
    }

    // BMI related questions
    if (msg.includes('bmi') || msg.includes('weight')) {
      return `Your current BMI is ${userData.bmi}, which falls in the ${userData.bmiCategory} category. This helps inform your fitness plan. ${userData.fitnessGoal === 'weight-loss' ? 'Focus on creating a sustainable calorie deficit.' : userData.fitnessGoal === 'muscle-gain' ? 'You may need to eat in a slight surplus to build muscle.' : 'Maintain a balanced approach to reach your goals.'}`;
    }

    // Injury related questions
    if (msg.includes('injury') || msg.includes('pain') || msg.includes('accident')) {
      if (userData.accidentHistory) {
        return `I see you have a history of ${userData.accidentHistory}. Always prioritize safety and listen to your body. Consider low-impact alternatives and consult with a healthcare provider for specific exercises. I can suggest modified workouts that avoid stressing affected areas.`;
      }
      return "If you're experiencing pain or have concerns about injuries, it's best to consult with a healthcare provider. I can suggest low-impact alternatives and modified exercises in the meantime.";
    }

    // Default responses for fitness-related questions
    const defaultResponses = [
      "That's a great question! Can you be more specific about what aspect of fitness or nutrition you'd like help with?",
      "I'm here to help with your fitness journey! Feel free to ask about workouts, diet, meals, or motivation.",
      "Based on your profile, I can provide personalized advice on workouts, nutrition, and staying motivated. What would you like to know?",
    ];

    return defaultResponses[Math.floor(Math.random() * defaultResponses.length)];
  };

  const handleSendMessage = async () => {
    if (!inputValue.trim()) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      type: "user",
      content: inputValue,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);
    setInputValue("");
    setIsTyping(true);

    // Try backend AI first; if unavailable, fall back to rule-based response
    try {
      // Build conversation history from recent messages (last 6 messages for context)
      const recentHistory = messages.slice(-6).map(m => `${m.type === 'user' ? 'User' : 'Assistant'}: ${m.content}`);
      
      const aiReply = await chatWithAI(inputValue, {
        user: userData,
        now: new Date().toISOString(),
      }, recentHistory);
      const replyText = aiReply || getContextualResponse(inputValue);
      const botResponse: Message = {
        id: (Date.now() + 1).toString(),
        type: "bot",
        content: replyText,
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, botResponse]);
    } catch {
      const botResponse: Message = {
        id: (Date.now() + 1).toString(),
        type: "bot",
        content: getContextualResponse(inputValue),
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, botResponse]);
    } finally {
      setIsTyping(false);
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-50 w-[min(380px,calc(100vw-2rem))] pointer-events-auto">
      <Card className="w-full h-[70vh] sm:h-[80vh] flex flex-col shadow-xl border rounded-xl bg-background">
        <CardHeader className="flex-row items-center justify-between space-y-0 pb-4">
          <CardTitle className="flex items-center gap-2 text-lg">
            <MessageCircle className="w-5 h-5 text-primary" />
            AI Assistant
          </CardTitle>
          <Button variant="ghost" size="sm" onClick={onClose}>
            <X className="w-4 h-4" />
          </Button>
        </CardHeader>

        <CardContent className="flex-1 flex flex-col p-0 min-h-0">
          {/* User Context */}
          <div className="px-6 pb-4 border-b">
            <div className="flex flex-wrap gap-2">
              <Badge variant="outline">{userData.fitnessGoal.replace('-', ' ')}</Badge>
              <Badge variant="outline">BMI: {userData.bmi}</Badge>
              {userData.accidentHistory && <Badge variant="destructive">Injury History</Badge>}
              {userData.allergies && <Badge variant="secondary">Allergies</Badge>}
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-6 py-4" ref={scrollRef}>
            <div className="space-y-4">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex gap-3 items-end ${message.type === "user" ? "justify-end" : "justify-start"}`}
                >
                  {message.type === "bot" && (
                    <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 min-w-8">
                      <Bot className="w-4 h-4 text-primary" />
                    </div>
                  )}

                  <div
                    className={`max-w-[80%] p-3 rounded-lg ${
                      message.type === "user"
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary"
                    }`}
                  >
                    <p className="text-sm">{message.content}</p>
                    <p className="text-xs opacity-70 mt-1">
                      {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>

                  {message.type === "user" && (
                    <div className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center flex-shrink-0 min-w-8">
                      <User className="w-4 h-4" />
                    </div>
                  )}
                </div>
              ))}

              {isTyping && (
                <div className="flex gap-3 justify-start">
                  <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                    <Bot className="w-4 h-4 text-primary" />
                  </div>
                  <div className="bg-secondary p-3 rounded-lg">
                    <div className="flex gap-1">
                      <div className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce"></div>
                      <div className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce" style={{ animationDelay: '0.1s' }}></div>
                      <div className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Input */}
          <div className="p-6 border-t">
            <div className="flex gap-2">
              <Input
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Type your question..."
                onKeyDown={(e) => e.key === "Enter" && handleSendMessage()}
                disabled={isTyping}
              />
              <Button
                onClick={handleSendMessage}
                disabled={!inputValue.trim() || isTyping}
                size="sm"
              >
                <Send className="w-4 h-4" />
              </Button>
            </div>

            {/* Quick suggestions */}
            <div className="flex flex-wrap gap-2 mt-3">
              {[
                "What should I eat today?",
                "Suggest a workout",
                "How can I stay motivated?",
                "Explain my BMI"
              ].map((suggestion, index) => (
                <Button
                  key={index}
                  variant="outline"
                  size="sm"
                  className="text-xs"
                  onClick={() => setInputValue(suggestion)}
                  disabled={isTyping}
                >
                  {suggestion}
                </Button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
