const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;

const toSnake = (key: string): string =>
  key.replaceAll(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);

const snakeKeys = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(snakeKeys);
  }
  if (!isObject(value)) {
    return value;
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, child]) => [toSnake(key), snakeKeys(child)]),
  );
};

/** A time as the OpenAI API writes it, in seconds. */
export const now = (): number => Math.floor(Date.now() / 1000);

/** JSON as the OpenAI API writes it, with field names in snake_case. */
export const toWireJson = (value: unknown): string => JSON.stringify(snakeKeys(value));
