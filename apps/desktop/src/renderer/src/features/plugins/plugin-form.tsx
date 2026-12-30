import { useState } from "react";
import { ProblemText } from "@/components/problem-text";
import { TestConnection } from "@/features/services/test-connection";
import { problemOf } from "@/lib/command-result";
import { useSaving } from "@/lib/use-saving";
import type { PluginField } from "@packages/services/service-types";
import { Button } from "@packages/ui/components/button";
import type {
  PluginFormInput,
  PluginFormResult,
  PluginForm as SavedForm,
} from "../../../../shared/services";
import { PluginFieldInput } from "./plugin-field";

interface PluginFormProps {
  fields: readonly PluginField[];
  pluginId: string;
  saved: SavedForm;
}

export const PluginForm = ({ fields, pluginId, saved }: PluginFormProps) => {
  const [values, setValues] = useState(saved.values);
  const [savedSecrets, setSavedSecrets] = useState(saved.savedSecrets);
  const [notice, setNotice] = useState("");
  const [removeProblem, setRemoveProblem] = useState("");

  const save = async (input: PluginFormInput, done: string): Promise<PluginFormResult> => {
    const result = await window.storypilot.services.savePluginForm(pluginId, input);
    setNotice(result.ok ? done : "");
    if (result.ok) {
      setSavedSecrets(result.savedSecrets);
    }
    return result;
  };

  const saving = useSaving(async () => {
    setRemoveProblem("");
    const result = await save(values, "Saved.");
    if (result.ok) {
      // As it was saved: trimmed, and without the secrets, which need not stay in the page.
      setValues(result.values);
    }
    return problemOf(result);
  });

  const remove = async (key: string): Promise<void> => {
    // The other fields keep what is typed in them.
    setRemoveProblem(problemOf(await save({ [key]: null }, "Removed.")));
  };

  return (
    <form className="space-y-4" onSubmit={saving.submit}>
      {fields.map((field) => (
        <PluginFieldInput
          field={field}
          isSaved={savedSecrets.includes(field.key)}
          key={field.key}
          onChange={(value) => {
            setValues((current) => ({ ...current, [field.key]: value }));
            setNotice("");
          }}
          onRemoveSecret={() => {
            void remove(field.key);
          }}
          value={values[field.key] ?? ""}
        />
      ))}
      <ProblemText problem={removeProblem || saving.problem} />
      <div className="flex flex-wrap items-start gap-3">
        <Button disabled={saving.isSaving} type="submit">
          Save
        </Button>
        <TestConnection input={{ kind: "plugin", pluginId, values }} key={JSON.stringify(values)} />
        <p className="text-sm text-muted-foreground" role="status">
          {notice}
        </p>
      </div>
    </form>
  );
};
