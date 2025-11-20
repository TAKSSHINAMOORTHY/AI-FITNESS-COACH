import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { CheckCircle, Circle, Utensils, Clock, Apple } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { loadSavedMealsToday, saveMealsToday } from "@/lib/localProgress";
import { fetchWithAuth } from "@/lib/auth";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface RecommendedDietProps {
  fitnessGoal: string;
  allergies?: string;
  bodyWeight?: number; // in kg
  onProgressUpdated?: (payload?: { caloriesConsumed?: number }) => void;
}

interface Meal {
  id: string;
  name: string;
  type: string;
  time: string;
  calories: number;
  protein: number;
  carbs: number;
  fats: number;
  consumed: boolean;
  description: string;
  ingredients: string[];
  substitutions?: string[];
  wasModified?: boolean;
}

export const RecommendedDiet = ({ fitnessGoal, allergies, bodyWeight, onProgressUpdated }: RecommendedDietProps) => {
  // Normalize goal to match keys
  const normalizeGoal = (g: string) => {
    const lower = (g || '').toLowerCase();
    const map: Record<string, string> = {
      'weight_loss': 'weight-loss',
      'weight loss': 'weight-loss',
      'muscle_gain': 'muscle-gain',
      'muscle gain': 'muscle-gain',
      'stamina': 'endurance',
      'endurance': 'endurance',
      'strength training': 'strength',
      'strength': 'strength',
      'maintain': 'maintenance',
      'maintenance': 'maintenance',
      'flexibility': 'flexibility',
    };
    return map[lower] || lower;
  };
  const goal = normalizeGoal(fitnessGoal);
  
  // Calculate protein requirements based on body weight and fitness goal
  const getProteinRequirements = () => {
    const weight = bodyWeight || 70; // Default 70kg if not provided
    const ranges: Record<string, { min: number; max: number }> = {
      'weight-loss': { min: 1.6, max: 2.2 },
      'muscle-gain': { min: 1.8, max: 2.4 },
      'maintenance': { min: 1.2, max: 1.8 },
      'endurance': { min: 1.2, max: 1.6 },
      'strength': { min: 1.6, max: 2.2 },
      'flexibility': { min: 1.0, max: 1.3 },
    };
    const range = ranges[goal] || ranges['maintenance'];
    const avgMultiplier = (range.min + range.max) / 2;
    return {
      daily: Math.round(weight * avgMultiplier),
      breakfast: Math.round(weight * avgMultiplier * 0.40), // 40% at breakfast (high)
      lunch: Math.round(weight * avgMultiplier * 0.35), // 35% at lunch (moderate)
      dinner: Math.round(weight * avgMultiplier * 0.20), // 20% at dinner (low)
      snack: Math.round(weight * avgMultiplier * 0.05), // 5% at snack
    };
  };
  
  const proteinTargets = getProteinRequirements();
  
  const dietSignature = useMemo(() => {
    // Added version to force refresh when meal structure changes
    return `goal:${goal}|allergies:${(allergies || '').toLowerCase()}|weight:${bodyWeight || 70}|v4`;
  }, [goal, allergies, bodyWeight]);
  const getRecommendedMeals = (): Meal[] => {
    // Allergen synonyms and canonicalization
    const allergenMap: Record<string, string[]> = {
      peanuts: [
        "peanut",
        "peanuts",
        "groundnut",
        "ground nut",
        "ground-nut",
        "moongfali",
        "singdana",
        "shengdana",
      ],
      "tree-nuts": [
        "tree nut",
        "tree nuts",
        "almond",
        "almonds",
        "badam",
        "cashew",
        "cashews",
        "kaju",
        "walnut",
        "walnuts",
        "akhrot",
        "hazelnut",
        "hazelnuts",
        "filbert",
        "pistachio",
        "pistachios",
        "pista",
        "pecan",
        "pecans",
        "nut",
        "nuts"
      ],
      dairy: ["dairy", "milk", "cheese", "yogurt", "whey", "butter"],
      eggs: ["egg", "eggs"],
      gluten: ["gluten", "wheat", "barley", "rye", "pasta", "bread", "wrap"],
      soy: ["soy", "soya", "tofu", "soy milk"],
      sesame: ["sesame", "tahini", "hummus", "til"],
    };

    const toCanonicalAllergens = (input: string | undefined) => {
      const set = new Set<string>();
      if (!input) return set;
      const terms = input
        .toLowerCase()
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      for (const term of terms) {
        for (const [canonical, synonyms] of Object.entries(allergenMap)) {
          if (synonyms.some((s) => term.includes(s))) {
            set.add(canonical);
          }
        }
      }
      // If user wrote generic "nuts", include both peanuts and tree-nuts
      if (terms.some((t) => /\bnuts?\b/.test(t))) {
        set.add("peanuts");
        set.add("tree-nuts");
      }
      return set;
    };

    const allergensRequested = toCanonicalAllergens(allergies);

    const baseMeals = {
      "weight-loss": [
        {
          id: "1",
          name: "Protein Power Breakfast",
          type: "Breakfast",
          time: "8:00 AM",
          calories: 350,
          protein: proteinTargets.breakfast,
          carbs: 25,
          fats: 12,
          consumed: false,
          description: "Greek yogurt with protein powder, berries, chia seeds and almonds",
          ingredients: ["greek yogurt (150g)", "whey protein (30g)", "strawberries (50g)", "blueberries (50g)", "chia seeds (10g)", "almonds (20g)"]
        },
        {
          id: "2",
          name: "Grilled Chicken Quinoa Bowl",
          type: "Lunch",
          time: "1:00 PM",
          calories: 380,
          protein: proteinTargets.lunch,
          carbs: 38,
          fats: 12,
          consumed: false,
          description: "Grilled chicken with quinoa, mixed vegetables, and lemon dressing",
          ingredients: ["chicken breast (120g)", "quinoa (80g cooked)", "cucumber (50g)", "tomato (60g)", "bell pepper (50g)", "olive oil (10ml)", "lemon (1/2)"]
        },
        {
          id: "3",
          name: "Baked Fish & Vegetables",
          type: "Dinner",
          time: "7:00 PM",
          calories: 320,
          protein: proteinTargets.dinner,
          carbs: 22,
          fats: 15,
          consumed: false,
          description: "Baked white fish with steamed broccoli and sweet potato",
          ingredients: ["white fish (100g)", "broccoli (150g)", "sweet potato (100g)", "olive oil (10ml)", "garlic (5g)", "lemon (1/2)"]
        },
        {
          id: "4",
          name: "Apple with Almond Butter",
          type: "Snack",
          time: "3:30 PM",
          calories: 150,
          protein: proteinTargets.snack,
          carbs: 20,
          fats: 8,
          consumed: false,
          description: "Medium apple sliced with 1 tbsp natural almond butter",
          ingredients: ["apple (150g)", "almond butter (almonds) (15g)"]
        }
      ],
      "muscle-gain": [
        {
          id: "1",
          name: "High-Protein Breakfast Stack",
          type: "Breakfast",
          time: "8:00 AM",
          calories: 520,
          protein: proteinTargets.breakfast,
          carbs: 42,
          fats: 18,
          consumed: false,
          description: "Protein pancakes with eggs, Greek yogurt, and berries",
          ingredients: ["rolled oats (60g)", "whey protein powder (40g)", "eggs (3 large - 150g)", "greek yogurt (150g)", "berries (50g)"]
        },
        {
          id: "2",
          name: "Chicken Rice Bowl",
          type: "Lunch",
          time: "1:00 PM",
          calories: 550,
          protein: proteinTargets.lunch,
          carbs: 62,
          fats: 14,
          consumed: false,
          description: "Grilled chicken with brown rice, black beans, and avocado",
          ingredients: ["chicken breast (180g)", "brown rice (120g cooked)", "black beans (80g)", "avocado (50g)", "salsa (30g)"]
        },
        {
          id: "3",
          name: "Turkey & Vegetable Stir-fry",
          type: "Dinner",
          time: "7:00 PM",
          calories: 420,
          protein: proteinTargets.dinner,
          carbs: 35,
          fats: 18,
          consumed: false,
          description: "Lean ground turkey with mixed vegetables and quinoa",
          ingredients: ["ground turkey (150g)", "quinoa (80g cooked)", "cottage cheese (50g)", "zucchini (80g)", "bell pepper (60g)", "broccoli (80g)", "olive oil (10ml)"]
        },
        {
          id: "4",
          name: "Protein Smoothie",
          type: "Snack",
          time: "3:30 PM",
          calories: 300,
          protein: proteinTargets.snack,
          carbs: 30,
          fats: 8,
          consumed: false,
          description: "Whey protein, banana, oats, and peanut butter smoothie",
          ingredients: ["whey protein powder (35g)", "banana (120g)", "rolled oats (40g)", "peanut butter (15g)", "almond milk (200ml)"]
        }
      ],
      "maintenance": [
        {
          id: "1",
          name: "Protein Overnight Oats",
          type: "Breakfast",
          time: "8:00 AM",
          calories: 380,
          protein: proteinTargets.breakfast,
          carbs: 42,
          fats: 12,
          consumed: false,
          description: "Oats soaked with Greek yogurt, protein powder, chia seeds, and fresh fruits",
          ingredients: ["rolled oats (50g)", "greek yogurt (120g)", "whey protein (25g)", "chia seeds (10g)", "strawberries (40g)", "blueberries (40g)", "honey (10g)"]
        },
        {
          id: "2",
          name: "Chicken Mediterranean Wrap",
          type: "Lunch",
          time: "1:00 PM",
          calories: 420,
          protein: proteinTargets.lunch,
          carbs: 48,
          fats: 15,
          consumed: false,
          description: "Whole wheat wrap with grilled chicken, hummus, vegetables, and feta",
          ingredients: ["whole wheat wrap (60g)", "grilled chicken (100g)", "hummus (sesame) (40g)", "lettuce (30g)", "tomato (50g)", "cucumber (40g)", "feta cheese (dairy) (30g)"]
        },
        {
          id: "3",
          name: "Vegetable Stir-fry with Tofu",
          type: "Dinner",
          time: "7:00 PM",
          calories: 350,
          protein: proteinTargets.dinner,
          carbs: 38,
          fats: 14,
          consumed: false,
          description: "Tofu with mixed vegetables and brown rice",
          ingredients: ["tofu (soy) (120g)", "broccoli (100g)", "carrot (60g)", "bell pepper (60g)", "soy sauce (15ml)", "brown rice (100g cooked)"]
        },
        {
          id: "4",
          name: "Mixed Nuts",
          type: "Snack",
          time: "3:30 PM",
          calories: 200,
          protein: proteinTargets.snack,
          carbs: 8,
          fats: 16,
          consumed: false,
          description: "Small handful of mixed nuts and dried fruits",
          ingredients: ["almonds (10g)", "cashews (10g)", "walnuts (10g)", "hazelnuts (10g)", "raisins (20g)"]
        }
      ],
      "endurance": [
        {
          id: "1",
          name: "Protein Power Smoothie Bowl",
          type: "Breakfast",
          time: "8:00 AM",
          calories: 420,
          protein: proteinTargets.breakfast,
          carbs: 52,
          fats: 10,
          consumed: false,
          description: "Greek yogurt, protein powder, banana, oats, and berries bowl",
          ingredients: ["greek yogurt (150g)", "whey protein (dairy) (30g)", "banana (120g)", "rolled oats (50g)", "berries (60g)", "honey (15g)"]
        },
        {
          id: "2",
          name: "Chicken Pasta Primavera",
          type: "Lunch",
          time: "1:00 PM",
          calories: 480,
          protein: proteinTargets.lunch,
          carbs: 65,
          fats: 12,
          consumed: false,
          description: "Whole grain pasta with grilled chicken, seasonal vegetables",
          ingredients: ["whole grain pasta (120g cooked)", "grilled chicken (120g)", "zucchini (80g)", "cherry tomatoes (60g)", "olive oil (10ml)", "parmesan (dairy) (15g)"]
        },
        {
          id: "3",
          name: "Veggie Sweet Potato Bowl",
          type: "Dinner",
          time: "7:00 PM",
          calories: 340,
          protein: proteinTargets.dinner,
          carbs: 48,
          fats: 10,
          consumed: false,
          description: "Roasted sweet potato with chickpeas and green beans",
          ingredients: ["sweet potato (150g)", "chickpeas (80g)", "green beans (100g)", "olive oil (10ml)", "paprika (2g)", "tahini (15g)"]
        },
        {
          id: "4",
          name: "Energy Balls",
          type: "Snack",
          time: "3:30 PM",
          calories: 180,
          protein: proteinTargets.snack,
          carbs: 25,
          fats: 7,
          consumed: false,
          description: "Dates, oats, and nut butter energy balls",
          ingredients: ["dates (40g)", "rolled oats (30g)", "peanut butter (peanuts) (15g)"]
        }
      ],
      "strength": [
        {
          id: "1",
          name: "Mega Protein Breakfast",
          type: "Breakfast",
          time: "8:00 AM",
          calories: 500,
          protein: proteinTargets.breakfast,
          carbs: 35,
          fats: 20,
          consumed: false,
          description: "Scrambled eggs with cottage cheese, whole grain toast and avocado",
          ingredients: ["eggs (3 large - 150g)", "cottage cheese (dairy) (100g)", "whole grain bread (2 slices - 60g)", "avocado (50g)", "spinach (30g)"]
        },
        {
          id: "2",
          name: "Protein Power Bowl",
          type: "Lunch",
          time: "1:00 PM",
          calories: 480,
          protein: proteinTargets.lunch,
          carbs: 42,
          fats: 18,
          consumed: false,
          description: "Quinoa, grilled chicken, chickpeas, and tahini dressing",
          ingredients: ["quinoa (100g cooked)", "grilled chicken (130g)", "chickpeas (60g)", "tahini (sesame) (20g)", "spinach (50g)"]
        },
        {
          id: "3",
          name: "Salmon & Vegetables",
          type: "Dinner",
          time: "7:00 PM",
          calories: 420,
          protein: proteinTargets.dinner,
          carbs: 28,
          fats: 22,
          consumed: false,
          description: "Baked salmon with roasted vegetables and quinoa",
          ingredients: ["salmon (120g)", "asparagus (100g)", "mushrooms (80g)", "quinoa (80g cooked)", "olive oil (10ml)", "garlic (5g)"]
        },
        {
          id: "4",
          name: "Cottage Cheese Bowl",
          type: "Snack",
          time: "3:30 PM",
          calories: 220,
          protein: proteinTargets.snack,
          carbs: 15,
          fats: 8,
          consumed: false,
          description: "Low-fat cottage cheese with berries and nuts",
          ingredients: ["cottage cheese (dairy) (120g)", "strawberries (40g)", "blueberries (40g)", "walnuts (15g)"]
        }
      ]
    };

    let meals = baseMeals[goal as keyof typeof baseMeals] || baseMeals.maintenance;

    // Apply ingredient-level substitutions for allergens
    const applyReplace = (list: string[], targets: RegExp[], replacement: string, substitutions: string[]) => {
      const out: string[] = [];
      for (const ing of list) {
        if (targets.some((r) => r.test(ing))) {
          substitutions.push(`${ing} → ${replacement}`);
          out.push(replacement);
        } else {
          out.push(ing);
        }
      }
      return out;
    };

    const substituteForAllergens = (meal: Meal): Meal => {
  const substitutions: string[] = [];
  const modified: Meal = { ...meal, ingredients: [...meal.ingredients] };

      // Gluten substitutions
      if (allergensRequested.has("gluten")) {
        modified.ingredients = applyReplace(
          modified.ingredients,
          [/whole\s*grain\s*pasta/i, /pasta/i],
          "gluten-free pasta",
          substitutions
        );
        modified.ingredients = applyReplace(
          modified.ingredients,
          [/whole\s*wheat\s*wrap/i, /wrap/i, /bread/i, /wheat/i],
          "corn tortilla",
          substitutions
        );
        modified.ingredients = applyReplace(
          modified.ingredients,
          [/rolled\s*oats/i, /oats/i],
          "gluten-free oats",
          substitutions
        );
      }

      // Dairy substitutions (prefer oat milk if nuts also avoided)
      if (allergensRequested.has("dairy")) {
        const milkAlt = allergensRequested.has("tree-nuts") ? "oat milk" : "almond milk";
        modified.ingredients = applyReplace(
          modified.ingredients,
          [/milk/i],
          milkAlt,
          substitutions
        );
        modified.ingredients = applyReplace(
          modified.ingredients,
          [/cheese|feta|parmesan|cottage cheese|yogurt|whey/i],
          "plant-based alternative",
          substitutions
        );
        if (/yogurt/i.test(modified.name)) modified.name = modified.name.replace(/yogurt/i, "plant yogurt");
      }

      // Egg substitutions
      if (allergensRequested.has("eggs")) {
        modified.ingredients = applyReplace(modified.ingredients, [/egg|eggs/i], "tofu scramble", substitutions);
        modified.name = modified.name.replace(/egg/i, "tofu");
      }

      // Peanut vs Tree-nut substitutions
      const peanutRegexes = [/peanut/i, /peanut butter/i];
      const treeNutRegexes = [/almond/i, /almond butter/i, /cashew/i, /walnut/i, /hazelnut/i, /pistachio/i, /pecan/i];

      if (allergensRequested.has("peanuts")) {
        modified.ingredients = applyReplace(modified.ingredients, peanutRegexes, "sunflower seed butter (seeds)", substitutions);
        modified.name = modified.name.replace(/peanut/i, "sunflower seed");
      }
      if (allergensRequested.has("tree-nuts")) {
        modified.ingredients = applyReplace(modified.ingredients, treeNutRegexes, "pumpkin seeds (seeds)", substitutions);
        modified.name = modified.name.replace(/almond|cashew|walnut|hazelnut|pistachio|pecan|nuts/gi, "seeds");
      }

      // Update description roughly to mention substitutions
      if (allergensRequested.size > 0) {
        modified.description = `${meal.description} (modified for allergies)`;
      }
      modified.substitutions = substitutions;
      modified.wasModified = substitutions.length > 0;
      return modified;
    };

    meals = meals.map(substituteForAllergens);

    return meals;
  };

  const [meals, setMeals] = useState<Meal[]>(getRecommendedMeals());
  const [detailsMeal, setDetailsMeal] = useState<Meal | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);

  // Restore saved meals for today if signature matches, merging missing fields
  useEffect(() => {
    const saved = loadSavedMealsToday<Meal>(dietSignature);
    if (saved && Array.isArray(saved.meals) && saved.meals.length) {
      // Merge with current recommended to ensure new fields like ingredients exist
      const current = getRecommendedMeals();
      const merged = saved.meals.map((sm) => {
        const match = current.find((cm) => cm.id === sm.id) || current[0];
        return {
          ...match,
          ...sm,
          ingredients: Array.isArray((sm as Meal).ingredients) ? (sm as Meal).ingredients : match.ingredients,
          substitutions: Array.isArray((sm as Meal).substitutions) ? (sm as Meal).substitutions : match.substitutions,
          wasModified: typeof (sm as Meal).wasModified === 'boolean' ? (sm as Meal).wasModified : match.wasModified,
        } as Meal;
      });
      setMeals(merged);
    }
    const consumed = (saved?.meals || meals).filter(m => m.consumed);
    const caloriesNow = consumed.reduce((s, m) => s + m.calories, 0);
    if (onProgressUpdated) onProgressUpdated({ caloriesConsumed: caloriesNow });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleMeal = (id: string) => {
    setMeals(prev => {
      const next = prev.map(meal => meal.id === id ? { ...meal, consumed: !meal.consumed } : meal);
      const justConsumed = next.find(m => m.id === id)?.consumed;
      if (justConsumed) {
        const meal = next.find(m => m.id === id);
        if (meal) {
          toast({
            title: "Meal logged! 🍽️",
            description: `You consumed ${meal.name} (${meal.calories} calories)`,
          });
        }
      }
      // Persist locally and compute totals
      const localTotals = saveMealsToday(next, dietSignature);
      // Post updated nutrition totals to backend
      const token = localStorage.getItem("token");
      if (token) {
        const caloriesNow = next.filter(m => m.consumed).reduce((s, m) => s + m.calories, 0);
        const proteinNow = next.filter(m => m.consumed).reduce((s, m) => s + m.protein, 0);
        const carbsNow = next.filter(m => m.consumed).reduce((s, m) => s + m.carbs, 0);
        const fatsNow = next.filter(m => m.consumed).reduce((s, m) => s + m.fats, 0);
        fetchWithAuth("/api/progress/nutrition", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            caloriesConsumed: localTotals.caloriesConsumed,
            protein: localTotals.protein,
            carbs: localTotals.carbs,
            fats: localTotals.fats,
            fiber: 0,
            water: 0,
            mealsLogged: localTotals.mealsLogged,
            targetMet: true
          }),
        }).then(() => {
          if (onProgressUpdated) onProgressUpdated({ caloriesConsumed: localTotals.caloriesConsumed });
        }).catch(() => {
          // demo mode
          if (onProgressUpdated) onProgressUpdated({ caloriesConsumed: localTotals.caloriesConsumed });
        });
      } else {
        if (onProgressUpdated) onProgressUpdated({ caloriesConsumed: localTotals.caloriesConsumed });
      }
      return next;
    });
  };

  const consumedCount = meals.filter(meal => meal.consumed).length;
  const totalCalories = meals.filter(meal => meal.consumed).reduce((sum, meal) => sum + meal.calories, 0);
  const totalProtein = meals.filter(meal => meal.consumed).reduce((sum, meal) => sum + meal.protein, 0);
  const progressPercentage = (consumedCount / meals.length) * 100;

  const getMealTypeColor = (type: string) => {
    switch (type.toLowerCase()) {
      case "breakfast": return "bg-warning text-warning-foreground";
      case "lunch": return "bg-success text-success-foreground";
      case "dinner": return "bg-primary text-primary-foreground";
      case "snack": return "bg-accent text-accent-foreground";
      default: return "bg-muted text-muted-foreground";
    }
  };

  return (
    <>
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Utensils className="w-5 h-5 text-success" />
          Today's Diet Plan
        </CardTitle>
        <div className="flex items-center gap-4 text-sm text-muted-foreground">
          <div className="flex items-center gap-1">
            <Apple className="w-4 h-4" />
            Goal: {fitnessGoal.replace('-', ' ').toUpperCase()}
          </div>
          <div className="flex items-center gap-1">
            <Clock className="w-4 h-4" />
            Target: ~1600 cal
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-6">
          {/* Nutrition Overview */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="text-center p-3 bg-warning/10 rounded-lg">
              <p className="text-lg font-bold text-warning">{totalCalories}</p>
              <p className="text-xs text-muted-foreground">Calories</p>
            </div>
            <div className="text-center p-3 bg-success/10 rounded-lg">
              <p className="text-lg font-bold text-success">{totalProtein}g</p>
              <p className="text-xs text-muted-foreground">Protein</p>
            </div>
            <div className="text-center p-3 bg-info/10 rounded-lg">
              <p className="text-lg font-bold text-info">{consumedCount}/{meals.length}</p>
              <p className="text-xs text-muted-foreground">Meals</p>
            </div>
            <div className="text-center p-3 bg-primary/10 rounded-lg">
              <p className="text-lg font-bold text-primary">{Math.round(progressPercentage)}%</p>
              <p className="text-xs text-muted-foreground">Complete</p>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="p-4 bg-secondary/50 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium">Daily Progress</span>
              <span className="text-sm text-muted-foreground">
                {consumedCount}/{meals.length} meals
              </span>
            </div>
            <Progress value={progressPercentage} />
          </div>

          {/* Meal List */}
          <div className="space-y-3">
            {meals.map((meal) => (
              <div
                key={meal.id}
                className={`p-4 border rounded-lg transition-all duration-200 ${
                  meal.consumed
                    ? 'bg-success/10 border-success'
                    : 'hover:bg-secondary/50'
                }`}
              >
                <div className="flex items-start gap-3">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => toggleMeal(meal.id)}
                    className="p-0 h-auto mt-1"
                  >
                    {meal.consumed ? (
                      <CheckCircle className="w-5 h-5 text-success" />
                    ) : (
                      <Circle className="w-5 h-5 text-muted-foreground" />
                    )}
                  </Button>

                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <h4 className={`font-medium ${meal.consumed ? 'line-through text-muted-foreground' : ''}`}>
                        {meal.name}
                      </h4>
                      <Badge variant="outline" className={getMealTypeColor(meal.type)}>
                        {meal.type}
                      </Badge>
                      <span className="text-sm text-muted-foreground">{meal.time}</span>
                      <div className="ml-auto">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setDetailsMeal(meal);
                            setDetailsOpen(true);
                          }}
                        >
                          Details
                        </Button>
                      </div>
                    </div>

                    <p className="text-sm text-muted-foreground mb-3">{meal.description}</p>

                    <div className="flex items-center gap-4 text-xs">
                      <span className="bg-orange-100 text-orange-700 px-2 py-1 rounded font-medium">
                        {meal.calories} cal
                      </span>
                      <span className="bg-green-100 text-green-700 px-2 py-1 rounded font-medium">
                        {meal.protein}g protein
                      </span>
                      <span className="bg-blue-100 text-blue-700 px-2 py-1 rounded font-medium">
                        {meal.carbs}g carbs
                      </span>
                      <span className="bg-purple-100 text-purple-700 px-2 py-1 rounded font-medium">
                        {meal.fats}g fats
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Allergy Notice */}
          {allergies && (
            <div className="p-4 bg-destructive/10 rounded-lg border border-destructive/20">
              <h4 className="font-medium text-destructive-foreground mb-2">🚫 Allergy Modifications</h4>
              <p className="text-sm text-muted-foreground">
                Your meal plan has been modified to avoid: {allergies}. Always check ingredients before consuming.
              </p>
            </div>
          )}

          <Button
            className="w-full"
            onClick={() => {
              const remaining = meals.filter(meal => !meal.consumed);
              if (remaining.length === 0) {
                toast({
                  title: "Daily nutrition complete! 🎯",
                  description: `Perfect! You consumed ${totalCalories} calories and ${totalProtein}g protein today.`,
                });
              } else {
                const next = meals.map(meal => ({ ...meal, consumed: true }));
                setMeals(next);
                toast({
                  title: "All meals logged!",
                  description: "Great job following your nutrition plan!",
                });
              }
              // Persist locally and log nutrition to backend using the updated list
              const nextAll = meals.map(m => ({ ...m, consumed: true }));
              const localTotals = saveMealsToday(nextAll, dietSignature);
              // Update toast with accurate totals post-persist when marking all
              if (remaining.length === 0) {
                // do nothing, already logged exact values
              }
              const token = localStorage.getItem("token");
              if (token) {
                fetchWithAuth("/api/progress/nutrition", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    caloriesConsumed: localTotals.caloriesConsumed,
                    protein: localTotals.protein,
                    carbs: localTotals.carbs,
                    fats: localTotals.fats,
                    water: 0,
                    mealsLogged: localTotals.mealsLogged,
                    targetMet: true
                  }),
                }).then(() => {
                  if (onProgressUpdated) onProgressUpdated({ caloriesConsumed: localTotals.caloriesConsumed });
                }).catch(() => {
                  // demo mode
                  if (onProgressUpdated) onProgressUpdated({ caloriesConsumed: localTotals.caloriesConsumed });
                });
              } else {
                if (onProgressUpdated) onProgressUpdated({ caloriesConsumed: localTotals.caloriesConsumed });
              }
            }}
            disabled={consumedCount === meals.length}
          >
            {consumedCount === meals.length ? "Nutrition Goal Complete!" : "Log All Meals"}
          </Button>
        </div>
      </CardContent>
    </Card>

    {/* Details Dialog */}
    <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{detailsMeal?.name}</DialogTitle>
          <DialogDescription>
            {detailsMeal ? (
              <div className="mt-2 space-y-3">
                <div className="flex items-center gap-3 text-sm text-muted-foreground">
                  <Badge variant="outline" className={getMealTypeColor(detailsMeal.type)}>
                    {detailsMeal.type}
                  </Badge>
                  <span className="flex items-center gap-1">
                    <Clock className="w-4 h-4" /> {detailsMeal.time}
                  </span>
                </div>
                <p className="text-sm">{detailsMeal.description}</p>

                {/* Ingredients list */}
                <div>
                  <h5 className="text-sm font-medium mb-1">Ingredients</h5>
                  <div className="flex flex-wrap gap-2">
                    {detailsMeal.ingredients?.map((ing, idx) => (
                      <Badge key={idx} variant="secondary">{ing}</Badge>
                    ))}
                  </div>
                </div>

                {detailsMeal.wasModified && (
                  <div className="p-2 rounded-md bg-warning/10 border border-warning/20 text-xs">
                    Substitutions applied for your allergies:
                    <ul className="list-disc ml-5 mt-1">
                      {(detailsMeal.substitutions || []).map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="text-center p-3 bg-warning/10 rounded-lg">
                    <p className="text-lg font-bold text-warning">{detailsMeal.calories}</p>
                    <p className="text-xs text-muted-foreground">Calories</p>
                  </div>
                  <div className="text-center p-3 bg-success/10 rounded-lg">
                    <p className="text-lg font-bold text-success">{detailsMeal.protein}g</p>
                    <p className="text-xs text-muted-foreground">Protein</p>
                  </div>
                  <div className="text-center p-3 bg-info/10 rounded-lg">
                    <p className="text-lg font-bold text-info">{detailsMeal.carbs}g</p>
                    <p className="text-xs text-muted-foreground">Carbs</p>
                  </div>
                  <div className="text-center p-3 bg-accent/10 rounded-lg">
                    <p className="text-lg font-bold text-accent-foreground">{detailsMeal.fats}g</p>
                    <p className="text-xs text-muted-foreground">Fats</p>
                  </div>
                </div>

                {/* Detected allergens */}
                <div>
                  <h5 className="text-sm font-medium mb-1">Contains</h5>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {(() => {
                      const badges: string[] = [];
                      const ings = (detailsMeal.ingredients || []).join(" ").toLowerCase();
                      // Nuts: list specific when present
                      const nutNames = ["almond", "cashew", "walnut", "hazelnut", "pistachio", "pecan"];
                      const presentNuts = nutNames.filter((n) => new RegExp(n).test(ings));
                      if (/peanut|ground\s*nut|groundnut|moongfali|singdana|shengdana/.test(ings)) {
                        badges.push("Peanuts");
                      }
                      if (presentNuts.length) {
                        badges.push(`Tree nuts: ${presentNuts.map(n => n.charAt(0).toUpperCase() + n.slice(1)).join(", ")}`);
                      }
                      if (/milk|cheese|yogurt|whey/.test(ings)) badges.push("Dairy");
                      if (/egg/.test(ings)) badges.push("Eggs");
                      if (/wheat|pasta|bread|wrap|barley|rye/.test(ings)) badges.push("Gluten");
                      if (/soy|tofu/.test(ings)) badges.push("Soy");
                      if (/sesame|tahini|hummus|til/.test(ings)) badges.push("Sesame");
                      return badges.length ? badges.map((c, i) => (
                        <Badge key={i} variant="outline">{c}</Badge>
                      )) : <span className="text-muted-foreground">No major allergens detected</span>;
                    })()}
                  </div>
                </div>

                <div className="flex gap-2">
                  <Button
                    className="flex-1"
                    onClick={() => {
                      if (!detailsMeal) return;
                      toggleMeal(detailsMeal.id);
                      // keep dialog open but update button text via state
                      const updated = meals.find(m => m.id === detailsMeal.id);
                      setDetailsMeal(updated || detailsMeal);
                    }}
                  >
                    {detailsMeal?.consumed ? "Undo Consumed" : "Mark as Consumed"}
                  </Button>
                  <Button variant="outline" className="flex-1" onClick={() => setDetailsOpen(false)}>
                    Close
                  </Button>
                </div>
              </div>
            ) : null}
          </DialogDescription>
        </DialogHeader>
      </DialogContent>
    </Dialog>
    </>
  );
};
