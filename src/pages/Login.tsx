import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";
import { Activity, AlertTriangle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

const Login = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isBackendUp, setIsBackendUp] = useState<boolean | null>(null);
  const [checkingBackend, setCheckingBackend] = useState(false);
  const navigate = useNavigate();

  // Lightweight health check to detect if backend is reachable
  const checkBackendHealth = async () => {
    setCheckingBackend(true);
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2500);
      const res = await fetch("/api/health", {
        method: "GET",
        signal: controller.signal,
      });
      clearTimeout(timeout);
      setIsBackendUp(res.ok);
    } catch (_err) {
      setIsBackendUp(false);
    } finally {
      setCheckingBackend(false);
    }
  };

  useEffect(() => {
    checkBackendHealth();
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password }),
      });

      if (response.ok) {
        const data = await response.json();
        localStorage.setItem("isAuthenticated", "true");
        localStorage.setItem("userEmail", email);
        localStorage.setItem("token", data.token);

        const userData = {
          id: data.user?.id || "temp-id",
          name: data.user?.name || email.split('@')[0],
          email,
          phone: data.user?.phone || "",
          age: data.user?.age || undefined,
          height: data.user?.height || undefined,
          weight: data.user?.weight || undefined,
          bmi: data.user?.bmi || undefined,
          bmiCategory: data.user?.bmiCategory || undefined,
          fitnessGoal: data.user?.fitnessGoal || "",
          accidentHistory: data.user?.accidentHistory || [],
          allergies: data.user?.allergies || [],
        };
        localStorage.setItem("userData", JSON.stringify(userData));

        toast({ title: "Welcome back!", description: "You have successfully logged in." });
        navigate("/dashboard");
        return;
      }

      // Non-OK responses: try to show a specific message
  let errorDetail: string | undefined;
  try { const data = await response.json(); errorDetail = data?.error || data?.message; } catch (e) { console.debug('Failed to parse error JSON', e); }

      if (response.status === 400 || response.status === 401) {
        toast({ title: "Invalid credentials", description: errorDetail || "Please check your email and password.", variant: "destructive" });
        return;
      }
      if (response.status >= 500) {
        toast({ title: "Server error", description: "Something went wrong on the server. Please try again later.", variant: "destructive" });
        return;
      }
      toast({ title: "Login failed", description: errorDetail || "Please try again.", variant: "destructive" });
    } catch (error) {
      // Network/proxy/offline errors
      toast({
        title: "Backend not reachable",
        description: "The API server seems to be offline. Please start the backend and try again.",
        variant: "destructive",
      });
      console.warn('Backend not available; login aborted.', error);
    }

    setIsLoading(false);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-secondary/20 to-accent/10 p-4">
      <div className="w-full max-w-md space-y-3">
        {isBackendUp === false && (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <div>
              <AlertTitle>Backend server not running</AlertTitle>
              <AlertDescription>
                We couldn't reach the API. Please start the backend and try again.
              </AlertDescription>
            </div>
            <div className="mt-2 flex gap-2">
              <Button size="sm" variant="destructive" onClick={checkBackendHealth} disabled={checkingBackend}>
                {checkingBackend ? "Checking..." : "Retry"}
              </Button>
            </div>
          </Alert>
        )}
        <Card className="w-full">
        <CardHeader className="text-center">
          <div className="flex justify-center mb-4">
            <div className="p-3 rounded-full gradient-primary">
              <Activity className="w-8 h-8 text-white" />
            </div>
          </div>
          <CardTitle className="text-2xl font-bold">Welcome to AI Fitness</CardTitle>
          <p className="text-muted-foreground">Sign in to continue your fitness journey</p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="Enter your email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <Button
              type="submit"
              className="w-full"
              disabled={isLoading}
            >
              {isLoading ? "Signing in..." : "Sign In"}
            </Button>
          </form>
          <div className="mt-6 text-center text-sm">
            <span className="text-muted-foreground">Don't have an account? </span>
            <Link to="/register" className="text-primary hover:underline font-medium">
              Sign up
            </Link>
          </div>
        </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Login;
