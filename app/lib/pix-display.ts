// Display the existing PIX reference without altering the payment identifier.
export function pixOrderReference(id: string) {
  const full = id.replaceAll("-", "").slice(0, 25);
  return { full, short: full.slice(-8).toUpperCase() };
}
