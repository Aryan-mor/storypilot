import { useEffect, useState } from "react";
import { ProblemText } from "@/components/problem-text";
import type { CommandOutput } from "@packages/core/commands";

type Skill = CommandOutput<"helperSkills.get">;

/** Reads one skill with its text, which the list leaves out. */
export const useSkill = (slug: string): { problem: string; skill: Skill | undefined } => {
  const [state, setState] = useState<{ problem: string; skill: Skill | undefined }>({
    problem: "",
    skill: undefined,
  });

  useEffect(() => {
    let isStale = false;
    void window.storypilot.run("helperSkills.get", { slug }).then((result) => {
      if (!isStale) {
        setState(
          result.ok
            ? { problem: "", skill: result.value }
            : { problem: result.problem, skill: undefined },
        );
      }
    });
    return () => {
      isStale = true;
    };
  }, [slug]);

  return state;
};

/** The text of a skill, as written. */
export const SkillBody = ({ slug }: { slug: string }) => {
  const { problem, skill } = useSkill(slug);
  if (problem) {
    return <ProblemText problem={problem} />;
  }
  if (!skill) {
    return <p className="text-sm text-muted-foreground">Loading…</p>;
  }
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{skill.description}</p>
      <pre
        className="max-h-96 overflow-y-auto rounded-md border bg-muted p-3 font-sans text-sm leading-relaxed break-words whitespace-pre-wrap"
        dir="auto"
      >
        {skill.body}
      </pre>
      {skill.checks.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          Checks on import: {skill.checks.join(", ")}.
        </p>
      ) : null}
    </div>
  );
};
