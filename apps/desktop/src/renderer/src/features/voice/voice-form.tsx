import { useState, type SyntheticEvent } from "react";
import { Field } from "@/components/field";
import { OptionField } from "@/components/option-field";
import { Button } from "@packages/ui/components/button";
import { Input } from "@packages/ui/components/input";
import { Textarea } from "@packages/ui/components/textarea";
import { VOICE_SERVICES, type VoiceService } from "@packages/voice/services";
import type { VoiceDetails, VoiceInput } from "../../../../shared/voice";
import { SERVICE_DETAILS } from "./service-details";

const SAVED_KEY_TEXT = "Saved. Leave empty to keep it.";

const emptyInput = (service: VoiceService): VoiceInput => {
  const { modelId, voice } = SERVICE_DETAILS[service];
  return { baseUrl: "", modelId, secret: "", service, voice };
};

interface VoiceFormProps {
  onSaved: (details: VoiceDetails) => void;
  saved: undefined | VoiceDetails;
}

export const VoiceForm = ({ onSaved, saved }: VoiceFormProps) => {
  const [input, setInput] = useState<VoiceInput>(() =>
    saved ? { ...saved, secret: "" } : emptyInput("google"),
  );
  const [problem, setProblem] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const { keyHint, keyLabel } = SERVICE_DETAILS[input.service];
  const keyPlaceholder = saved?.service === input.service ? SAVED_KEY_TEXT : undefined;

  const change = (part: Partial<VoiceInput>): void => {
    setInput((current) => ({ ...current, ...part }));
  };

  const changeService = (service: VoiceService): void => {
    setProblem("");
    setInput(saved?.service === service ? { ...saved, secret: "" } : emptyInput(service));
  };

  const save = async (): Promise<void> => {
    setIsSaving(true);
    const result = await window.storypilot.voice.save(input);
    setIsSaving(false);
    setProblem(result.ok ? "" : result.problem);
    if (result.ok) {
      const { secret: _secret, ...details } = input;
      setInput({ ...details, secret: "" });
      onSaved(details);
    }
  };

  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    void save();
  };

  return (
    <form className="space-y-5" onSubmit={submit}>
      <OptionField
        label="Service"
        onChange={changeService}
        options={VOICE_SERVICES}
        titleOf={(service) => SERVICE_DETAILS[service].title}
        value={input.service}
      />
      {input.service === "custom" ? (
        <Field hint="The part before /audio/speech." label="Address">
          {({ hintId, id }) => (
            <Input
              aria-describedby={hintId}
              id={id}
              onChange={(event) => {
                change({ baseUrl: event.target.value });
              }}
              placeholder="http://localhost:8880/v1"
              value={input.baseUrl}
            />
          )}
        </Field>
      ) : null}
      <Field hint={keyHint} label={keyLabel}>
        {({ hintId, id }) => {
          const props = {
            "aria-describedby": hintId,
            autoComplete: "off",
            id,
            onChange: (event: { target: { value: string } }) => {
              change({ secret: event.target.value });
            },
            placeholder: keyPlaceholder,
            spellCheck: false,
            value: input.secret,
          };
          return input.service === "vertex" ? (
            <Textarea {...props} className="max-h-40 font-mono text-xs" />
          ) : (
            <Input {...props} type="password" />
          );
        }}
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Model">
          {({ id }) => (
            <Input
              id={id}
              onChange={(event) => {
                change({ modelId: event.target.value });
              }}
              spellCheck={false}
              value={input.modelId}
            />
          )}
        </Field>
        <Field label="Voice">
          {({ id }) => (
            <Input
              id={id}
              onChange={(event) => {
                change({ voice: event.target.value });
              }}
              spellCheck={false}
              value={input.voice}
            />
          )}
        </Field>
      </div>
      {problem ? (
        <p className="text-sm text-destructive" role="alert">
          {problem}
        </p>
      ) : null}
      <Button disabled={isSaving} type="submit">
        Save
      </Button>
    </form>
  );
};
