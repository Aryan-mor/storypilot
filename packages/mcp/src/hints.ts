import type { ToolAnnotations } from "@modelcontextprotocol/server";

interface Effect {
  /** Deletes, replaces, approves, costs credits or publishes. */
  isDestructive?: boolean;
  isIdempotent?: boolean;
  isReadOnly?: boolean;
  /** Asks or changes something outside of the app. */
  reachesOut?: boolean;
}

const hints = ({
  isDestructive = false,
  isIdempotent = false,
  isReadOnly = false,
  reachesOut = false,
}: Effect): ToolAnnotations => ({
  destructiveHint: isDestructive,
  idempotentHint: isIdempotent,
  openWorldHint: reachesOut,
  readOnlyHint: isReadOnly,
});

export const READ = hints({ isIdempotent: true, isReadOnly: true });
export const ASK_OUTSIDE = hints({ isIdempotent: true, isReadOnly: true, reachesOut: true });
export const CHANGE = hints({});
export const CHANGE_OUTSIDE = hints({ reachesOut: true });
export const STOP = hints({ isIdempotent: true });
export const APPROVE = hints({ isDestructive: true, isIdempotent: true });
export const DISCARD = hints({ isDestructive: true, isIdempotent: true });
/** Costs credits of the user's service and replaces what is there. */
export const SPEND = hints({ isDestructive: true, reachesOut: true });
export const PUBLISH = hints({ isDestructive: true, reachesOut: true });
