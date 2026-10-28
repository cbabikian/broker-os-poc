/** The single PRD-03 demo "now": September 2, 2026, 9:00 AM local (matches existing Home content). */
export const DEMO_TODAY = new Date(2026, 8, 2, 9, 0, 0, 0);
export const today = () => new Date(DEMO_TODAY);

export const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const startOfDay = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
export const startOfWeek = (d: Date) => addDays(startOfDay(d), -startOfDay(d).getDay());
export const atTime = (d: Date, h: number, m = 0) => { const x = new Date(d); x.setHours(h, m, 0, 0); return x; };
