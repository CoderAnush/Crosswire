// Turns a name into a comparison key (docs/EXTRACTION_AND_MATCHING.md section 7).
// "The Login API" and "login api" give the same key, so they point at the same Thing.
// Version numbers are kept, so "v1 login" and "v2 login" never merge.
// This file imports nothing from Forge, so it runs in plain Node tests.

// Words that carry no meaning for matching, removed before comparing.
const SKIP_WORDS = ['the', 'a', 'an'];

export function aliasKey(name: string): string {
  return name
    .toLowerCase()
    // Any run of characters that are not letters or digits becomes one space.
    // This splits "/v1/login" into "v1 login" and "orders_db.orders" into "orders db orders".
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    // Split into words, drop empty pieces and articles.
    .split(' ')
    .filter((w) => w && !SKIP_WORDS.includes(w))
    // Join back into one key.
    .join(' ');
}
