/** How a shot frames its source picture at render time. */
export const FRAMINGS = ["wide", "medium", "closeup", "insert"] as const;
export type Framing = (typeof FRAMINGS)[number];

/** Who said who is seen speaking in a shot: the user, or the pass that writes the movements. */
export const ON_SCREEN_DECIDERS = ["movements", "person"] as const;
export type OnScreenDecider = (typeof ON_SCREEN_DECIDERS)[number];

/** Short sound effect triggered on a shot beat. */
export const SFX_KINDS = ["none", "whoosh", "footsteps", "door", "shock"] as const;
export type SfxKind = (typeof SFX_KINDS)[number];

/** Where somebody is in a scene, as seen by the viewer. */
export const SIDES = ["left", "center", "right"] as const;
export type Side = (typeof SIDES)[number];

/** Overall editing and camera energy of a story. */
export const STORY_PACES = ["standard", "fast"] as const;
export type StoryPace = (typeof STORY_PACES)[number];

/** Built-in background music bed looped quietly under speech. */
export const MUSIC_TRACKS = ["none", "tense", "orchestra"] as const;
export type MusicTrack = (typeof MUSIC_TRACKS)[number];

/** Visual treatment of burned-in subtitles. */
export const SUBTITLE_STYLES = ["outline", "band"] as const;
export type SubtitleStyle = (typeof SUBTITLE_STYLES)[number];
