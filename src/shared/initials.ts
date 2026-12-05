/** "Kavya Perera" → "KP"; no name → the e-mail's first letter (avatar circles, docs/13 B5). */
export const initials = (name: string, email: string): string => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length ? words.slice(0, 2).map((w) => Array.from(w)[0]) : [Array.from(email)[0] ?? "?"];
  return letters.join("").toUpperCase();
};
