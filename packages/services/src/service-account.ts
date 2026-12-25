import { z } from "zod";

const text = z.string().min(1);

const keyFileSchema = z
  // eslint-disable-next-line @typescript-eslint/naming-convention -- the field names of Google's key file
  .object({ client_email: z.email(), private_key: text.includes("PRIVATE KEY"), project_id: text })
  .transform((file) => ({
    email: file.client_email,
    key: file.private_key,
    project: file.project_id,
  }));
export type ServiceAccount = z.infer<typeof keyFileSchema>;

/** Reads the JSON key file of a Google Cloud service account. Undefined when it is not one. */
export const readServiceAccount = (json: string): ServiceAccount | undefined => {
  try {
    return keyFileSchema.safeParse(JSON.parse(json)).data;
  } catch {
    return undefined;
  }
};
