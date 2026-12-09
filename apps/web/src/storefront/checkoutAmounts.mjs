// The catalogue API returns database decimals with at most two fractional digits.
export function minorUnits(amount) {
  const [whole, fraction = ""] = String(amount).split(".");
  if (!/^\d+$/.test(whole) || !/^\d{0,2}$/.test(fraction))
    throw new RangeError("Invalid catalogue amount");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}
export function decimalAmount(minor) {
  return String(minor / 100n) + "." + String(minor % 100n).padStart(2, "0");
}
export function displayAmount(minor) {
  const whole = new Intl.NumberFormat("fr-CM").format(minor / 100n).replace(/[\u202f\u00a0]/g, " ");
  const fraction = String(minor % 100n)
    .padStart(2, "0")
    .replace(/0+$/, "");
  return whole + (fraction ? "," + fraction : "") + " FCFA";
}
