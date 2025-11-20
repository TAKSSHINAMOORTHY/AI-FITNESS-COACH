import { useEffect, useState } from "react";
import { fetchWithAuth } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from "recharts";
import { Flame, Apple } from "lucide-react";
import { getWeeklyCalories } from "@/lib/localProgress";

interface CalorieChartProps {
  caloriesBurned: number;
  caloriesConsumed: number;
  refreshKey?: number;
}

export const CalorieChart = ({ caloriesBurned, caloriesConsumed, refreshKey }: CalorieChartProps) => {
  interface CalorieDay {
    date: string;
    caloriesBurned: number;
    caloriesConsumed: number;
    netCalories: number;
  }
  const [weeklyData, setWeeklyData] = useState<Array<{ date: string; day: string; burned: number; consumed: number }>>([]);

  // Format YYYY-MM-DD as local date
  const fmtLocal = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  // Parse a YYYY-MM-DD string as a local date (avoids UTC midnight shifting to previous/next day)
  const parseLocalYMD = (ymd: string) => {
    const [y, m, d] = (ymd || '').split('-').map((n) => parseInt(n, 10));
    if (!y || !m || !d) return new Date(ymd);
    return new Date(y, m - 1, d);
  };

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      const local = getWeeklyCalories(7);
      const mapped = local.map((d) => {
        const dt = parseLocalYMD(d.date);
        return {
          date: d.date,
          day: dt.toLocaleDateString(undefined, { weekday: 'short' }),
          burned: d.caloriesBurned || 0,
          consumed: d.caloriesConsumed || 0,
        };
      });
      setWeeklyData(mapped);
      return;
    }

    let cancelled = false;
    const fetchCalories = async () => {
      try {
        const res = await fetchWithAuth("/api/analytics/calories?days=7", { method: "GET" });
        if (!res.ok) throw new Error(`Failed to load calories chart: ${res.status}`);
        const data: { chartData: CalorieDay[] } = await res.json();
        if (!cancelled) {
          // Map to day labels for bar chart
          const mapped = (data.chartData || []).map((d) => {
            const dt = parseLocalYMD(d.date);
            return {
              date: d.date,
              day: dt.toLocaleDateString(undefined, { weekday: 'short' }),
              burned: d.caloriesBurned || 0,
              consumed: d.caloriesConsumed || 0,
            };
          });
          setWeeklyData(mapped);
        }
      } catch (e) {
        console.warn("Calories chart fetch failed; showing empty weekly chart.", e);
      }
    };
    fetchCalories();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  // Optimistically update today's bar by exact date match to avoid bumping the wrong weekday
  useEffect(() => {
    const todayKey = fmtLocal(new Date());
    setWeeklyData((prev) => {
      if (!prev || prev.length === 0) return prev;
      const idx = prev.findIndex((d) => d.date === todayKey);
      if (idx === -1) {
        // If server somehow didn't include today, append it to the end (keeps 8 max only transiently until next fetch)
        const todayDay = new Date().toLocaleDateString(undefined, { weekday: 'short' });
        return [...prev, { date: todayKey, day: todayDay, burned: caloriesBurned || 0, consumed: caloriesConsumed || 0 }];
      }
      const cur = prev[idx];
      const newBurned = Math.max(cur.burned, caloriesBurned || 0);
      const newConsumed = Math.max(cur.consumed, caloriesConsumed || 0);
      if (newBurned === cur.burned && newConsumed === cur.consumed) return prev;
      const next = [...prev];
      next[idx] = { date: cur.date, day: cur.day, burned: newBurned, consumed: newConsumed };
      return next;
    });
  }, [weeklyData, caloriesBurned, caloriesConsumed, refreshKey]);

  // Derive a fixed Sunday-to-Saturday view for the current week
  const displayData = (() => {
    const today = new Date();
    const weekStart = new Date(today);
    // Set to Sunday of this week
    weekStart.setDate(weekStart.getDate() - weekStart.getDay());
    const map = new Map<string, { burned: number; consumed: number }>();
    for (const d of weeklyData) {
      map.set(d.date, { burned: d.burned, consumed: d.consumed });
    }
    const rows: Array<{ date: string; day: string; burned: number; consumed: number }> = [];
    for (let i = 0; i < 7; i++) {
      const dt = new Date(weekStart);
      dt.setDate(weekStart.getDate() + i);
      const key = fmtLocal(dt);
      const label = dt.toLocaleDateString(undefined, { weekday: 'short' });
      const vals = map.get(key) || { burned: 0, consumed: 0 };
      rows.push({ date: key, day: label, burned: vals.burned, consumed: vals.consumed });
    }
    return rows;
  })();
  const dailyGoal = 2000;
  const deficit = caloriesConsumed - caloriesBurned;

  const pieData = [
    { name: "Burned", value: caloriesBurned, color: "#ef4444" },
    { name: "Consumed", value: caloriesConsumed, color: "#f59e0b" },
  ];

  // weeklyData now comes from backend

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Flame className="w-5 h-5 text-destructive" />
          Calorie Tracking
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Pie Chart */}
          <div>
            <h3 className="text-lg font-semibold mb-4">Today's Balance</h3>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={40}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(value) => [`${value} cal`, ""]} />
              </PieChart>
            </ResponsiveContainer>
            <div className="flex justify-center gap-4 mt-2">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 bg-destructive rounded-full"></div>
                <span className="text-sm">Burned</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 bg-warning rounded-full"></div>
                <span className="text-sm">Consumed</span>
              </div>
            </div>
          </div>

          {/* Stats */}
          <div className="space-y-4">
            <div className="p-4 bg-secondary/50 rounded-lg">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-muted-foreground">Daily Goal</span>
                <span className="font-medium">{dailyGoal} cal</span>
              </div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-muted-foreground">Net Calories</span>
                <span className={`font-medium ${deficit > 0 ? 'text-warning' : 'text-success'}`}>
                  {Math.abs(deficit)} cal {deficit > 0 ? 'surplus' : 'deficit'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Remaining</span>
                <span className="font-medium text-primary">
                  {Math.max(0, dailyGoal - caloriesConsumed)} cal
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="p-3 bg-destructive/10 rounded-lg text-center">
                <Flame className="w-5 h-5 text-destructive mx-auto mb-1" />
                <p className="text-lg font-bold text-destructive">{caloriesBurned}</p>
                <p className="text-xs text-muted-foreground">Burned</p>
              </div>
              <div className="p-3 bg-warning/10 rounded-lg text-center">
                <Apple className="w-5 h-5 text-warning mx-auto mb-1" />
                <p className="text-lg font-bold text-warning">{caloriesConsumed}</p>
                <p className="text-xs text-muted-foreground">Consumed</p>
              </div>
            </div>
          </div>
        </div>

        {/* Weekly Bar Chart */}
        <div className="mt-6">
          <h3 className="text-lg font-semibold mb-4">Weekly Overview</h3>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={displayData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="day" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey="burned" fill="#ef4444" name="Calories Burned" />
              <Bar dataKey="consumed" fill="#f59e0b" name="Calories Consumed" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
};
