import { customType } from "drizzle-orm/sqlite-core";
import type { z } from "zod";

/** A `text` column whose value is checked by `schema` when it is written. */
export const brandedText = <Schema extends z.ZodType<string, string>>(schema: Schema) =>
  customType<{ data: z.output<Schema>; driverData: string }>({
    dataType: () => "text",
    fromDriver: (value) => value as z.output<Schema>,
    toDriver: (value) => schema.parse(value),
  });
