/** "DISPLAY.BROADCAST" reads as "Display broadcast". */
export function auditLabel(action: string): string {
  const words = action.replace(/[._]+/g, " ").trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
