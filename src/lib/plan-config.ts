export type MenuLine = { category: string; name: string; quantity: string };

export type SpecialDay = {
  day: string;
  meal: "LUNCH" | "DINNER";
  note: string;
  enabled: boolean;
};

export type PlanMenuConfig = {
  lunch: MenuLine[];
  dinner: MenuLine[];
  sundaySpecial: string;
  specialDays: SpecialDay[];
};

export type DishInput = {
  id?: string;
  meal: "LUNCH" | "DINNER";
  dayOfWeek: string;
  name: string;
  quantity: string;
  servesAs: "REPLACE_SABJI" | "ADDITIONAL";
  sortOrder?: number;
};

export const WEEK_DAYS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"] as const;

const EMPTY_MENU: PlanMenuConfig = { lunch: [], dinner: [], sundaySpecial: "", specialDays: [] };

export function line(category: string, name: string, quantity: string): MenuLine {
  return { category, name, quantity };
}

export function parseMenuConfig(raw: string | null | undefined): PlanMenuConfig {
  if (!raw) return { ...EMPTY_MENU, lunch: [], dinner: [], specialDays: [] };
  try {
    const data = JSON.parse(raw) as Partial<PlanMenuConfig>;
    return {
      lunch: Array.isArray(data.lunch) ? data.lunch.filter(validLine) : [],
      dinner: Array.isArray(data.dinner) ? data.dinner.filter(validLine) : [],
      sundaySpecial: typeof data.sundaySpecial === "string" ? data.sundaySpecial : "",
      specialDays: Array.isArray(data.specialDays) ? data.specialDays.filter(validDay) : [],
    };
  } catch {
    return { ...EMPTY_MENU, lunch: [], dinner: [], specialDays: [] };
  }
}

function validLine(value: unknown): value is MenuLine {
  if (!value || typeof value !== "object") return false;
  const row = value as MenuLine;
  return Boolean(row.category && row.name);
}

function validDay(value: unknown): value is SpecialDay {
  if (!value || typeof value !== "object") return false;
  const row = value as SpecialDay;
  return (row.meal === "LUNCH" || row.meal === "DINNER") && typeof row.day === "string";
}

export function menusDiffer(menu: PlanMenuConfig) {
  return JSON.stringify(menu.lunch) !== JSON.stringify(menu.dinner);
}

export type DietFlags = {
  lunchEnabled: boolean;
  dinnerEnabled: boolean;
  lunchVeg: boolean;
  lunchNonVeg: boolean;
  dinnerVeg: boolean;
  dinnerNonVeg: boolean;
};

export function inferDietMode(plan: DietFlags) {
  const veg = (plan.lunchEnabled && plan.lunchVeg) || (plan.dinnerEnabled && plan.dinnerVeg);
  const non = (plan.lunchEnabled && plan.lunchNonVeg) || (plan.dinnerEnabled && plan.dinnerNonVeg);
  if (veg && non) return "BOTH";
  if (non) return "NONVEG";
  return "VEG";
}

export function legacyFields(plan: DietFlags) {
  const dietMode = inferDietMode(plan);
  let mealTiming = "BOTH";
  if (plan.lunchEnabled && !plan.dinnerEnabled) mealTiming = "MORNING";
  else if (!plan.lunchEnabled && plan.dinnerEnabled) mealTiming = "EVENING";
  return { foodPreference: dietMode, mealTiming, dietMode };
}

export function dietLabel(mode: string) {
  if (mode === "BOTH") return "Veg & Non-Veg";
  if (mode === "NONVEG") return "Non-Veg only";
  return "Veg only";
}

export function packagingLabel(packaging: string) {
  return packaging === "SILVER_FOIL" ? "Silver foil packing" : "Normal packing";
}

export function mealOfferLabel(veg: boolean, nonveg: boolean, enabled: boolean) {
  if (!enabled) return "Not included";
  if (veg && nonveg) return "Veg & Non-Veg";
  if (nonveg) return "Non-Veg only";
  if (veg) return "Veg only";
  return "Not configured";
}

export function preferenceAllowed(
  plan: DietFlags,
  food: "VEG" | "NONVEG",
  mealTiming: "MORNING" | "EVENING" | "BOTH",
) {
  const meals: Array<"LUNCH" | "DINNER"> = [];
  if (mealTiming === "BOTH" || mealTiming === "MORNING") meals.push("LUNCH");
  if (mealTiming === "BOTH" || mealTiming === "EVENING") meals.push("DINNER");
  if (!meals.length) return false;
  for (const meal of meals) {
    if (meal === "LUNCH" && !plan.lunchEnabled) return false;
    if (meal === "DINNER" && !plan.dinnerEnabled) return false;
    const ok =
      meal === "LUNCH"
        ? food === "VEG"
          ? plan.lunchVeg
          : plan.lunchNonVeg
        : food === "VEG"
          ? plan.dinnerVeg
          : plan.dinnerNonVeg;
    if (!ok) return false;
  }
  return true;
}

export function foodChoices(plan: DietFlags, mealTiming: "MORNING" | "EVENING" | "BOTH") {
  return (["VEG", "NONVEG"] as const).filter((food) => preferenceAllowed(plan, food, mealTiming));
}

export function timingChoices(plan: DietFlags) {
  const options: Array<"MORNING" | "EVENING" | "BOTH"> = [];
  if (plan.lunchEnabled && plan.dinnerEnabled) options.push("BOTH");
  if (plan.lunchEnabled) options.push("MORNING");
  if (plan.dinnerEnabled) options.push("EVENING");
  return options;
}

export function planChoiceError(
  plan: DietFlags,
  food: "VEG" | "NONVEG",
  mealTiming: "MORNING" | "EVENING" | "BOTH",
) {
  if (!timingChoices(plan).includes(mealTiming)) {
    return "This plan does not include that lunch or dinner option.";
  }
  if (!preferenceAllowed(plan, food, mealTiming)) {
    return "This plan does not offer that food preference for the meals you selected.";
  }
  return null;
}

export const BASIC_MENU: PlanMenuConfig = {
  lunch: [
    line("Rice", "Poshtik Khanda Rice", "1"),
    line("Dal", "Swadisht Taaza Dal", "1"),
    line("Sabji", "Seasonal Fresh Sabji", "1"),
    line("Roti", "Garma-Garam Fulka Roti", "3"),
  ],
  dinner: [
    line("Rice", "Poshtik Khanda Rice", "1"),
    line("Dal", "Swadisht Taaza Dal", "1"),
    line("Sabji", "Seasonal Fresh Sabji", "1"),
    line("Roti", "Garma-Garam Fulka Roti", "3"),
  ],
  sundaySpecial: "",
  specialDays: [],
};

export const STANDARD_MENU: PlanMenuConfig = {
  lunch: [
    line("Rice", "Khanda Rice", "1"),
    line("Dal", "Poshtik Dal Tadka", "1"),
    line("Sabji", "Rasili Sabji", "1"),
    line("Sabji", "Sukhi Sabji", "1"),
    line("Roti", "Garma-Garam Soft Fulka Roti", "3"),
  ],
  dinner: [
    line("Rice", "Khanda Rice", "1"),
    line("Dal", "Poshtik Dal Tadka", "1"),
    line("Sabji", "Rasili Sabji", "1"),
    line("Sabji", "Sukhi Sabji", "1"),
    line("Roti", "Garma-Garam Soft Fulka Roti", "3"),
  ],
  sundaySpecial: "Sunday Dinner: Special Non-Veg, if enabled by admin.",
  specialDays: [{ day: "SUNDAY", meal: "DINNER", note: "Special Non-Veg, if enabled by admin.", enabled: true }],
};

export const DELUXE_MENU: PlanMenuConfig = {
  lunch: [
    line("Rice", "Premium Quality H.M.T Rice", "1"),
    line("Dal", "Tadka Dal", "1"),
    line("Sabji", "Special Seasonal Sabji", "2"),
    line("Roti", "Soft Fulka Roti", "3"),
    line("Extra", "Fresh Salad", "1"),
    line("Extra", "Achar", "1"),
    line("Extra", "Papad", "1"),
  ],
  dinner: [
    line("Rice", "Premium Quality H.M.T Rice", "1"),
    line("Dal", "Tadka Dal", "1"),
    line("Sabji", "Special Seasonal Sabji", "2"),
    line("Roti", "Soft Fulka Roti", "3"),
    line("Extra", "Fresh Salad", "1"),
    line("Extra", "Achar", "1"),
    line("Extra", "Papad", "1"),
  ],
  sundaySpecial: "Sunday Dinner: Special Non-Veg, if enabled by admin.",
  specialDays: [{ day: "SUNDAY", meal: "DINNER", note: "Special Non-Veg, if enabled by admin.", enabled: true }],
};

export const ROYAL_MENU: PlanMenuConfig = {
  lunch: [
    line("Rice", "Best Quality H.M.T Rice", "1"),
    line("Dal", "Special Dal Tadka", "1"),
    line("Sabji", "Special Sabji", "2"),
    line("Roti", "Roti", "3"),
    line("Side", "Mix Salad", "1"),
    line("Side", "Achar", "1"),
  ],
  dinner: [
    line("Rice", "Best Quality H.M.T Rice", "1"),
    line("Dal", "Special Dal Tadka", "1"),
    line("Sabji", "Special Sabji", "2"),
    line("Roti", "Crispy Paratha", "3"),
    line("Side", "Mix Salad", "1"),
    line("Side", "Achar", "1"),
    line("Side", "Masala Papad", "1"),
  ],
  sundaySpecial: "Special non-veg dinner on Wednesday, Friday and Sunday.",
  specialDays: [
    { day: "WEDNESDAY", meal: "DINNER", note: "Special non-veg dinner.", enabled: true },
    { day: "FRIDAY", meal: "DINNER", note: "Special non-veg dinner.", enabled: true },
    { day: "SUNDAY", meal: "DINNER", note: "Special non-veg dinner.", enabled: true },
  ],
};

export type PlanBlueprint = {
  slug: string;
  name: string;
  legacyNames: string[];
  pricePaise: number;
  tiffinAllowance: number;
  packaging: "NORMAL" | "SILVER_FOIL";
  sortOrder: number;
  description: string;
  lunchEnabled: boolean;
  dinnerEnabled: boolean;
  lunchVeg: boolean;
  lunchNonVeg: boolean;
  dinnerVeg: boolean;
  dinnerNonVeg: boolean;
  menu: PlanMenuConfig;
};

export const CANONICAL_PLANS: PlanBlueprint[] = [
  {
    slug: "basic-veg-two",
    name: "Basic Veg Plan",
    legacyNames: ["Basic Veg", "Basic Veg Plan"],
    pricePaise: 220000,
    tiffinAllowance: 60,
    packaging: "NORMAL",
    sortOrder: 1,
    description: "Monthly veg tiffin with normal packing.",
    lunchEnabled: true,
    dinnerEnabled: true,
    lunchVeg: true,
    lunchNonVeg: false,
    dinnerVeg: true,
    dinnerNonVeg: false,
    menu: BASIC_MENU,
  },
  {
    slug: "standard-veg-two",
    name: "Standard Plan",
    legacyNames: ["Standard Veg", "Standard Plan"],
    pricePaise: 250000,
    tiffinAllowance: 60,
    packaging: "NORMAL",
    sortOrder: 2,
    description: "Monthly tiffin with normal packing. Sunday dinner can be special non-veg when enabled.",
    lunchEnabled: true,
    dinnerEnabled: true,
    lunchVeg: true,
    lunchNonVeg: true,
    dinnerVeg: true,
    dinnerNonVeg: true,
    menu: STANDARD_MENU,
  },
  {
    slug: "deluxe-veg-two",
    name: "Deluxe Plan",
    legacyNames: ["Deluxe Veg", "Deluxe Plan"],
    pricePaise: 300000,
    tiffinAllowance: 60,
    packaging: "SILVER_FOIL",
    sortOrder: 3,
    description: "Silver foil packing with salad, achar and papad. Sunday dinner can be special non-veg when enabled.",
    lunchEnabled: true,
    dinnerEnabled: true,
    lunchVeg: true,
    lunchNonVeg: true,
    dinnerVeg: true,
    dinnerNonVeg: true,
    menu: DELUXE_MENU,
  },
  {
    slug: "royal-premium-veg-two",
    name: "Royal Premium / VIP Plan",
    legacyNames: ["Royal Premium", "Royal Premium / VIP Plan"],
    pricePaise: 400000,
    tiffinAllowance: 60,
    packaging: "SILVER_FOIL",
    sortOrder: 4,
    description: "Silver foil packing — grand feast, with a separate dinner menu.",
    lunchEnabled: true,
    dinnerEnabled: true,
    lunchVeg: true,
    lunchNonVeg: true,
    dinnerVeg: true,
    dinnerNonVeg: true,
    menu: ROYAL_MENU,
  },
];

export function cleanLines(lines: unknown): MenuLine[] {
  if (!Array.isArray(lines)) return [];
  return lines
    .filter(validLine)
    .slice(0, 40)
    .map((row) => ({
      category: String(row.category).trim().slice(0, 40),
      name: String(row.name).trim().slice(0, 120),
      quantity: String(row.quantity || "1").trim().slice(0, 20) || "1",
    }))
    .filter((row) => row.category && row.name);
}

export function cleanSpecialDays(days: unknown): SpecialDay[] {
  if (!Array.isArray(days)) return [];
  return days.filter(validDay).slice(0, 14).map((day) => ({
    day: WEEK_DAYS.includes(day.day as (typeof WEEK_DAYS)[number]) ? day.day : "SUNDAY",
    meal: day.meal,
    note: String(day.note || "").slice(0, 200),
    enabled: Boolean(day.enabled),
  }));
}

export function cleanDishes(dishes: unknown): DishInput[] {
  if (!Array.isArray(dishes)) return [];
  return dishes
    .map((row) => {
      const dish = row as DishInput;
      const meal = dish.meal === "DINNER" ? "DINNER" : "LUNCH";
      const day = WEEK_DAYS.includes(dish.dayOfWeek as (typeof WEEK_DAYS)[number]) ? dish.dayOfWeek : "ANY";
      return {
        meal,
        dayOfWeek: day,
        name: String(dish.name || "").trim().slice(0, 120),
        quantity: String(dish.quantity || "1").trim().slice(0, 20) || "1",
        servesAs: dish.servesAs === "ADDITIONAL" ? "ADDITIONAL" : "REPLACE_SABJI",
      } as DishInput;
    })
    .filter((dish) => dish.name)
    .slice(0, 40);
}
