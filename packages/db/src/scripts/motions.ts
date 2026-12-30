/** How the camera moves over the still picture of a shot. */
export const MOTIONS = ["static", "push_in", "punch_in", "pan_left", "pan_right"] as const;
export type Motion = (typeof MOTIONS)[number];
