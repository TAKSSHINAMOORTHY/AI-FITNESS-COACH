import { useEffect, useMemo, useState } from "react";
import { format, startOfWeek, addDays, isSameDay } from "date-fns";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Activity,
  Target,
  Flame,
  Apple,
  TrendingUp,
  Calendar,
  User,
  LogOut,
  MessageCircle,
  Dumbbell,
  Utensils
} from "lucide-react";
import { CalorieChart } from "@/components/CalorieChart";
import { WorkoutProgress } from "@/components/WorkoutProgress";
import { TodayWorkout } from "@/components/TodayWorkout";
import { RecommendedDiet } from "@/components/RecommendedDiet";
import { ChatBot } from "@/components/ChatBot";
import ProfileCard from "@/components/ProfileCard";
import { getMonthlyWorkoutCount, getTodayTotals } from "@/lib/localProgress";
import { fetchWithAuth } from "@/lib/auth";

interface UserData {
  id: string;
  name: string;
  email: string;
  phone?: string;
  age?: number;
  height?: number;
  weight?: number;
  bmi?: number;
  bmiCategory?: string;
  fitnessGoal?: string;
  accidentHistory?: Array<{
    type: string;
    description: string;
    date: string;
    recoveryStatus: string;
    restrictions: string[];
  }>;
  allergies?: Array<{
    type: string;
    allergen: string;
    severity: string;
    description: string;
  }>;
}

// Minimal shape for analytics we care about in this view
interface DashboardAnalytics {
  today: {
    caloriesBurned: number;
    caloriesConsumed: number;
    workoutCompleted: boolean;
  };
  weekly: {
    workoutsCompleted: number;
    weeklyGoal: number;
    progressPercentage: number;
  };
  monthly: {
    totalWorkouts: number;
    totalCaloriesBurned?: number;
    totalCaloriesConsumed?: number;
  };
}

const Dashboard = () => {
  const [userData, setUserData] = useState<UserData | null>(null);
  const [showChat, setShowChat] = useState(false);
  // Backend-driven analytics
  const [analytics, setAnalytics] = useState<DashboardAnalytics | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [refreshCounter, setRefreshCounter] = useState(0);
  // Local fallback stats for demo mode (no token)
  const [localStats, setLocalStats] = useState({
    caloriesBurned: 0,
    caloriesConsumed: 0,
    workoutCompleted: false,
    totalWorkouts: 0,
  });
  // Track warning violations
  const [warningCount, setWarningCount] = useState(0);
  const [criticalCount, setCriticalCount] = useState(0);
  const [lastAlertShown, setLastAlertShown] = useState<string>('');
  const navigate = useNavigate();

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      navigate("/login");
      return;
    }

    const loadProfile = async () => {
      try {
        console.log('Fetching user profile...');
        const res = await fetchWithAuth('/api/user/profile', { method: 'GET' });
        console.log('Profile response status:', res.status);
        if (!res.ok) throw new Error(`Profile fetch failed: ${res.status}`);
        const data = await res.json();
        console.log('Profile data received:', data);
        const parsedData = data.user as UserData;
        // Normalize backward compatibility if needed
        const normalizedData: UserData = {
          ...parsedData,
          accidentHistory: Array.isArray(parsedData.accidentHistory)
            ? parsedData.accidentHistory
            : parsedData.accidentHistory && typeof parsedData.accidentHistory === 'string' && (parsedData.accidentHistory as string).trim()
            ? (parsedData.accidentHistory as string).split(';').map((accident: string) => {
                const parts = accident.trim().split(':');
                return {
                  type: parts[0]?.trim() || "General Injury",
                  description: parts[1]?.trim() || accident.trim(),
                  date: "Unknown",
                  recoveryStatus: "Recovered",
                  restrictions: []
                };
              }).filter(acc => acc.type && acc.description)
            : [],
          allergies: Array.isArray(parsedData.allergies)
            ? parsedData.allergies
            : typeof parsedData.allergies === 'string' && (parsedData.allergies as string).trim()
            ? (parsedData.allergies as string).split(',').map((allergen: string) => {
                const cleaned = allergen.trim();
                // Parse format like "Peanuts (severe): Description" or just "Peanuts"
                const match = cleaned.match(/^([^(]+)(?:\s*\(([^)]+)\))?(?:\s*:\s*(.+))?$/);
                return {
                  type: "Food",
                  allergen: match ? match[1].trim() : cleaned,
                  severity: match && match[2] ? match[2].trim() : "Moderate",
                  description: match && match[3] ? match[3].trim() : `Allergy to ${match ? match[1].trim() : cleaned}`
                };
              }).filter(allergy => allergy.allergen) // Remove empty allergens
            : []
        };
        console.log('Setting user data:', normalizedData);
        setUserData(normalizedData);
        localStorage.setItem('userData', JSON.stringify(normalizedData));
        // No queued sync anymore, but keep refresh mechanism
        setRefreshCounter((c) => c + 1);
      } catch (error) {
        // If server unreachable or unauthorized, force login (no demo fallback)
        console.error('Profile load error:', error);
        navigate('/login');
      }
    };
    loadProfile();
  }, [navigate]);


  // React to local meal updates (optimistic UI)
  useEffect(() => {
    const onMealsUpdated = (e: Event) => {
      const detail = (e as CustomEvent).detail as { caloriesConsumed?: number } | undefined;
      if (detail && typeof detail.caloriesConsumed === 'number') {
        handleProgressUpdated({ caloriesConsumed: detail.caloriesConsumed });
      } else {
        const today = getTodayTotals();
        handleProgressUpdated({ caloriesConsumed: today.caloriesConsumed });
      }
    };
    window.addEventListener('vigor:meals-updated', onMealsUpdated as EventListener);
    return () => {
      window.removeEventListener('vigor:meals-updated', onMealsUpdated as EventListener);
    };
  }, []);

  // Fetch analytics from backend when authenticated; otherwise, hydrate from local progress
  useEffect(() => {
    let cancelled = false;
    const fetchAnalytics = async () => {
      const token = localStorage.getItem("token");
      // Always seed local stats first so UI reflects latest local progress instantly
      try {
        const todayLocal = getTodayTotals();
        if (!cancelled) {
          setLocalStats((prev) => ({
            ...prev,
            caloriesBurned: todayLocal.caloriesBurned,
            caloriesConsumed: todayLocal.caloriesConsumed,
            workoutCompleted: todayLocal.workoutCompleted,
          }));
        }
      } catch (e) {
        // ignore local seed failures
        console.warn('Local stats seed failed', e);
      }

      if (!token) {
        // Demo mode: compute from local storage
        const today = getTodayTotals();
        const totalWorkouts = getMonthlyWorkoutCount();
        if (!cancelled) {
          setAnalytics(null);
          setLocalStats((prev) => ({
            ...prev,
            caloriesBurned: today.caloriesBurned,
            caloriesConsumed: today.caloriesConsumed,
            workoutCompleted: today.workoutCompleted,
            totalWorkouts,
          }));
        }
        return;
      }
      try {
        setLoadingAnalytics(true);
        const res = await fetchWithAuth("/api/analytics/dashboard", {
          headers: {
            "Content-Type": "application/json",
          },
          method: "GET",
        });
        if (!res.ok) throw new Error(`Failed to load analytics: ${res.status}`);
        const data = await res.json();
        if (!cancelled) {
          setAnalytics(data.analytics);
          // Merge server analytics without letting zeros wipe out local optimistic values.
          // Prefer the higher value for same-day calories metrics so UI reflects latest local actions immediately.
          setLocalStats((prev) => ({
            ...prev,
            caloriesBurned: Math.max(
              prev.caloriesBurned,
              Number.isFinite(data.analytics?.today?.caloriesBurned)
                ? (data.analytics!.today!.caloriesBurned as number)
                : 0
            ),
            caloriesConsumed: Math.max(
              prev.caloriesConsumed,
              Number.isFinite(data.analytics?.today?.caloriesConsumed)
                ? (data.analytics!.today!.caloriesConsumed as number)
                : 0
            ),
            workoutCompleted:
              (data.analytics?.today?.workoutCompleted ?? prev.workoutCompleted) || prev.workoutCompleted,
            totalWorkouts: Math.max(
              prev.totalWorkouts,
              (data.analytics?.monthly?.totalWorkouts as number) || 0
            ),
          }));
        }
      } catch (e) {
        console.warn("Analytics fetch failed, showing defaults.", e);
      } finally {
        if (!cancelled) setLoadingAnalytics(false);
      }
    };
    fetchAnalytics();
    return () => {
      cancelled = true;
    };
  }, [refreshCounter]);

  const handleProgressUpdated = (payload?: { caloriesBurned?: number; caloriesConsumed?: number; workoutCompleted?: boolean }) => {
    // Bump counter to trigger analytics & charts refresh (when token exists)
    setRefreshCounter((c) => c + 1);
    if (payload) {
      // Optimistically update analytics.today so UI reflects immediately
      setAnalytics((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          today: {
            ...prev.today,
            caloriesBurned: payload.caloriesBurned ?? prev.today.caloriesBurned,
            caloriesConsumed: payload.caloriesConsumed ?? prev.today.caloriesConsumed,
            workoutCompleted: payload.workoutCompleted ?? prev.today.workoutCompleted,
          },
        };
      });
      // Also update local fallback stats so UI updates in demo mode
      setLocalStats((prev) => ({
        caloriesBurned: payload.caloriesBurned ?? prev.caloriesBurned,
        caloriesConsumed: payload.caloriesConsumed ?? prev.caloriesConsumed,
        workoutCompleted: payload.workoutCompleted ?? prev.workoutCompleted,
        totalWorkouts: payload.workoutCompleted ? Math.max(prev.totalWorkouts, 1) : prev.totalWorkouts,
      }));
    }
  };

  const handleLogout = async () => {
    try {
      // Attempt to clear server cookie
      await fetchWithAuth('/api/auth/logout', { method: 'GET' });
    } catch (e) {
      // ignore network/logout errors in client logout
      console.warn('Logout request failed, continuing client-side logout');
    }
    localStorage.removeItem("isAuthenticated");
    localStorage.removeItem("userData");
    localStorage.removeItem("userEmail");
    localStorage.removeItem("token");
    navigate("/login");
  };

  const handleUserUpdate = (updatedUser: UserData) => {
    setUserData(updatedUser);
    localStorage.setItem("userData", JSON.stringify(updatedUser));
  };

  const getGoalColor = (goal: string) => {
    switch (goal) {
      case "weight-loss": return "bg-destructive";
      case "muscle-gain": return "bg-success";
      case "maintenance": return "bg-warning";
      case "endurance": return "bg-info";
      case "strength": return "bg-primary";
      default: return "bg-secondary";
    }
  };

  // Prefer the higher of server analytics and local optimistic state so UI doesn't show 0 when local has new values
  const caloriesBurnedView = Math.max(analytics?.today.caloriesBurned ?? 0, localStats.caloriesBurned);
  const caloriesConsumedView = Math.max(analytics?.today.caloriesConsumed ?? 0, localStats.caloriesConsumed);
  
  // Calculate calorie deficit (consumed - burned)
  // Positive = surplus (eating more than burning), Negative = deficit (burning more than eating)
  const calorieDeficit = caloriesConsumedView - caloriesBurnedView;
  
  // Get recommended calorie range based on fitness goal
  // Positive deficit = surplus (eating more), Negative deficit = deficit (burning more)
  const getCalorieRangeForGoal = (goal: string) => {
    const normalizedGoal = goal?.toLowerCase().replace('_', '-') || '';
    switch (normalizedGoal) {
      case 'weight-loss':
      case 'weight loss':
        // Weight Loss: Burn 300-700 MORE than you eat (e.g., Eat 1400 → Burn 1700-2100)
        return { min: -700, max: -300, type: 'deficit', label: 'Weight Loss' };
      case 'maintenance':
      case 'maintain':
        // Maintenance: Burn equal to what you eat (difference 0-100 cal)
        return { min: -100, max: 100, type: 'balanced', label: 'Maintenance' };
      case 'muscle-gain':
      case 'muscle gain':
        // Muscle Gain: Eat 200-400 MORE than you burn (e.g., Eat 2200 → Burn 1800-2000)
        return { min: 200, max: 400, type: 'surplus', label: 'Muscle Gain' };
      case 'endurance':
      case 'stamina':
        // Endurance: Burn 500-1000 more but eat it back (flexible, can be -1000 to +500)
        return { min: -1000, max: 500, type: 'high-flexible', label: 'Endurance' };
      case 'strength':
      case 'strength training':
        // Strength: Small deficit or surplus (-100 to +200 cal)
        return { min: -100, max: 200, type: 'flexible', label: 'Strength' };
      default:
        return { min: -100, max: 100, type: 'balanced', label: 'General' };
    }
  };
  
  const calorieRange = getCalorieRangeForGoal(userData?.fitnessGoal || '');
  
  // Check if calories are outside healthy range (Warning level)
  const isOutsideHealthyRange = () => {
    if (calorieRange.type === 'deficit') {
      // Weight loss: should burn 300-700 more than consume (deficit -700 to -300)
      return calorieDeficit < calorieRange.min || calorieDeficit > calorieRange.max;
    } else if (calorieRange.type === 'surplus') {
      // Muscle gain: should consume 200-400 more than burn (deficit +200 to +400)
      return calorieDeficit < calorieRange.min || calorieDeficit > calorieRange.max;
    } else if (calorieRange.type === 'high-flexible') {
      // Endurance: flexible range -1000 to +500
      return calorieDeficit < calorieRange.min || calorieDeficit > calorieRange.max;
    } else {
      // Maintenance/Strength: should be within specified range
      return calorieDeficit < calorieRange.min || calorieDeficit > calorieRange.max;
    }
  };
  
  const isCritical = () => {
    // Critical = Dangerous eating pattern that contradicts goal
    if (calorieRange.type === 'deficit') {
      // Weight loss CRITICAL: Eating way too much (should be -300 to -700, but is positive/surplus)
      return calorieDeficit > 0; // Any surplus when trying to lose weight is critical
    } else if (calorieRange.type === 'surplus') {
      // Muscle gain CRITICAL: Not eating enough (should be +200 to +400, but is negative/deficit)
      return calorieDeficit < 0; // Any deficit when trying to gain muscle is critical
    } else if (calorieRange.type === 'high-flexible') {
      // Endurance CRITICAL: Way outside -1000 to +500 range
      return calorieDeficit < -1500 || calorieDeficit > 1000;
    } else if (calorieRange.type === 'flexible') {
      // Strength CRITICAL: Way outside -100 to +200 range
      return calorieDeficit < -400 || calorieDeficit > 500;
    } else {
      // Maintenance CRITICAL: Way outside -100 to +100 range
      return Math.abs(calorieDeficit) > 400;
    }
  };
  
  // Warning system with popup alerts - ONLY show popup for CRITICAL level
  useEffect(() => {
    if (!userData || caloriesBurnedView === 0 && caloriesConsumedView === 0) return; // Skip if no data
    
    const alertKey = `${caloriesBurnedView}-${caloriesConsumedView}-${userData.fitnessGoal}`;
    
    if (isCritical()) {
      // Only show popup if we haven't shown this exact alert already
      if (lastAlertShown !== alertKey) {
        const newCount = criticalCount + 1;
        setCriticalCount(newCount);
        setLastAlertShown(alertKey);
        
        // Show popup alert ONLY for critical level
        const targetRange = calorieRange.type === 'deficit' 
          ? `Burn ${Math.abs(calorieRange.min)}-${Math.abs(calorieRange.max)} MORE than you eat`
          : calorieRange.type === 'surplus'
          ? `Eat ${calorieRange.min}-${calorieRange.max} MORE than you burn`
          : `Keep deficit between ${calorieRange.min} and ${calorieRange.max} cal`;
        
        const currentStatus = calorieDeficit < 0 
          ? `Burning ${Math.abs(calorieDeficit)} cal MORE than eating (deficit)` 
          : `Eating ${calorieDeficit} cal MORE than burning (surplus)`;
        
        alert(`🛑 CRITICAL ALERT #${newCount}\n\n⚠️ DANGER! Your calorie balance contradicts your ${calorieRange.label} goal!\n\n📊 Current Status:\n${currentStatus}\n\n🎯 Target Range:\n${targetRange}\n\n🚨 You've exceeded critical thresholds ${newCount} time(s) today.\n\n⛔ STOP and adjust immediately!`);
      }
    } else if (isOutsideHealthyRange()) {
      // Count warnings but DON'T show popup - only show in banner
      if (lastAlertShown !== alertKey) {
        const newCount = warningCount + 1;
        setWarningCount(newCount);
        setLastAlertShown(alertKey);
        // No popup for warnings - user will see it in the banner
      }
    }
  }, [calorieDeficit, caloriesBurnedView, caloriesConsumedView, userData?.fitnessGoal, warningCount, criticalCount, lastAlertShown]);

  // Show loading state while userData is being fetched
  if (!userData) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-background via-secondary/10 to-accent/5 flex items-center justify-center">
        <div className="text-center">
          <Activity className="w-12 h-12 animate-spin text-primary mx-auto mb-4" />
          <p className="text-muted-foreground">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-secondary/10 to-accent/5">
      {/* Header */}
      <header className="border-b bg-card/50 backdrop-blur-sm sticky top-0 z-40">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-full gradient-primary">
                <Activity className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold">AI Fitness</h1>
                <p className="text-sm text-muted-foreground">Welcome back, {userData.name}!</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowChat(!showChat)}
              >
                <MessageCircle className="w-4 h-4 mr-2" />
                AI Coach
              </Button>
              <Button variant="outline" size="sm" onClick={handleLogout}>
                <LogOut className="w-4 h-4 mr-2" />
                Logout
              </Button>
            </div>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 py-6">
        {/* Calorie Balance Warning Banner */}
        {(isOutsideHealthyRange() || isCritical()) && caloriesBurnedView > 0 && (
          <div className={`mb-6 p-4 rounded-lg border ${
            isCritical()
              ? 'bg-destructive/10 border-destructive text-destructive'
              : 'bg-orange-50 border-orange-300 text-orange-800'
          }`}>
            <div className="flex items-start gap-3">
              <div className="mt-0.5">
                {isCritical() ? (
                  <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                  </svg>
                ) : (
                  <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                )}
              </div>
              <div className="flex-1">
                <div className="flex items-center justify-between mb-1">
                  <h3 className="font-semibold">
                    {isCritical() 
                      ? '🛑 Critical: Unhealthy Calorie Balance!' 
                      : '⚠️ Calorie Imbalance Warning'}
                  </h3>
                  {(isCritical() ? criticalCount : warningCount) > 0 && (
                    <span className={`text-xs font-semibold px-2 py-1 rounded ${
                      isCritical() 
                        ? 'bg-red-600 text-white' 
                        : 'bg-orange-600 text-white'
                    }`}>
                      {isCritical() ? `Critical #${criticalCount}` : `Warning #${warningCount}`}
                    </span>
                  )}
                </div>
                <div className="space-y-2">
                  <p className="text-sm">
                    <strong>Goal:</strong> {calorieRange.label} | 
                    <strong> Burned:</strong> <span className="text-red-600">{caloriesBurnedView} cal</span> | 
                    <strong> Consumed:</strong> <span className="text-amber-600">{caloriesConsumedView} cal</span>
                  </p>
                  <p className="text-sm">
                    <strong>Current Status:</strong> {calorieDeficit < 0 
                      ? <span className="text-blue-700 font-semibold">Burning {Math.abs(calorieDeficit)} cal MORE than eating (deficit)</span>
                      : <span className="text-orange-700 font-semibold">Eating {calorieDeficit} cal MORE than burning (surplus)</span>
                    }
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Quick Stats */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Calories Burned</p>
                  <p className="text-2xl font-bold text-destructive">{caloriesBurnedView}</p>
                </div>
                <Flame className="w-8 h-8 text-destructive" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Calories Consumed</p>
                  <p className="text-2xl font-bold text-warning">{caloriesConsumedView}</p>
                </div>
                <Apple className="w-8 h-8 text-warning" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Today's Workouts</p>
                  <p className="text-2xl font-bold text-success">{analytics ? (analytics.today.workoutCompleted ? 1 : 0) : (localStats.workoutCompleted ? 1 : 0)}</p>
                </div>
                <Dumbbell className="w-8 h-8 text-success" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Total Workouts</p>
                  <p className="text-2xl font-bold text-primary">{analytics?.monthly.totalWorkouts ?? localStats.totalWorkouts}</p>
                </div>
                <TrendingUp className="w-8 h-8 text-primary" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Main Content */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          {/* User Profile Card - Now using ProfileCard component */}
          <div className="lg:col-span-2">
            <ProfileCard user={userData} onUpdate={handleUserUpdate} />
          </div>

          <div className="space-y-6">
            {/* Weekly Progress */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Target className="w-5 h-5" />
                  Weekly Goal
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Progress</span>
                    <span className="font-medium">{analytics?.weekly.workoutsCompleted ?? 0}/{analytics?.weekly.weeklyGoal ?? 5} workouts</span>
                  </div>
                  <Progress value={analytics?.weekly.progressPercentage ?? 0} />
                  <p className="text-xs text-muted-foreground">
                    {(analytics?.weekly.weeklyGoal ?? 5) - (analytics?.weekly.workoutsCompleted ?? 0)} more workouts to reach your weekly goal!
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Calendar */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Calendar className="w-5 h-5" />
                  This Week
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-7 gap-2 text-center">
                  {(() => {
                    const today = new Date();
                    const weekStart = startOfWeek(today, { weekStartsOn: 0 }); // Sunday start
                    const dayLabels = ["S", "M", "T", "W", "T", "F", "S"];
                    const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
                    
                    // Get actual workout completion dates from localStorage history
                    // Mark green if ANY workout is completed on that day
                    const getWorkoutDates = () => {
                      try {
                        const userKey = JSON.parse(localStorage.getItem('userData') || '{}')?.id || 
                                       JSON.parse(localStorage.getItem('userData') || '{}')?.email || 'demo-user';
                        const history = JSON.parse(localStorage.getItem(`vigor:${userKey}:history`) || '{}');
                        const workoutDates = new Set<string>();
                        Object.entries(history).forEach(([day, rec]: [string, any]) => {
                          // Mark as completed if at least one exercise is completed
                          const exercisesCompleted = rec.workout?.exercisesCompleted || 0;
                          if (exercisesCompleted > 0) {
                            workoutDates.add(day);
                          }
                        });
                        return workoutDates;
                      } catch {
                        return new Set<string>();
                      }
                    };
                    
                    const workoutDates = getWorkoutDates();
                    
                    return (
                      <>
                        {dayLabels.map((label, i) => (
                          <div key={`label-${i}`} className="text-xs font-medium text-muted-foreground py-2">
                            {label}
                          </div>
                        ))}
                        {days.map((dayDate, i) => {
                          const isToday = isSameDay(dayDate, today);
                          const dateKey = format(dayDate, 'yyyy-MM-dd');
                          const isCompleted = workoutDates.has(dateKey);
                          return (
                            <div
                              key={`day-${i}`}
                              className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-medium mx-auto ${
                                isCompleted
                                  ? isToday
                                    ? "bg-green-500 text-white ring-2 ring-orange-500 ring-offset-2"
                                    : "bg-green-500 text-white"
                                  : isToday
                                  ? "bg-orange-500 text-white"
                                  : "bg-gray-200 text-gray-600"
                              }`}
                            >
                              {format(dayDate, "d")}
                            </div>
                          );
                        })}
                      </>
                    );
                  })()}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Charts and Activities */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          <CalorieChart
            caloriesBurned={caloriesBurnedView}
            caloriesConsumed={caloriesConsumedView}
            refreshKey={refreshCounter}
          />
          <WorkoutProgress totalWorkouts={analytics?.monthly.totalWorkouts ?? 0} refreshKey={refreshCounter} />
        </div>

        {/* Today's Activities */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <TodayWorkout
            fitnessGoal={userData.fitnessGoal || ''}
            accidentHistory={Array.isArray(userData.accidentHistory) ? userData.accidentHistory.map(a => a.type).join(', ') : (userData.accidentHistory || '')}
            onProgressUpdated={handleProgressUpdated}
          />
          <RecommendedDiet
            fitnessGoal={userData.fitnessGoal || ''}
            allergies={Array.isArray(userData.allergies) ? userData.allergies.map(a => a.allergen).join(', ') : (userData.allergies || '')}
            bodyWeight={userData.weight}
            onProgressUpdated={handleProgressUpdated}
          />
        </div>
      </div>

      {/* Chatbot */}
      {showChat && (
        <ChatBot
          userData={{
            name: userData.name,
            fitnessGoal: userData.fitnessGoal || 'maintenance',
            bmi: typeof userData.bmi === 'number' && isFinite(userData.bmi) ? userData.bmi.toFixed(2) : (userData.bmi?.toString() || 'N/A'),
            bmiCategory: userData.bmiCategory || 'Unknown',
            accidentHistory: Array.isArray(userData.accidentHistory) ? userData.accidentHistory.map(a => a.type).join(', ') : (userData.accidentHistory || ''),
            allergies: Array.isArray(userData.allergies) ? userData.allergies.map(a => a.allergen).join(', ') : (userData.allergies || ''),
          }}
          onClose={() => setShowChat(false)}
        />
      )}
    </div>
  );
};

export default Dashboard;
