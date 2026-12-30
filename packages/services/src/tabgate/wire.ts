/** The names on the wire are in snake_case, the names here in camelCase. Values stay. */
export const toCamel = (name: string): string =>
  name.replaceAll(/_([a-z])/g, (_match, letter: string) => letter.toUpperCase());

const toSnake = (name: string): string =>
  name.replaceAll(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);

const renameKeys = (value: unknown, rename: (name: string) => string): unknown => {
  if (Array.isArray(value)) {
    return value.map((item) => renameKeys(item, rename));
  }
  if (typeof value !== "object" || value === null) {
    return value;
  }
  return Object.fromEntries(
    Object.entries(value).map(([name, child]) => [rename(name), renameKeys(child, rename)]),
  );
};

export const toWireJson = (value: unknown): string => JSON.stringify(renameKeys(value, toSnake));

export const fromWire = (value: unknown): unknown => renameKeys(value, toCamel);
