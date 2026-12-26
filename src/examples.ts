/** Voorbeeldschema's per aantal dagen, zodat elke grote spier ongeveer twee keer per week aan de beurt komt. */
export const EXAMPLES = [
  { name: 'Full body', days: '2 of 3 dagen per week', max: 3, plans: [
    { id: 'voorbeeld-full-a', name: 'Full body A', plan: ['squat', 'chest-press', 'seated-cable-row', 'seated-leg-curl', 'cable-lateral-raise', 'overhead-cable-extension', 'machine-calf-raise'] },
    { id: 'voorbeeld-full-b', name: 'Full body B', plan: ['romanian-deadlift', 'leg-press', 'bench-press-bankdrukken', 'lat-pulldown', 'dumbbell-lateral-raise', 'dumbbell-curl', 'crunch'] },
  ] },
  { name: 'Boven en onder', days: '4 dagen per week', max: 4, plans: [
    { id: 'voorbeeld-boven-a', name: 'Boven A', plan: ['bench-press-bankdrukken', 'seated-cable-row', 'dumbbell-shoulder-press', 'lat-pulldown', 'cable-lateral-raise', 'overhead-cable-extension'] },
    { id: 'voorbeeld-onder-a', name: 'Onder A', plan: ['squat', 'seated-leg-curl', 'leg-extension', 'machine-calf-raise', 'crunch'] },
    { id: 'voorbeeld-boven-b', name: 'Boven B', plan: ['lat-pulldown', 'chest-press', 'chest-supported-row', 'cable-lateral-raise', 'reverse-fly-machine-rear-deltoid', 'dumbbell-curl'] },
    { id: 'voorbeeld-onder-b', name: 'Onder B', plan: ['romanian-deadlift', 'leg-press', 'seated-leg-curl', 'hip-thrust', 'machine-calf-raise'] },
  ] },
  { name: 'Push, Pull en Benen', days: '5 of 6 dagen per week', max: 7, plans: [
    { id: 'voorbeeld-0', name: 'Push', plan: ['bench-press-bankdrukken', 'dumbbell-shoulder-press', 'machine-chest-fly-pec-deck', 'dumbbell-lateral-raise', 'tricep-pushdown'] },
    { id: 'voorbeeld-1', name: 'Pull', plan: ['lat-pulldown', 'seated-cable-row', 'reverse-fly-machine-rear-deltoid', 'dumbbell-curl', 'hammer-curl'] },
    { id: 'voorbeeld-2', name: 'Benen', plan: ['squat', 'leg-press', 'seated-leg-curl', 'leg-extension', 'machine-calf-raise'] },
  ] },
]
