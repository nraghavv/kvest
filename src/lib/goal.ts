// Daily question goal — kept on the device (no database cost).
const KEY = "kvest-daily-goal";
export const GOAL_OPTIONS = [10, 20, 30, 50, 75];

export function getDailyGoal(): number {
  try {
    const v = Number(localStorage.getItem(KEY));
    return GOAL_OPTIONS.includes(v) ? v : 30;
  } catch {
    return 30;
  }
}

export function setDailyGoal(v: number) {
  try {
    localStorage.setItem(KEY, String(v));
  } catch {
    /* storage unavailable: keep the default */
  }
}
