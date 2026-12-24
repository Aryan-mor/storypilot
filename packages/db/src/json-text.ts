import { customType } from "drizzle-orm/sqlite-core";
import type { z } from "zod";

/** A `text` column with JSON, whose value is checked by `schema` when it is written. */
export const jsonText = <Schema extends z.ZodType>(schema: Schema) =>
  customType<{ data: z.output<Schema>; driverData: string }>({
    dataType: () => "text",
    fromDriver: (value) => JSON.parse(value) as z.output<Schema>,
    toDriver: (value) => JSON.stringify(schema.parse(value)),
  });
