import { useRouter } from "@tanstack/react-router";
import { BookOpenText } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ActionMenu } from "@/components/action-menu";
import { EmptyState } from "@/components/empty-state";
import { FormDialogButton } from "@/components/form-dialog-button";
import { OptionField } from "@/components/option-field";
import { ProblemText } from "@/components/problem-text";
import { PageHeader } from "@/layout/page-header";
import { problemOf } from "@/lib/command-result";
import { HELPER_SKILLS } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";
import {
  HELPER_SKILL_CATEGORIES,
  type HelperSkillCategory,
} from "@packages/db/helper-skills/categories";
import { Badge } from "@packages/ui/components/badge";
import { Button } from "@packages/ui/components/button";
import { Card, CardContent } from "@packages/ui/components/card";
import { Checkbox } from "@packages/ui/components/checkbox";
import { Label } from "@packages/ui/components/label";
import { Switch } from "@packages/ui/components/switch";
import { useSkillActions, type SkillView } from "./skill-actions";
import { SkillForm } from "./skill-form";
import { CATEGORY_TITLES } from "./skill-titles";

const ALL_STORIES = "__all__";
const ALL_CATEGORIES = "all";

type CategoryFilter = HelperSkillCategory | typeof ALL_CATEGORIES;

interface HelperSkillsPageProps {
  initialSkills: CommandOutput<"helperSkills.list">;
  stories: CommandOutput<"stories.list">;
}

const NewSkill = ({
  activeStoryId,
  activeStoryTitle,
  onChanged,
}: {
  activeStoryId: string | undefined;
  activeStoryTitle: string | undefined;
  onChanged: () => Promise<void>;
}) => {
  const [onlyThisStory, setOnlyThisStory] = useState(false);

  return (
    <FormDialogButton
      buttonText="New skill"
      description="Write reusable production rules or guides in markdown. Prompts and agents load enabled skills for the matching category."
      title="New skill"
    >
      {(finish) => (
        <div className="space-y-4">
          {activeStoryId && activeStoryTitle ? (
            <div className="flex items-center gap-2">
              <Checkbox
                checked={onlyThisStory}
                id="skill-only-this-story"
                onCheckedChange={(checked) => {
                  setOnlyThisStory(checked === true);
                }}
              />
              <Label className="text-sm font-normal" htmlFor="skill-only-this-story">
                Only for <bdi>{activeStoryTitle}</bdi>
              </Label>
            </div>
          ) : null}
          <SkillForm
            firstText={{ body: "", description: "", name: "" }}
            onSubmit={async (skill) => {
              const result = await window.storypilot.run("helperSkills.create", {
                ...skill,
                ...(activeStoryId && onlyThisStory ? { storyId: activeStoryId } : {}),
              });
              await onChanged();
              return finish(problemOf(result));
            }}
            submitText="Create skill"
          />
        </div>
      )}
    </FormDialogButton>
  );
};

export const HelperSkillsPage = ({ initialSkills, stories }: HelperSkillsPageProps) => {
  const router = useRouter();
  const [selectedStory, setSelectedStory] = useState<string>(ALL_STORIES);
  const [category, setCategory] = useState<CategoryFilter>(ALL_CATEGORIES);
  const [storySkills, setStorySkills] = useState<readonly SkillView[]>(initialSkills);
  const [problem, setProblem] = useState("");
  const [busySlug, setBusySlug] = useState<string>();

  const activeStoryId = selectedStory === ALL_STORIES ? undefined : selectedStory;
  const activeStory = activeStoryId ? stories.find(({ id }) => id === activeStoryId) : undefined;
  const skills = activeStoryId === undefined ? initialSkills : storySkills;

  const loadSkills = useCallback(async (storyId: string | undefined): Promise<void> => {
    if (storyId === undefined) {
      return;
    }
    const result = await window.storypilot.run("helperSkills.list", { storyId });
    if (result.ok) {
      setStorySkills(result.value);
      setProblem("");
    } else {
      setProblem(result.problem);
    }
  }, []);

  useEffect(() => {
    if (activeStoryId === undefined) {
      return;
    }
    let isStale = false;
    void window.storypilot.run("helperSkills.list", { storyId: activeStoryId }).then((result) => {
      if (isStale) {
        return;
      }
      if (result.ok) {
        setStorySkills(result.value);
        setProblem("");
      } else {
        setProblem(result.problem);
      }
    });
    return () => {
      isStale = true;
    };
  }, [activeStoryId]);

  const reload = useCallback(async (): Promise<void> => {
    await router.invalidate();
    await loadSkills(activeStoryId);
  }, [activeStoryId, loadSkills, router]);

  const toggleSkill = async (skill: SkillView, enabled: boolean): Promise<void> => {
    setBusySlug(skill.slug);
    const result = await window.storypilot.run("helperSkills.setEnabled", {
      enabled,
      slug: skill.slug,
      ...(activeStoryId ? { storyId: activeStoryId } : {}),
    });
    setBusySlug(undefined);
    setProblem(problemOf(result));
    await reload();
  };

  const actionsOf = useSkillActions({
    activeStoryId,
    onChanged: reload,
    onProblem: setProblem,
  });

  const shown =
    category === ALL_CATEGORIES ? skills : skills.filter((skill) => skill.category === category);

  const storyOptions = [ALL_STORIES, ...stories.map(({ id }) => id)];
  const storyTitleOf = (option: string): string => {
    if (option === ALL_STORIES) {
      return "All stories";
    }
    return stories.find(({ id }) => id === option)?.title ?? "Unknown story";
  };

  return (
    <>
      <PageHeader
        action={
          <NewSkill
            activeStoryId={activeStoryId}
            activeStoryTitle={activeStory?.title}
            onChanged={reload}
          />
        }
        summary={HELPER_SKILLS.summary}
        title={HELPER_SKILLS.title}
      />

      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="w-64">
            <OptionField
              hint={
                activeStoryId
                  ? "Switches change this story only and override all stories."
                  : "Switches change the default for every story."
              }
              label="Applies to"
              onChange={setSelectedStory}
              options={storyOptions}
              titleOf={storyTitleOf}
              value={selectedStory}
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Button
              onClick={() => {
                setCategory(ALL_CATEGORIES);
              }}
              size="sm"
              variant={category === ALL_CATEGORIES ? "default" : "outline"}
            >
              All
            </Button>
            {HELPER_SKILL_CATEGORIES.map((item) => (
              <Button
                key={item}
                onClick={() => {
                  setCategory(item);
                }}
                size="sm"
                variant={category === item ? "default" : "outline"}
              >
                {CATEGORY_TITLES[item]}
              </Button>
            ))}
          </div>
        </div>

        <ProblemText problem={problem} />

        {shown.length === 0 ? (
          <EmptyState
            action={
              <Button
                onClick={() => {
                  setCategory(ALL_CATEGORIES);
                }}
                size="sm"
                variant="outline"
              >
                Show all categories
              </Button>
            }
            icon={BookOpenText}
          >
            No skills in this category yet.
          </EmptyState>
        ) : (
          <ul className="space-y-3">
            {shown.map((skill) => {
              const scopeLabel = activeStoryId
                ? `${skill.name} for ${activeStory?.title ?? "this story"}`
                : `${skill.name} for all stories`;
              return (
                <li key={skill.slug}>
                  <Card className="py-4 shadow-panel">
                    <CardContent className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-medium" dir="auto">
                            {skill.name}
                          </h2>
                          <Badge variant={skill.source === "builtin" ? "secondary" : "outline"}>
                            {skill.source === "builtin"
                              ? `Built-in v${String(skill.version)}`
                              : "Yours"}
                          </Badge>
                          <Badge variant="outline">{CATEGORY_TITLES[skill.category]}</Badge>
                          {skill.scope === "story" ? (
                            <Badge variant="outline">This story only</Badge>
                          ) : null}
                          {activeStoryId && skill.enabledForStory !== null ? (
                            <Badge variant="outline">
                              {skill.enabledForStory ? "On for this story" : "Off for this story"}
                            </Badge>
                          ) : null}
                          {skill.checks.length > 0 ? (
                            <Badge variant="outline">Import check</Badge>
                          ) : null}
                        </div>
                        <p className="text-sm text-muted-foreground" dir="auto">
                          {skill.description}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Switch
                          aria-label={`Enable ${scopeLabel}`}
                          checked={skill.enabled}
                          disabled={busySlug === skill.slug}
                          onCheckedChange={(checked) => {
                            void toggleSkill(skill, checked);
                          }}
                        />
                        <ActionMenu actions={actionsOf(skill)} name={skill.name} />
                      </div>
                    </CardContent>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
};
