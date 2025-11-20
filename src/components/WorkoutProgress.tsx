import { useEffect, useState } from "react";
import { fetchWithAuth } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area } from "recharts";
import { TrendingUp } from "lucide-react";
import { getWorkoutProgressMonths } from "@/lib/localProgress";

interface WorkoutProgressProps {
  totalWorkouts: number;
  refreshKey?: number;
}

export const WorkoutProgress = ({ totalWorkouts, refreshKey }: WorkoutProgressProps) => {
  const [monthlyData, setMonthlyData] = useState<Array<{ month: string; totalWorkouts: number; totalCaloriesBurned: number; averageDuration: number }>>([]);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      setMonthlyData(getWorkoutProgressMonths(6));
      return;
    }

    let cancelled = false;
    const fetchWorkoutProgress = async () => {
      try {
        const res = await fetchWithAuth("/api/analytics/workout-progress?months=6", { method: "GET" });
        if (!res.ok) throw new Error(`Failed to load workout progress: ${res.status}`);
        const data = await res.json();
        if (!cancelled) {
          setMonthlyData(data.chartData || []);
        }
      } catch (e) {
        console.warn("Workout progress fetch failed; showing empty chart.", e);
      }
    };
    fetchWorkoutProgress();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-success" />
          Workout Progress
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-6">
          {/* Progress Overview */}
          <div className="grid grid-cols-2 gap-4">
            <div className="text-center p-4 bg-primary/10 rounded-lg">
              <p className="text-2xl font-bold text-primary">{totalWorkouts}</p>
              <p className="text-sm text-muted-foreground">Total Workouts</p>
            </div>
            <div className="text-center p-4 bg-success/10 rounded-lg">
              <p className="text-2xl font-bold text-success">{monthlyData[monthlyData.length - 1]?.totalWorkouts ?? 0}</p>
              <p className="text-sm text-muted-foreground">This Month</p>
            </div>
          </div>

          {/* Monthly Progress Chart */}
          <div className="pb-0">
            <h3 className="text-lg font-semibold mb-4">Monthly Progress</h3>
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={monthlyData.map(d => ({
                // Render just the month abbreviation from YYYY-MM
                month: new Date(`${d.month}-01`).toLocaleString(undefined, { month: 'short' }),
                workouts: d.totalWorkouts,
                goal: 0,
              }))} margin={{ bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" />
                <YAxis />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="workouts"
                  stroke="hsl(var(--success))"
                  fill="hsl(var(--success))"
                  fillOpacity={0.3}
                  name="Completed Workouts"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
