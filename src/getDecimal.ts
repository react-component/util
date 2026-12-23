/**
 * Count decimal places in the number's string representation, including
 * scientific notation. The result can exceed the 100 digits allowed by toFixed.
 */
export default function getDecimal(value: number): number {
  const [coefficient, exponent = '0'] = String(value).split('e');
  const fraction = coefficient.split('.')[1] || '';
  return Math.max(0, fraction.length - Number(exponent));
}
