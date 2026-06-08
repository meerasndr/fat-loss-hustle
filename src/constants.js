// Single source of truth for metric display on the frontend.
// Keys MUST match server/scoring.js METRICS.
export const METRIC_LIST = [
  { key: 'sleep',    emoji: '😴', label: 'Did you sleep 7+ hours?' },
  { key: 'water',    emoji: '💧', label: 'Did you drink 2+ liters of water?' },
  { key: 'protein',  emoji: '🍗', label: 'Did you hit 1–1.5g protein per kg bodyweight?' },
  { key: 'veggies',  emoji: '🥦', label: 'Did you hit your veggie/fruit quota?' },
  { key: 'carbs',    emoji: '🍞', label: 'Did you stay under your carb quota?' },
  { key: 'sugar',    emoji: '🍬', label: 'Did you stay below 100 cal from sugar?' },
  { key: 'oily',     emoji: '🍟', label: 'Did you stay below 100 cal from oily food?' },
  { key: 'exercise', emoji: '🏋️', label: 'Did you get some exercise (strength or cardio)?' },
  { key: 'steps',    emoji: '👟', label: 'Did you hit 10,000 steps today?' },
];
