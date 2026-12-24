/** How the video moves over the picture of a shot. `pan_left` goes from its right edge to its left. */
export const MOTIONS = ["push_in", "pan_left", "pan_right", "static"] as const;
export type Motion = (typeof MOTIONS)[number];
