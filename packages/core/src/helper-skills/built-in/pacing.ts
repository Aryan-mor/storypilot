import { defineBuiltIn } from "./define-built-in";

export const PACING_SKILL = defineBuiltIn({
  body: `- No dead air: no stretch without dialogue, vocal reaction or SFX over 3-4 s (target <=3.5 s), checked across cuts and into the end card. Mark beats as [SFX: ...] or [VOCAL: ...].
- Fast style: little narrator, more motion, fast dialogue in short sentences. Shorten wide exterior shots (3-4 s) with SFX.
- Episodes run 60-120 s (soft target 100-120 s). Cut silent holds before story beats.
- Import warns about any run with no spoken line longer than 4 s.`,
  category: "script",
  checks: ["silent-stretch"],
  description: "Use when you decide how long a shot, a silent moment or a whole episode is.",
  name: "Pacing: no long silence",
  slug: "pacing-no-long-silence",
});
