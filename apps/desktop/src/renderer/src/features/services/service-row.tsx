import { useState } from "react";
import { FormDialog } from "@/components/form-dialog";
import { problemOf } from "@/lib/command-result";
import { SERVICE_TITLES, WORKS_OF } from "@packages/services/service-types";
import type { ServiceInput, ServicesView, ServiceView } from "../../../../shared/services";
import { PerformerRow } from "./performer-row";
import { listOf } from "./service-details";
import { ServiceForm } from "./service-form";

interface ServiceRowProps {
  choices: ServicesView["choices"];
  onChanged: () => Promise<void>;
  service: ServiceView;
}

export const ServiceRow = ({ choices, onChanged, service }: ServiceRowProps) => {
  const { id, name, type } = service;
  const [savedAt, setSavedAt] = useState(0);

  const save = async (input: ServiceInput): Promise<string> => {
    const result = await window.storypilot.services.save({ ...input, id });
    if (result.ok) {
      setSavedAt((current) => current + 1);
    }
    await onChanged();
    return problemOf(result);
  };

  const remove = async (): Promise<string> => {
    const result = await window.storypilot.services.remove(id);
    await onChanged();
    return problemOf(result);
  };

  return (
    <PerformerRow
      choices={choices}
      detail={`${SERVICE_TITLES[type]}. Can do: ${listOf(WORKS_OF[type])}.`}
      extraActions={[
        {
          dialog: (control) => (
            <FormDialog
              control={control}
              description="An empty key field keeps the saved key, while the type and address stay the same."
              title="Edit service"
            >
              {(finish) => (
                <ServiceForm
                  onSubmit={async (input) => finish(await save(input))}
                  saved={service}
                />
              )}
            </FormDialog>
          ),
          label: "Edit",
        },
      ]}
      lost={type === "command" ? "Its command is deleted." : "Its saved key is deleted."}
      name={name}
      onDelete={remove}
      resultKey={savedAt}
      serviceId={id}
    />
  );
};
