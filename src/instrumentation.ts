export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startMealScheduler } = await import("./lib/meal-scheduler");
  startMealScheduler();
}
