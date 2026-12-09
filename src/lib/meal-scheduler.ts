import { runDailyMealCycle } from "./daily-meals";

const globalForMeals = globalThis as unknown as { mealTimer?: NodeJS.Timeout };

/** Keeps today's records current while the server is running, even if a customer never opens the site. */
export function startMealScheduler() {
  if (globalForMeals.mealTimer) return;
  const tick = () => {
    runDailyMealCycle().catch((error) => {
      console.error("Daily tiffin cycle failed", error);
    });
  };
  tick();
  globalForMeals.mealTimer = setInterval(tick, 5 * 60 * 1000);
  globalForMeals.mealTimer.unref?.();
}
