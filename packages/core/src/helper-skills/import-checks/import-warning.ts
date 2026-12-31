import type { ImportCheckId } from "./check-ids";

/** Something that looks wrong in an imported script. It is a hint: the script is saved anyway. */
export interface ImportWarning {
  character?: string;
  check: ImportCheckId;
  message: string;
  /** Where it starts. */
  sequenceId: string;
}
