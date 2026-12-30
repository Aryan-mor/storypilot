import { useState } from "react";
import { Field } from "@/components/field";
import { OptionField } from "@/components/option-field";
import { ProblemText } from "@/components/problem-text";
import { useSaving } from "@/lib/use-saving";
import {
  MAX_COMMAND_LENGTH,
  MAX_SERVICE_NAME_LENGTH,
  SERVICE_TITLES,
  SERVICE_TYPES,
  type ServiceType,
} from "@packages/services/service-types";
import { Button } from "@packages/ui/components/button";
import { Input } from "@packages/ui/components/input";
import { Textarea } from "@packages/ui/components/textarea";
import type { ServiceInput, ServiceView } from "../../../../shared/services";
import { SERVICE_DETAILS } from "./service-details";
import { TestConnection } from "./test-connection";

const SAVED_KEY_TEXT = "Saved. Leave empty to keep it.";

const emptyInput = (type: ServiceType): ServiceInput => ({
  baseUrl: "",
  command: "",
  name: SERVICE_TITLES[type],
  secret: "",
  type,
});

interface ServiceFormProps {
  /** The service that is changed. Without one, a new one is added. */
  saved?: ServiceView;
  /** Returns the problem, or an empty text when it worked. */
  onSubmit: (input: ServiceInput) => Promise<string>;
}

export const ServiceForm = ({ saved, onSubmit }: ServiceFormProps) => {
  const [input, setInput] = useState<ServiceInput>(() =>
    saved ? { ...saved, secret: "" } : emptyInput("google"),
  );
  const { isSaving, problem, submit } = useSaving(() => onSubmit(input));
  const { keyHint, keyLabel } = SERVICE_DETAILS[input.type];
  const keepsKey = saved?.type === input.type && saved.baseUrl === input.baseUrl;

  const change = (part: Partial<ServiceInput>): void => {
    setInput((current) => ({ ...current, ...part }));
  };

  /** A name that the user did not type follows the type. */
  const changeType = (type: ServiceType): void => {
    const isDefaultName = input.name === SERVICE_TITLES[input.type];
    change({ name: isDefaultName ? SERVICE_TITLES[type] : input.name, secret: "", type });
  };

  return (
    <form className="space-y-4" onSubmit={submit}>
      <OptionField
        label="Type"
        onChange={changeType}
        options={SERVICE_TYPES}
        titleOf={(type) => SERVICE_TITLES[type]}
        value={input.type}
      />
      <Field label="Name">
        {({ id }) => (
          <Input
            dir="auto"
            id={id}
            maxLength={MAX_SERVICE_NAME_LENGTH}
            onChange={(event) => {
              change({ name: event.target.value });
            }}
            value={input.name}
          />
        )}
      </Field>
      {input.type === "command" ? (
        <Field
          hint="Runs a program, such as a coding agent, in an empty folder, with the request as its input. It can do everything you can."
          label="Command line"
        >
          {({ hintId, id }) => (
            <Input
              aria-describedby={hintId}
              className="font-mono"
              id={id}
              maxLength={MAX_COMMAND_LENGTH}
              onChange={(event) => {
                change({ command: event.target.value });
              }}
              spellCheck={false}
              value={input.command}
            />
          )}
        </Field>
      ) : null}
      {input.type === "custom" ? (
        <Field
          hint="An OpenAI-style address: the part before /chat/completions, /images or /audio."
          label="Address"
        >
          {({ hintId, id }) => (
            <Input
              aria-describedby={hintId}
              id={id}
              onChange={(event) => {
                change({ baseUrl: event.target.value });
              }}
              placeholder="http://localhost:1234/v1"
              value={input.baseUrl}
            />
          )}
        </Field>
      ) : null}
      {input.type === "command" ? null : (
        <Field hint={keyHint} label={keyLabel}>
          {({ hintId, id }) => {
            const props = {
              "aria-describedby": hintId,
              autoComplete: "off",
              id,
              onChange: (event: { target: { value: string } }) => {
                change({ secret: event.target.value });
              },
              placeholder: keepsKey ? SAVED_KEY_TEXT : undefined,
              spellCheck: false,
              value: input.secret,
            };
            return input.type === "vertex" ? (
              <Textarea {...props} className="max-h-40 font-mono text-xs" />
            ) : (
              <Input {...props} type="password" />
            );
          }}
        </Field>
      )}
      <ProblemText problem={problem} />
      <div className="flex flex-wrap items-start gap-3">
        <Button disabled={isSaving} type="submit">
          {saved ? "Save" : "Add"}
        </Button>
        <TestConnection
          input={{ input: saved ? { ...input, id: saved.id } : input, kind: "draft" }}
          key={JSON.stringify(input)}
        />
      </div>
    </form>
  );
};
