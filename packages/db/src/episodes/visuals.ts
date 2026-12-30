/** What an episode is made of: its pictures with a moving camera, or a video of each shot. */
export const VISUALS = ["pictures", "video"] as const;
export type Visuals = (typeof VISUALS)[number];

export const DEFAULT_VISUALS: Visuals = "pictures";
