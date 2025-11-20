import { useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Activity, Target, Users, TrendingUp, Heart, Zap } from "lucide-react";

const Index = () => {
  const navigate = useNavigate();

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token) {
      navigate("/dashboard");
    }
  }, [navigate]);

  const features = [
    {
      icon: Target,
      title: "Personalized Goals",
      description: "AI-powered recommendations based on your BMI, fitness level, and health history"
    },
    {
      icon: Activity,
      title: "Smart Workouts",
      description: "Customized exercise plans that adapt to your injuries and fitness goals"
    },
    {
      icon: Heart,
      title: "Nutrition Tracking",
      description: "Meal plans tailored to your allergies and dietary requirements"
    },
    {
      icon: TrendingUp,
      title: "Progress Analytics",
      description: "Visual charts and insights to track your fitness journey"
    },
    {
      icon: Users,
      title: "AI Coach",
      description: "24/7 intelligent chatbot support for motivation and guidance"
    },
    {
      icon: Zap,
      title: "Real-time Tracking",
      description: "Monitor calories burned, workouts completed, and daily progress"
    }
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-secondary/20 to-accent/10">
      {/* Hero Section */}
      <section className="relative overflow-hidden">
        <div className="container mx-auto px-4 py-20">
          <div className="text-center max-w-4xl mx-auto">
            <div className="flex justify-center mb-8">
              <div className="p-4 rounded-full gradient-primary shadow-lg">
                <Activity className="w-12 h-12 text-white" />
              </div>
            </div>

            <h1 className="text-5xl md:text-7xl font-bold mb-6 bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
              AI Fitness
            </h1>

            <p className="text-xl md:text-2xl text-muted-foreground mb-8 leading-relaxed">
              Your intelligent fitness companion that adapts to your unique health profile,
              injuries, and goals for a safer, smarter workout experience.
            </p>

            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Button size="lg" className="text-lg px-8 py-6" asChild>
                <Link to="/register">Start Your Journey</Link>
              </Button>
              <Button size="lg" variant="outline" className="text-lg px-8 py-6" asChild>
                <Link to="/login">Sign In</Link>
              </Button>
            </div>

            <div className="flex items-center justify-center gap-8 mt-12 text-sm text-muted-foreground">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-success rounded-full"></div>
                <span>No equipment needed</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-warning rounded-full"></div>
                <span>Injury-safe workouts</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-info rounded-full"></div>
                <span>AI-powered coaching</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-20 bg-card/50">
        <div className="container mx-auto px-4">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold mb-4">
              Everything you need for a successful fitness journey
            </h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Our comprehensive platform combines AI intelligence with personal health data
              to create the perfect fitness experience for you.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {features.map((feature, index) => (
              <Card key={index} className="hover:shadow-lg transition-shadow duration-300">
                <CardContent className="p-6">
                  <div className="flex items-center gap-4 mb-4">
                    <div className="p-3 rounded-full bg-primary/10">
                      <feature.icon className="w-6 h-6 text-primary" />
                    </div>
                    <h3 className="text-xl font-semibold">{feature.title}</h3>
                  </div>
                  <p className="text-muted-foreground leading-relaxed">
                    {feature.description}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20">
        <div className="container mx-auto px-4">
          <div className="text-center max-w-3xl mx-auto">
            <h2 className="text-3xl md:text-4xl font-bold mb-6">
              Ready to transform your fitness journey?
            </h2>
            <p className="text-lg text-muted-foreground mb-8">
              Join thousands of users who have achieved their fitness goals with personalized,
              AI-driven coaching that adapts to their unique needs.
            </p>
            <Button size="lg" className="text-lg px-8 py-6" asChild>
              <Link to="/register">Get Started Free</Link>
            </Button>

            <div className="mt-8 text-sm text-muted-foreground">
              <p>✨ No credit card required • 🔒 Your data is secure • 💪 Start seeing results immediately</p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-card border-t">
        <div className="container mx-auto px-4 py-8">
          <div className="flex items-center justify-center gap-2">
            <Activity className="w-5 h-5 text-primary" />
            <span className="font-semibold">AI Fitness</span>
            <span className="text-muted-foreground">• Intelligent Fitness Coaching</span>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Index;
