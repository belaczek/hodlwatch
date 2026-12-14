import Big from "big.js";

/**
 * Methods for precise calculations of float numbers
 */

/**
 * Sum two values
 */
export const sum = (
  first: number | string = 0,
  second: number | string = 0,
): number => parseFloat(Big(first).plus(second).toString());

/**
 * Multiply two values
 */
export const multiply = (
  first: number | string = 0,
  second: number | string = 1,
): number => parseFloat(Big(first).times(second).toString());

/**
 * Round value to two decimal places
 */
export const roundValue = (value: number | string = 0): number =>
  parseFloat(Big(value).round(2).toString());

/**
 * Calculate relative change in percentage between the first and the second argument
 */
export const percentageChange = (
  first: number | string,
  second: number | string,
): number => {
  if (first === 0) {
    return 0;
  }
  return parseFloat(
    Big(second).div(first).times(100).minus(100).round(2).toString(),
  );
};

/**
 * Calculate absolute change between the first and the second argument
 */
export const absoluteChange = (
  first: number | string,
  second: number | string,
): number => parseFloat(Big(second).minus(first).round(2).toString());
