const DEFAULT_PLAN = {
  id: "default",
  name: "5-Day Bodybuilding Split",
  description: "Classic hypertrophy program. Train 5 days, rest 2. Progressive overload each week.",
  days: [
    {
      day: "Day 1", focus: "Chest & Triceps",
      exercises: [
        { name: "Barbell Bench Press", sets: 4, reps: "8-10", rest: "90s", notes: "Main compound movement" },
        { name: "Incline Dumbbell Press", sets: 3, reps: "10-12", rest: "75s" },
        { name: "Cable Fly", sets: 3, reps: "12-15", rest: "60s", notes: "Squeeze at peak" },
        { name: "Tricep Pushdown", sets: 3, reps: "12-15", rest: "60s" },
        { name: "Overhead Tricep Extension", sets: 3, reps: "12-15", rest: "60s" },
      ]
    },
    {
      day: "Day 2", focus: "Back & Biceps",
      exercises: [
        { name: "Deadlift", sets: 4, reps: "5-6", rest: "2min", notes: "Keep back straight" },
        { name: "Barbell Row", sets: 4, reps: "8-10", rest: "90s" },
        { name: "Lat Pulldown", sets: 3, reps: "10-12", rest: "75s" },
        { name: "Seated Cable Row", sets: 3, reps: "12-15", rest: "60s" },
        { name: "Barbell Curl", sets: 3, reps: "10-12", rest: "60s" },
        { name: "Hammer Curl", sets: 3, reps: "12-15", rest: "60s" },
      ]
    },
    {
      day: "Day 3", focus: "Legs",
      exercises: [
        { name: "Barbell Squat", sets: 4, reps: "8-10", rest: "2min", notes: "King of all exercises" },
        { name: "Leg Press", sets: 4, reps: "10-12", rest: "90s" },
        { name: "Romanian Deadlift", sets: 3, reps: "10-12", rest: "90s", notes: "Feel the hamstring stretch" },
        { name: "Leg Curl", sets: 3, reps: "12-15", rest: "60s" },
        { name: "Calf Raise", sets: 4, reps: "15-20", rest: "45s" },
      ]
    },
    {
      day: "Day 4", focus: "Shoulders & Traps",
      exercises: [
        { name: "Overhead Press", sets: 4, reps: "8-10", rest: "90s", notes: "Seated or standing" },
        { name: "Lateral Raise", sets: 4, reps: "12-15", rest: "60s", notes: "Controlled motion" },
        { name: "Face Pull", sets: 3, reps: "15-20", rest: "60s", notes: "Great for rear delts" },
        { name: "Barbell Shrug", sets: 4, reps: "12-15", rest: "60s" },
        { name: "Front Raise", sets: 3, reps: "12-15", rest: "60s" },
      ]
    },
    {
      day: "Day 5", focus: "Arms & Abs",
      exercises: [
        { name: "EZ Bar Curl", sets: 4, reps: "10-12", rest: "75s" },
        { name: "Incline Dumbbell Curl", sets: 3, reps: "12-15", rest: "60s" },
        { name: "Close-Grip Bench Press", sets: 4, reps: "10-12", rest: "75s" },
        { name: "Skull Crusher", sets: 3, reps: "12-15", rest: "60s" },
        { name: "Cable Crunch", sets: 3, reps: "15-20", rest: "45s" },
        { name: "Hanging Leg Raise", sets: 3, reps: "12-15", rest: "45s" },
      ]
    },
  ]
};

const PPL_PLAN = {
  id: "ppl",
  name: "Push/Pull/Legs (PPL)",
  description: "Run twice per week (6 days on, 1 off). Great for intermediate lifters.",
  days: [
    {
      day: "Push A", focus: "Chest, Shoulders, Triceps",
      exercises: [
        { name: "Barbell Bench Press", sets: 4, reps: "6-8", rest: "2min", notes: "Heavy, progressive overload focus" },
        { name: "Overhead Press", sets: 3, reps: "8-10", rest: "90s" },
        { name: "Incline Dumbbell Press", sets: 3, reps: "10-12", rest: "75s" },
        { name: "Lateral Raise", sets: 4, reps: "15-20", rest: "45s", notes: "Light, strict form" },
        { name: "Tricep Pushdown", sets: 3, reps: "12-15", rest: "60s" },
      ]
    },
    {
      day: "Pull A", focus: "Back & Biceps",
      exercises: [
        { name: "Deadlift", sets: 3, reps: "5", rest: "3min", notes: "Max effort sets" },
        { name: "Pull-Up", sets: 4, reps: "6-10", rest: "90s", notes: "Add weight if needed" },
        { name: "Barbell Row", sets: 3, reps: "8-10", rest: "90s" },
        { name: "Face Pull", sets: 3, reps: "15-20", rest: "60s" },
        { name: "Barbell Curl", sets: 3, reps: "10-12", rest: "60s" },
        { name: "Hammer Curl", sets: 2, reps: "12-15", rest: "60s" },
      ]
    },
    {
      day: "Legs A", focus: "Quads, Hamstrings, Calves",
      exercises: [
        { name: "Barbell Squat", sets: 4, reps: "6-8", rest: "2min", notes: "Heavy, go deep" },
        { name: "Romanian Deadlift", sets: 3, reps: "8-10", rest: "90s" },
        { name: "Leg Press", sets: 3, reps: "10-12", rest: "90s" },
        { name: "Leg Curl", sets: 3, reps: "12-15", rest: "60s" },
        { name: "Calf Raise", sets: 5, reps: "15-20", rest: "45s" },
      ]
    },
  ]
};

export const READY_MADE_PLANS = [DEFAULT_PLAN, PPL_PLAN];
