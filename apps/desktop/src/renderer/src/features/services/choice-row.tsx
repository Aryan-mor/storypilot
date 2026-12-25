import { useState } from "react";
import { Field } from "@/components/field";
import { OptionField } from "@/components/option-field";
import { ProblemText } from "@/components/problem-text";
import { problemOf } from "@/lib/command-result";
import { useSaving } from "@/lib/use-saving";
import {
  BUILT_IN_SERVICES,
  MAX_MODEL_LENGTH,
  needsModel,
  pluginServiceId,
  WORKS_OF,
  type ServiceType,
  type Work,
} from "@packages/services/service-types";
import { Button } from "@packages/ui/components/button";
import { Input } from "@packages/ui/components/input";
import type { Choice, ServicesView } from "../../../../shared/services";
import { SERVICE_DETAILS, WORK_TITLES } from "./service-details";

/** Only voice can be left without a choice. */
const NOBODY = "none";

interface Performer {
  id: string;
  name: string;
  /** Set for a saved service that is told which model to use. */
  type?: ServiceType;
}

/** The saved services and installed plugins that can do the work. */
const performersFor = (work: Work, { plugins, services }: ServicesView): Performer[] => {
  const canDo = (works: readonly Work[]) => works.includes(work);
  return [
    ...services
      .filter(({ type }) => canDo(WORKS_OF[type]))
      .map(({ id, name, type }) => ({ id, name, type: needsModel(type) ? type : undefined })),
    ...plugins
      .filter(({ makes }) => canDo(makes))
      .map(({ id, name }) => ({ id: pluginServiceId(id), name })),
  ];
};

const startingChoice = (work: Work, serviceId: string, type?: ServiceType): Choice => {
  if (!type) {
    return { modelId: "", serviceId };
  }
  const { models, voice } = SERVICE_DETAILS[type];
  return { modelId: models[work], serviceId, voice: work === "voice" ? voice : undefined };
};

interface ModelFieldProps {
  label: string;
  onChange: (value: string) => void;
  value: string;
}

const ModelField = ({ label, onChange, value }: ModelFieldProps) => (
  <Field label={label}>
    {({ id }) => (
      <Input
        id={id}
        maxLength={MAX_MODEL_LENGTH}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        spellCheck={false}
        value={value}
      />
    )}
  </Field>
);

interface ChoiceRowProps {
  onChanged: () => Promise<void>;
  view: ServicesView;
  work: Work;
}

export const ChoiceRow = ({ onChanged, view, work }: ChoiceRowProps) => {
  const saved = view.choices[work] ?? { modelId: "", serviceId: NOBODY };
  /** What the user changed and did not save yet. */
  const [draft, setDraft] = useState<Choice>();
  const [notice, setNotice] = useState("");

  const builtIns = BUILT_IN_SERVICES.filter((builtIn) => builtIn.work === work);
  const able = performersFor(work, view);
  const options = [
    ...(work === "voice" ? [NOBODY] : []),
    ...builtIns.map(({ id }) => id),
    ...able.map(({ id }) => id),
  ];
  // A draft can name a service that was deleted meanwhile.
  const choice = draft && options.includes(draft.serviceId) ? draft : saved;
  const takesModel = able.find(({ id }) => id === choice.serviceId)?.type !== undefined;

  const titleOf = (option: string): string =>
    [...builtIns, ...able].find(({ id }) => id === option)?.name ?? "None yet";

  const change = (next: Choice | undefined): void => {
    setDraft(next);
    setNotice("");
  };

  const chooseService = (serviceId: string): void => {
    const next = able.find(({ id }) => id === serviceId);
    change(serviceId === saved.serviceId ? undefined : startingChoice(work, serviceId, next?.type));
  };

  const { isSaving, problem, submit } = useSaving(async () => {
    const chosen = choice.serviceId === NOBODY ? undefined : choice;
    const result = await window.storypilot.services.choose(work, chosen);
    await onChanged();
    if (result.ok) {
      change(undefined);
      setNotice("Saved.");
    }
    return problemOf(result);
  });

  return (
    <form aria-label={WORK_TITLES[work]} className="space-y-3" onSubmit={submit}>
      <OptionField
        label={WORK_TITLES[work]}
        onChange={chooseService}
        options={options}
        titleOf={titleOf}
        value={choice.serviceId}
      />
      {takesModel ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <ModelField
            label={`${WORK_TITLES[work]} model`}
            onChange={(modelId) => {
              change({ ...choice, modelId });
            }}
            value={choice.modelId}
          />
          {work === "voice" ? (
            <ModelField
              label="Voice name"
              onChange={(voice) => {
                change({ ...choice, voice });
              }}
              value={choice.voice ?? ""}
            />
          ) : null}
        </div>
      ) : null}
      <ProblemText problem={problem} />
      <div className="flex items-center gap-3">
        <Button disabled={isSaving} size="sm" type="submit" variant="outline">
          Save {WORK_TITLES[work].toLowerCase()}
        </Button>
        <p className="text-sm text-muted-foreground" role="status">
          {notice}
        </p>
      </div>
    </form>
  );
};
