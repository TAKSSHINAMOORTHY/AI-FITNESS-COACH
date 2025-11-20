import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { CheckCircle, Circle, Dumbbell, Clock, Target, X, Undo2 } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { loadSavedWorkoutToday, saveWorkoutToday, getTodayTotals, setWorkoutBaseToday } from "@/lib/localProgress";
import { fetchWithAuth } from "@/lib/auth";

interface TodayWorkoutProps {
  fitnessGoal: string;
  accidentHistory?: string;
  onProgressUpdated?: (payload?: { caloriesBurned?: number; workoutCompleted?: boolean }) => void;
}

interface Exercise {
  id: string;
  name: string;
  type: string;
  sets: number;
  reps: string;
  completed: boolean;
  skipped?: boolean;
  calories: number;
}

export const TodayWorkout = ({ fitnessGoal, accidentHistory, onProgressUpdated }: TodayWorkoutProps) => {
  // Normalize goal (accept underscores/synonyms) to our canonical keys
  const normalizeGoal = (g: string) => {
    const lower = (g || '').toLowerCase();
    const map: Record<string, string> = {
      'weight_loss': 'weight-loss',
      'weight loss': 'weight-loss',
      'fat loss': 'weight-loss',
      'fat-loss': 'weight-loss',
      'get lean': 'weight-loss',
      'muscle_gain': 'muscle-gain',
      'muscle gain': 'muscle-gain',
      'build muscle': 'muscle-gain',
      'lean bulk': 'muscle-gain',
      'gain weight': 'muscle-gain',
      'strength training': 'strength',
      'maintain': 'maintenance',
      'maintenance': 'maintenance',
      'stamina': 'endurance',
      'endurance': 'endurance',
      'mobility': 'flexibility',
      'yoga': 'flexibility',
      'stretch': 'flexibility',
      'stretching': 'flexibility',
      'flexibility': 'flexibility',
    };
    return map[lower] || lower;
  };
  const goal = normalizeGoal(fitnessGoal);

  // Helpers for per-user/day seed so refresh generates a new plan and persists across reloads
  const todayKey = () => new Date().toISOString().slice(0, 10);
  const getUserKey = () => {
    try {
      const raw = localStorage.getItem("userData");
      if (raw) {
        const u = JSON.parse(raw);
        return u?.id || u?.email || "demo-user";
      }
    } catch (e) {
      /* ignore */
    }
    return "demo-user";
  };
  const seedKey = () => `vigor:${getUserKey()}:workoutSeed:${todayKey()}`;
  const getOrCreateWorkoutSeed = () => {
    let seed = localStorage.getItem(seedKey());
    if (!seed) {
      seed = Math.random().toString(36).slice(2);
      localStorage.setItem(seedKey(), seed);
    }
    return seed;
  };
  const setNewWorkoutSeed = () => {
    const seed = Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem(seedKey(), seed);
    return seed;
  };

  // Deterministic PRNG based on a string seed
  const seedHash = (s: string) => {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };
  const mulberry32 = (a: number) => () => {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t ^= t + Math.imul(t ^ t >>> 7, 61 | t);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const shuffleWithSeed = <T,>(arr: T[], seed: string) => {
    const out = arr.slice();
    const rand = mulberry32(seedHash(seed));
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };

  // A signature that changes when plan context or seed changes
  const workoutSignature = useMemo(() => {
    const seed = getOrCreateWorkoutSeed();
    return `goal:${goal}|injury:${(accidentHistory || '').toLowerCase()}|seed:${seed}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goal, accidentHistory, todayKey()]);
  const getRecommendedWorkout = (seed?: string): Exercise[] => {
    // Expanded exercise pool for variety - pick 4 random exercises per session
    const exercisePools = {
      "weight-loss": [
        { name: "Jumping Jacks", type: "Cardio - Full Body", sets: 3, reps: "30 seconds", calories: 25 },
        { name: "Burpees", type: "Cardio - Full Body", sets: 3, reps: "10", calories: 40 },
        { name: "Mountain Climbers", type: "Cardio - Core", sets: 3, reps: "20", calories: 30 },
        { name: "High Knees", type: "Cardio - Legs", sets: 3, reps: "30 seconds", calories: 28 },
        { name: "Jump Squats", type: "Cardio - Legs", sets: 3, reps: "12", calories: 35 },
        { name: "Boxing Jabs", type: "Cardio - Arms", sets: 3, reps: "40 seconds", calories: 32 },
        { name: "Sprint Intervals", type: "Cardio - Full Body", sets: 4, reps: "20 seconds", calories: 45 },
        { name: "Plank Jacks", type: "Cardio - Core", sets: 3, reps: "15", calories: 22 },
        { name: "Lateral Shuffles", type: "Cardio - Legs", sets: 3, reps: "30 seconds", calories: 26 },
        { name: "Bicycle Crunches", type: "Core - Abs", sets: 3, reps: "20", calories: 18 },
      ],
      "muscle-gain": [
        { name: "Push-ups", type: "Chest - Triceps", sets: 4, reps: "12", calories: 20 },
        { name: "Squats", type: "Legs - Quads", sets: 4, reps: "15", calories: 35 },
        { name: "Pull-ups", type: "Back - Biceps", sets: 3, reps: "8", calories: 25 },
        { name: "Lunges", type: "Legs - Glutes", sets: 3, reps: "12 each leg", calories: 30 },
        { name: "Diamond Push-ups", type: "Chest - Triceps", sets: 3, reps: "10", calories: 22 },
        { name: "Bulgarian Split Squats", type: "Legs - Glutes", sets: 3, reps: "10 each leg", calories: 32 },
        { name: "Dips", type: "Chest - Triceps", sets: 3, reps: "12", calories: 24 },
        { name: "Step-ups", type: "Legs - Glutes", sets: 3, reps: "15 each leg", calories: 28 },
        { name: "Pike Push-ups", type: "Shoulders", sets: 3, reps: "10", calories: 20 },
        { name: "Calf Raises", type: "Legs - Calves", sets: 4, reps: "20", calories: 15 },
      ],
      "maintenance": [
        { name: "Brisk Walk", type: "Cardio - Full Body", sets: 1, reps: "20 minutes", calories: 80 },
        { name: "Yoga Flow", type: "Flexibility - Full Body", sets: 1, reps: "15 minutes", calories: 45 },
        { name: "Bodyweight Squats", type: "Legs - Quads", sets: 2, reps: "15", calories: 25 },
        { name: "Wall Push-ups", type: "Chest - Shoulders", sets: 2, reps: "10", calories: 15 },
        { name: "Standing Stretches", type: "Flexibility - Full Body", sets: 1, reps: "10 minutes", calories: 20 },
        { name: "Light Jogging", type: "Cardio - Legs", sets: 1, reps: "15 minutes", calories: 70 },
        { name: "Tai Chi Movements", type: "Balance - Full Body", sets: 1, reps: "12 minutes", calories: 35 },
        { name: "Arm Circles", type: "Shoulders - Flexibility", sets: 2, reps: "20 each direction", calories: 12 },
      ],
      "endurance": [
        { name: "Running", type: "Cardio - Legs", sets: 1, reps: "25 minutes", calories: 200 },
        { name: "Cycling", type: "Cardio - Legs", sets: 1, reps: "20 minutes", calories: 150 },
        { name: "Jump Rope", type: "Cardio - Full Body", sets: 3, reps: "2 minutes", calories: 60 },
        { name: "Stair Climbing", type: "Cardio - Legs", sets: 3, reps: "5 minutes", calories: 45 },
        { name: "Rowing Machine", type: "Cardio - Full Body", sets: 1, reps: "20 minutes", calories: 180 },
        { name: "Swimming", type: "Cardio - Full Body", sets: 1, reps: "30 minutes", calories: 250 },
        { name: "Elliptical", type: "Cardio - Legs", sets: 1, reps: "25 minutes", calories: 160 },
        { name: "Burpee Sprints", type: "Cardio - Full Body", sets: 4, reps: "10", calories: 55 },
      ],
      "strength": [
        { name: "Deadlifts", type: "Back - Legs - Glutes", sets: 4, reps: "8", calories: 50 },
        { name: "Bench Press", type: "Chest - Triceps", sets: 4, reps: "10", calories: 40 },
        { name: "Squats", type: "Legs - Quads - Glutes", sets: 4, reps: "12", calories: 45 },
        { name: "Overhead Press", type: "Shoulders - Triceps", sets: 3, reps: "8", calories: 30 },
        { name: "Barbell Rows", type: "Back - Biceps", sets: 4, reps: "10", calories: 38 },
        { name: "Romanian Deadlifts", type: "Hamstrings - Glutes", sets: 3, reps: "12", calories: 42 },
        { name: "Incline Press", type: "Chest - Shoulders", sets: 3, reps: "10", calories: 35 },
        { name: "Lateral Raises", type: "Shoulders", sets: 3, reps: "15", calories: 20 },
        { name: "Hammer Curls", type: "Biceps", sets: 3, reps: "12", calories: 18 },
        { name: "Tricep Extensions", type: "Triceps", sets: 3, reps: "12", calories: 18 },
      ],
      "flexibility": [
        { name: "Cat-Cow Stretch", type: "Flexibility - Back", sets: 2, reps: "10 cycles", calories: 10 },
        { name: "Child's Pose", type: "Flexibility - Back - Hips", sets: 2, reps: "60 seconds", calories: 8 },
        { name: "Hamstring Stretch", type: "Flexibility - Legs", sets: 2, reps: "30 seconds each leg", calories: 12 },
        { name: "Hip Flexor Stretch", type: "Flexibility - Hips", sets: 2, reps: "30 seconds each side", calories: 12 },
        { name: "Shoulder Rolls", type: "Flexibility - Shoulders", sets: 2, reps: "15 each direction", calories: 8 },
        { name: "Spinal Twist", type: "Flexibility - Back", sets: 2, reps: "30 seconds each side", calories: 10 },
        { name: "Quad Stretch", type: "Flexibility - Legs", sets: 2, reps: "30 seconds each leg", calories: 10 },
        { name: "Pigeon Pose", type: "Flexibility - Hips", sets: 2, reps: "45 seconds each side", calories: 12 },
      ],
    };

    // Get recently used exercises to avoid repetition
    const getRecentExercises = (): string[] => {
      try {
        const userKey = getUserKey();
        const key = `vigor:${userKey}:recentExercises`;
        const stored = localStorage.getItem(key);
        return stored ? JSON.parse(stored) : [];
      } catch {
        return [];
      }
    };

    const saveRecentExercises = (exerciseNames: string[]) => {
      try {
        const userKey = getUserKey();
        const key = `vigor:${userKey}:recentExercises`;
        localStorage.setItem(key, JSON.stringify(exerciseNames));
      } catch (e) {
        console.error('Failed to save recent exercises:', e);
      }
    };

    // Get pool of exercises for this goal
    let pool = exercisePools[goal as keyof typeof exercisePools] || exercisePools.maintenance;
    const recentExercises = getRecentExercises();

    // Filter out recently used exercises
    let availableExercises = pool.filter(ex => !recentExercises.includes(ex.name));
    
    // If less than 4 available (all were recent), reset and use full pool
    if (availableExercises.length < 4) {
      availableExercises = [...pool];
    }

    // Apply injury modifications
    if (accidentHistory?.toLowerCase().includes("knee")) {
      availableExercises = availableExercises.filter(ex => 
        !["squat", "lunge", "jump"].some(avoid => ex.name.toLowerCase().includes(avoid))
      );
      // Add safe alternatives if needed
      if (availableExercises.length < 4) {
        availableExercises.push(
          { name: "Seated Leg Extensions", type: "Legs - Quads", sets: 3, reps: "12", calories: 20 },
          { name: "Leg Curls", type: "Legs - Hamstrings", sets: 3, reps: "12", calories: 22 }
        );
      }
    }

    if (accidentHistory?.toLowerCase().includes("back")) {
      availableExercises = availableExercises.filter(ex => 
        !["deadlift", "overhead press", "row"].some(avoid => ex.name.toLowerCase().includes(avoid))
      );
      // Add safe alternatives if needed
      if (availableExercises.length < 4) {
        availableExercises.push(
          { name: "Chest Press", type: "Chest - Triceps", sets: 3, reps: "10", calories: 25 },
          { name: "Lateral Raises", type: "Shoulders", sets: 3, reps: "15", calories: 18 }
        );
      }
    }

    // Use seed-based shuffling for deterministic selection
    const usedSeed = seed || getOrCreateWorkoutSeed();
    const shuffled = shuffleWithSeed([...availableExercises], usedSeed);
    
    // Select first 4 exercises
    const selectedExercises = shuffled.slice(0, 4);
    
    // Save these exercise names as recent to avoid repetition
    saveRecentExercises(selectedExercises.map(ex => ex.name));

    // Convert to Exercise objects with IDs and completed status
    return selectedExercises.map((ex, idx) => ({
      id: String(idx + 1),
      name: ex.name,
      type: ex.type,
      sets: ex.sets,
      reps: ex.reps,
      completed: false,
      calories: ex.calories
    }));
  };

  const [exercises, setExercises] = useState<Exercise[]>(getRecommendedWorkout());

  // Helper to generate and persist a new plan for today
  // If `force` is false, require the current workout to be fully completed first
  const generateNewPlan = (force: boolean = false) => {
    const allDone = exercises.length > 0 && exercises.every(ex => ex.completed);
    if (!force && !allDone) {
      toast({
        title: "Finish your current workout",
        description: "Complete all exercises to unlock the next workout set.",
        // mildly warning styled via default toast styles
      });
      return;
    }
    // Snapshot current totals so the new plan's calories add on top
  const before = getTodayTotals();
  // Set the base to today's current burned total so the new plan's calories add on top
  setWorkoutBaseToday(before.caloriesBurned || 0);
    const newSeed = setNewWorkoutSeed();
    const nextPlan = getRecommendedWorkout(newSeed).map(ex => ({ ...ex, completed: false }));
    setExercises(nextPlan);
    // persist plan for today and notify parent that totals reset
    const totals = saveWorkoutToday(nextPlan, `goal:${goal}|injury:${(accidentHistory || '').toLowerCase()}|seed:${newSeed}`);
    // totals.caloriesBurned is cumulative including previous sets
    if (onProgressUpdated) onProgressUpdated({ caloriesBurned: totals.caloriesBurned, workoutCompleted: false });
    toast({ title: "New workout plan ready", description: "We've generated a fresh set of exercises for today." });
  };

  // On mount, try restoring today's saved workout state if signature matches
  useEffect(() => {
    const saved = loadSavedWorkoutToday<Exercise>(workoutSignature);
    if (saved && Array.isArray(saved.exercises) && saved.exercises.length) {
      setExercises(saved.exercises);
    }
    // Also notify parent for initial totals in demo mode
    const completedCountNow = (saved?.exercises || exercises).filter(ex => ex.completed).length;
    const totalCaloriesNow = (saved?.exercises || exercises).filter(ex => ex.completed).reduce((s, ex) => s + ex.calories, 0);
    if (onProgressUpdated) onProgressUpdated({ caloriesBurned: totalCaloriesNow, workoutCompleted: completedCountNow > 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const skipExercise = (id: string) => {
    setExercises(prev => {
      const next = prev.map(ex => ex.id === id ? { ...ex, skipped: true, completed: false } : ex);
      const exercise = next.find(ex => ex.id === id);
      if (exercise) {
        toast({
          title: "Exercise Skipped",
          description: `${exercise.name} was skipped. No calories counted.`,
          variant: "default",
        });
      }
      // Persist locally - skipped exercises don't count toward calories
      const localTotals = saveWorkoutToday(next, workoutSignature);

      // Post updated workout totals to backend if token exists
      const token = localStorage.getItem("token");
      if (token) {
        const completedCountNow = localTotals.exercisesCompleted;
        const totalCaloriesNow = localTotals.caloriesBurned;
        fetchWithAuth("/api/progress/workout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            duration: 35,
            caloriesBurned: totalCaloriesNow,
            exercisesCompleted: completedCountNow,
            totalExercises: next.length,
            difficulty: "moderate",
            rating: 5,
            notes: "Exercise skipped"
          }),
        }).then(() => {
          if (onProgressUpdated) onProgressUpdated({
            caloriesBurned: totalCaloriesNow,
            workoutCompleted: completedCountNow > 0,
          });
        }).catch(() => {
          if (onProgressUpdated) onProgressUpdated({ caloriesBurned: localTotals.caloriesBurned, workoutCompleted: localTotals.exercisesCompleted > 0 });
        });
      } else {
        if (onProgressUpdated) onProgressUpdated({ caloriesBurned: localTotals.caloriesBurned, workoutCompleted: localTotals.exercisesCompleted > 0 });
      }
      return next;
    });
  };

  const undoSkip = (id: string) => {
    setExercises(prev => {
      const next = prev.map(ex => ex.id === id ? { ...ex, skipped: false } : ex);
      const exercise = next.find(ex => ex.id === id);
      if (exercise) {
        toast({
          title: "Skip Undone",
          description: `${exercise.name} is back in your workout!`,
          variant: "default",
        });
      }
      // Persist locally
      const localTotals = saveWorkoutToday(next, workoutSignature);

      // Post updated workout totals to backend if token exists
      const token = localStorage.getItem("token");
      if (token) {
        const completedCountNow = localTotals.exercisesCompleted;
        const totalCaloriesNow = localTotals.caloriesBurned;
        fetchWithAuth("/api/progress/workout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            duration: 35,
            caloriesBurned: totalCaloriesNow,
            exercisesCompleted: completedCountNow,
            totalExercises: next.length,
            difficulty: "moderate",
            rating: 5,
            notes: "Skip undone"
          }),
        }).then(() => {
          if (onProgressUpdated) onProgressUpdated({
            caloriesBurned: totalCaloriesNow,
            workoutCompleted: completedCountNow > 0,
          });
        }).catch(() => {
          if (onProgressUpdated) onProgressUpdated({ caloriesBurned: localTotals.caloriesBurned, workoutCompleted: localTotals.exercisesCompleted > 0 });
        });
      } else {
        if (onProgressUpdated) onProgressUpdated({ caloriesBurned: localTotals.caloriesBurned, workoutCompleted: localTotals.exercisesCompleted > 0 });
      }
      return next;
    });
  };

  const toggleExercise = (id: string) => {
    setExercises(prev => {
  const next = prev.map(ex => ex.id === id ? { ...ex, completed: !ex.completed, skipped: false } : ex);
      // Toast for completion
  const justCompleted = next.find(ex => ex.id === id)?.completed;
      if (justCompleted) {
        const exercise = next.find(ex => ex.id === id);
        if (exercise) {
          toast({
            title: "Great job! 💪",
            description: `You completed ${exercise.name} and burned ${exercise.calories} calories!`,
          });
        }
      }
      // Persist locally for demo/offline and compute totals
  const localTotals = saveWorkoutToday(next, workoutSignature);

      // Post updated workout totals to backend if token exists
  const token = localStorage.getItem("token");
  if (token) {
  const completedCountNow = localTotals.exercisesCompleted;
  const totalCaloriesNow = localTotals.caloriesBurned;
        fetchWithAuth("/api/progress/workout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            duration: 35,
            caloriesBurned: totalCaloriesNow,
            exercisesCompleted: completedCountNow,
            totalExercises: next.length,
            difficulty: "moderate",
            rating: 5,
            notes: "Logged via exercise toggle"
          }),
        }).then(() => {
          if (onProgressUpdated) onProgressUpdated({
            caloriesBurned: totalCaloriesNow,
            workoutCompleted: completedCountNow > 0,
          });
        }).catch(() => {
          // In demo mode still update parent using local totals
          if (onProgressUpdated) onProgressUpdated({ caloriesBurned: localTotals.caloriesBurned, workoutCompleted: localTotals.exercisesCompleted > 0 });
        });
      } else {
        // No backend, still notify parent
        if (onProgressUpdated) onProgressUpdated({ caloriesBurned: localTotals.caloriesBurned, workoutCompleted: localTotals.exercisesCompleted > 0 });
      }
      return next;
    });
  };

  const completedCount = exercises.filter(ex => ex.completed).length;
  const totalCalories = exercises.filter(ex => ex.completed).reduce((sum, ex) => sum + ex.calories, 0);
  const progressPercentage = (completedCount / exercises.length) * 100;

  // Calculate estimated time based on workout type
  const getEstimatedTime = () => {
    const hasCardio = exercises.some(ex => ex.type.toLowerCase().includes('cardio'));
    const hasStrength = exercises.some(ex => ex.type.toLowerCase().includes('chest') || 
                                            ex.type.toLowerCase().includes('back') ||
                                            ex.type.toLowerCase().includes('legs') ||
                                            ex.type.toLowerCase().includes('biceps') ||
                                            ex.type.toLowerCase().includes('triceps'));
    const hasFlexibility = exercises.some(ex => ex.type.toLowerCase().includes('flexibility'));
    
    if (hasCardio && exercises.length >= 4) return '45-60 min';
    if (hasStrength && exercises.length >= 4) return '50-65 min';
    if (hasFlexibility) return '20-30 min';
    if (goal === 'endurance') return '50-70 min';
    if (goal === 'strength') return '55-70 min';
    if (goal === 'weight-loss') return '35-45 min';
    if (goal === 'muscle-gain') return '45-60 min';
    return '30-45 min';
  };

  // Get primary workout focus
  const getWorkoutFocus = () => {
    const types = exercises.map(ex => ex.type.toLowerCase());
    if (types.some(t => t.includes('chest'))) return 'Chest & Triceps';
    if (types.some(t => t.includes('back')) && types.some(t => t.includes('biceps'))) return 'Back & Biceps';
    if (types.some(t => t.includes('legs') || t.includes('quads') || t.includes('glutes'))) return 'Leg Day';
    if (types.some(t => t.includes('shoulders'))) return 'Shoulders';
    if (types.some(t => t.includes('core') || t.includes('abs'))) return 'Core & Abs';
    if (types.some(t => t.includes('cardio'))) return 'Cardio';
    if (types.some(t => t.includes('flexibility'))) return 'Flexibility';
    return 'Full Body';
  };

  const getTypeColor = (type: string) => {
    switch (type.toLowerCase()) {
      case "cardio": return "bg-destructive text-destructive-foreground";
      case "strength": return "bg-success text-success-foreground";
      case "flexibility": return "bg-info text-info-foreground";
      case "full body": return "bg-primary text-primary-foreground";
      case "upper body": return "bg-warning text-warning-foreground";
      case "lower body": return "bg-accent text-accent-foreground";
      case "core": return "bg-secondary text-secondary-foreground";
      default: return "bg-muted text-muted-foreground";
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Dumbbell className="w-5 h-5 text-primary" />
            Today's Workout
          </CardTitle>
          <Button
            variant="default"
            size="sm"
            onClick={() => generateNewPlan(false)}
            className="gap-2 ml-2"
            title={exercises.every(ex => ex.completed) && exercises.length > 0 ? "Generate another set of exercises for today" : "Complete all exercises to enable Next"}
            disabled={!(exercises.length > 0 && exercises.every(ex => ex.completed))}
          >
            Next
          </Button>
        </div>
        <div className="flex items-center gap-4 text-sm text-muted-foreground mt-2">
          <div className="flex items-center gap-1">
            <Target className="w-4 h-4" />
            {getWorkoutFocus()}
          </div>
          <div className="flex items-center gap-1">
            <Clock className="w-4 h-4" />
            Est. {getEstimatedTime()}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-6">
          {/* Progress Overview */}
          <div className="p-4 bg-secondary/50 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium">Progress</span>
              <span className="text-sm text-muted-foreground">
                {completedCount}/{exercises.length} exercises
              </span>
            </div>
            <Progress value={progressPercentage} className="mb-2" />
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Calories burned: {totalCalories}</span>
              <span className="text-primary font-medium">{Math.round(progressPercentage)}% complete</span>
            </div>
          </div>

          {/* Exercise List */}
          <div className="space-y-3">
            {exercises.map((exercise) => (
              <div
                key={exercise.id}
                className={`p-4 border rounded-lg transition-all duration-200 ${
                  exercise.completed
                    ? 'bg-success/10 border-success'
                    : exercise.skipped
                    ? 'bg-muted/50 border-muted opacity-60'
                    : 'hover:bg-secondary/50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => toggleExercise(exercise.id)}
                    className="p-0 h-auto"
                    disabled={exercise.skipped}
                  >
                    {exercise.completed ? (
                      <CheckCircle className="w-5 h-5 text-success" />
                    ) : (
                      <Circle className="w-5 h-5 text-muted-foreground" />
                    )}
                  </Button>

                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <h4 className={`font-medium ${
                        exercise.completed ? 'line-through text-muted-foreground' : 
                        exercise.skipped ? 'line-through text-muted-foreground/60' : ''
                      }`}>
                        {exercise.name}
                        {exercise.skipped && <span className="ml-2 text-xs">(Skipped)</span>}
                      </h4>
                      <Badge variant="outline" className={getTypeColor(exercise.type)}>
                        {exercise.type}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-4 text-sm text-muted-foreground">
                      <span>{exercise.sets} sets × {exercise.reps}</span>
                      <span className={exercise.skipped ? 'line-through' : ''}>~{exercise.calories} cal</span>
                    </div>
                  </div>

                  {!exercise.completed && !exercise.skipped && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => skipExercise(exercise.id)}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      Skip
                    </Button>
                  )}
                  {exercise.skipped && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => undoSkip(exercise.id)}
                      className="gap-1"
                    >
                      <X className="w-3 h-3" />
                      Undo
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Recommendations */}
          {accidentHistory && (
            <div className="p-4 bg-warning/10 rounded-lg border border-warning/20">
              <h4 className="font-medium text-warning-foreground mb-2">⚠️ Personalized Modifications</h4>
              <p className="text-sm text-muted-foreground">
                Your workout has been modified based on your injury history. Always listen to your body and stop if you feel any pain.
              </p>
            </div>
          )}

          <div className="flex gap-2">
            <Button
              className="flex-1"
              onClick={() => {
                const remaining = exercises.filter(ex => !ex.completed);
                const markAll = remaining.length > 0;
                if (markAll) {
                  setExercises(prev => prev.map(ex => ({ ...ex, completed: true })));
                }
                // Persist locally and compute totals after mark all
                const after = markAll ? exercises.map(ex => ({ ...ex, completed: true })) : exercises;
                const localTotals = saveWorkoutToday(after, workoutSignature);
                // Log workout to backend
                const token = localStorage.getItem("token");
                if (token) {
                  fetchWithAuth("/api/progress/workout", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      duration: 35,
                      caloriesBurned: localTotals.caloriesBurned,
                      exercisesCompleted: localTotals.exercisesCompleted,
                      totalExercises: localTotals.totalExercises,
                      difficulty: "moderate",
                      rating: 5,
                      notes: "Logged via dashboard quick-complete"
                    }),
                  }).then(() => {
                    if (onProgressUpdated) onProgressUpdated({ caloriesBurned: localTotals.caloriesBurned, workoutCompleted: localTotals.exercisesCompleted > 0 });
                  }).catch(() => {
                    // demo mode
                    if (onProgressUpdated) onProgressUpdated({ caloriesBurned: localTotals.caloriesBurned, workoutCompleted: localTotals.exercisesCompleted > 0 });
                  });
                } else {
                  if (onProgressUpdated) onProgressUpdated({ caloriesBurned: localTotals.caloriesBurned, workoutCompleted: localTotals.exercisesCompleted > 0 });
                }
                toast({
                  title: remaining.length === 0 ? "Workout Complete! 🎉" : "All exercises marked complete!",
                  description: remaining.length === 0
                    ? `Amazing work! You burned ${localTotals.caloriesBurned} calories today.`
                    : `Great job finishing your workout!`,
                });
              }}
              disabled={completedCount === exercises.length}
            >
              {completedCount === exercises.length ? "Workout Complete!" : "Mark All Complete"}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
