export const strong = (p) =>
  typeof p === "string" &&
  p.length >= 12 &&
  p.length <= 72 &&
  new TextEncoder().encode(p).length <= 72 &&
  /[A-Z]/.test(p) &&
  /[a-z]/.test(p) &&
  /[0-9]/.test(p) &&
  /[^\p{L}\p{N}\s]/u.test(p);
