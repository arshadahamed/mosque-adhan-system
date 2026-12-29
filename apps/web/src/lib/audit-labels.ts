const LABELS: Record<string, string> = {
  "mosque.create": "Mosque added",
  "mosque.approve": "Mosque approved",
  "mosque.decline": "Mosque declined",
  "mosque.request_approval": "Approval requested",
  "mosque.photo": "Photo sent for approval",
  "iqamah.schedule": "Iqamah changes planned",
  "jumua.rota": "Friday speakers updated",
  "prayer_times.rollover": "Next year's timetable created",
};

/** "DISPLAY.BROADCAST" reads as "Display broadcast". */
export function auditLabel(action: string): string {
  const known = LABELS[action.toLowerCase()];
  if (known) return known;
  const words = action.replace(/[._]+/g, " ").trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
