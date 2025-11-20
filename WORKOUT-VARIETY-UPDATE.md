# Workout Variety System Update

## Overview
Updated the workout generation system to provide **different workouts each time** without repetition, while maintaining accurate calorie calculations.

## Key Changes

### 1. Expanded Exercise Pools
Each fitness goal now has **8-10 exercises** instead of just 4:

- **Weight Loss**: 10 exercises (Jumping Jacks, Burpees, Mountain Climbers, High Knees, Jump Squats, Boxing Jabs, Sprint Intervals, Plank Jacks, Lateral Shuffles, Bicycle Crunches)
- **Muscle Gain**: 10 exercises (Push-ups, Squats, Pull-ups, Lunges, Diamond Push-ups, Bulgarian Split Squats, Dips, Step-ups, Pike Push-ups, Calf Raises)
- **Maintenance**: 8 exercises (Brisk Walk, Yoga Flow, Bodyweight Squats, Wall Push-ups, Standing Stretches, Light Jogging, Tai Chi Movements, Arm Circles)
- **Endurance**: 8 exercises (Running, Cycling, Jump Rope, Stair Climbing, Rowing Machine, Swimming, Elliptical, Burpee Sprints)
- **Strength**: 10 exercises (Deadlifts, Bench Press, Squats, Overhead Press, Barbell Rows, Romanian Deadlifts, Incline Press, Lateral Raises, Hammer Curls, Tricep Extensions)
- **Flexibility**: 8 exercises (Cat-Cow Stretch, Child's Pose, Hamstring Stretch, Hip Flexor Stretch, Shoulder Rolls, Spinal Twist, Quad Stretch, Pigeon Pose)

### 2. Anti-Repetition System
Implemented localStorage tracking to prevent exercise repetition:

```typescript
// Stores recently used exercise names
localStorage: vigor:${userKey}:recentExercises
```

**How it works:**
1. Before generating a workout, the system checks which exercises were used recently
2. Filters out those exercises from the available pool
3. If less than 4 exercises remain (rare case), resets and uses the full pool
4. After selection, saves the new exercise names to prevent them from appearing next time

### 3. Intelligent Exercise Selection
The system now:
- Filters out recently used exercises
- Applies injury modifications (knee/back injuries)
- Uses seed-based shuffling for deterministic randomization
- Selects the first 4 exercises from the shuffled pool
- Saves selection to localStorage for tracking

### 4. Accurate Calorie Calculation
**Maintained existing calculation logic:**
```typescript
const totalCalories = exercises
  .filter(ex => ex.completed)
  .reduce((sum, ex) => sum + ex.calories, 0);
```

Calories are only counted for **completed exercises**, ensuring accuracy based on actual workout performance.

### 5. Injury Safety Preserved
Enhanced injury filtering:
- **Knee injuries**: Filters out exercises with "squat", "lunge", or "jump" in the name
- **Back injuries**: Filters out exercises with "deadlift", "overhead press", or "row" in the name
- Automatically adds safe alternatives if the filtered list has fewer than 4 exercises

## Technical Implementation

### Data Structure
Changed from fixed `Exercise[]` arrays to flexible exercise pool objects:
```typescript
const exercisePools = {
  "weight-loss": [
    { name: "Exercise Name", type: "Type", sets: 3, reps: "30 seconds", calories: 25 },
    // ... more exercises
  ],
  // ... other goals
};
```

### Selection Algorithm
1. **Get pool** → Select exercises for user's fitness goal
2. **Load history** → Retrieve recently used exercises from localStorage
3. **Filter** → Remove recent exercises from available pool
4. **Reset check** → If <4 available, use full pool (prevents blocking)
5. **Injury filter** → Remove unsafe exercises based on injury history
6. **Shuffle** → Use seed-based PRNG for deterministic randomization
7. **Select** → Take first 4 from shuffled list
8. **Save history** → Store selected exercise names in localStorage
9. **Convert** → Transform to Exercise objects with IDs and completion status

## Benefits

✅ **Variety**: Users get different workouts each session  
✅ **No Repetition**: Recent exercises are excluded automatically  
✅ **Accurate Calories**: Only completed exercises count toward totals  
✅ **Injury Safety**: Unsafe exercises filtered based on user injuries  
✅ **Deterministic**: Seed-based shuffling ensures consistent results per day  
✅ **Scalable**: Easy to add more exercises to any fitness goal pool  

## Example Flow

**Day 1:**
- User fitness goal: Weight Loss
- Available pool: 10 exercises
- Recent exercises: (none)
- System selects: Burpees, Mountain Climbers, Jump Squats, Boxing Jabs
- Saves to localStorage: ["Burpees", "Mountain Climbers", "Jump Squats", "Boxing Jabs"]

**Day 2:**
- User completes all exercises, requests new plan
- Available pool: 10 exercises
- Recent exercises: ["Burpees", "Mountain Climbers", "Jump Squats", "Boxing Jabs"]
- Filtered pool: 6 remaining exercises (excludes recent 4)
- System selects: Jumping Jacks, High Knees, Sprint Intervals, Plank Jacks
- Saves to localStorage: ["Jumping Jacks", "High Knees", "Sprint Intervals", "Plank Jacks"]

**Day 3:**
- Process repeats with new filtered pool
- Maximum variety achieved through rotation

## Testing

To test the variety system:
1. Complete all exercises in current workout
2. Click "Generate New Plan" button
3. Observe different exercises appear
4. Repeat multiple times to verify no immediate repetition

## Future Enhancements

Possible improvements:
- Expand pools to 15-20 exercises per goal for even more variety
- Track last 7 days of exercises instead of just the most recent
- Add difficulty progression (beginner → intermediate → advanced)
- Implement workout templates (HIIT, Circuit, Strength Split, etc.)
- Add exercise demonstration videos/GIFs
