
/**
 * Safely parses a value into an integer using base 10.
 * Returns a fallback value if parsing fails (e.g., value is NaN or invalid).
 *
 * @param value - The value to parse. Can be string, number, or any type.
 * @param fallback - The fallback value to return if parsing fails.
 * @returns The parsed integer or the fallback.
 *
 * @example
 * safeParseInt("42", 0); // 42
 * safeParseInt("abc", 0); // 0
 * safeParseInt(undefined, 10); // 10
 * safeParseInt("10.5", 0); // 10
 */
function safeParseInt(value: unknown, fallback: number): number {
    if (typeof fallback !== 'number' || isNaN(fallback)) {
      throw new TypeError('Fallback must be a valid number');
    }
  
    const parsed = parseInt(String(value), 10);
    return isNaN(parsed) ? fallback : parsed;
  }

export {
    safeParseInt
}
  