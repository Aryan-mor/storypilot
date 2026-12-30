import { FormDialogButton } from "@/components/form-dialog-button";
import { ItemList, ItemRow } from "@/components/item-list";
import { ProblemText } from "@/components/problem-text";
import { problemOf } from "@/lib/command-result";
import { useSaving } from "@/lib/use-saving";
import { BUILT_IN_SERVICES } from "@packages/services/service-types";
import { Button } from "@packages/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@packages/ui/components/card";
import type { ServiceInput, ServicesView } from "../../../../shared/services";
import { PluginRow } from "./plugin-row";
import { BUILT_IN_DETAILS } from "./service-details";
import { ServiceForm } from "./service-form";
import { ServiceRow } from "./service-row";
import { TestConnection } from "./test-connection";

interface ServicesCardProps {
  onChanged: () => Promise<void>;
  view: ServicesView;
}

export const ServicesCard = ({ onChanged, view }: ServicesCardProps) => {
  const { choices, plugins, services } = view;

  const installing = useSaving(async () => {
    const result = await window.storypilot.services.installPlugin();
    await onChanged();
    return problemOf(result);
  });

  const add = async (input: ServiceInput): Promise<string> => {
    const result = await window.storypilot.services.save(input);
    await onChanged();
    return problemOf(result);
  };

  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>Services</CardTitle>
        <CardDescription>
          Who can do the work. Keys are encrypted on this computer. Test checks a service without
          saving.
        </CardDescription>
        <CardAction className="flex items-start gap-2">
          <form onSubmit={installing.submit}>
            <Button disabled={installing.isSaving} size="sm" type="submit" variant="outline">
              Install plugin
            </Button>
          </form>
          <FormDialogButton
            buttonText="Add service"
            description="A key, an address or a command. Choose what it does under Who does what."
            title="Add service"
          >
            {(finish) => <ServiceForm onSubmit={async (input) => finish(await add(input))} />}
          </FormDialogButton>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Not beside the button, where a long message would squeeze the header. */}
        <ProblemText problem={installing.problem} />
        <ItemList>
          {BUILT_IN_SERVICES.map(({ id, name }) => (
            <ItemRow
              actions={<TestConnection input={{ id, kind: "saved" }} />}
              detail={BUILT_IN_DETAILS[id]}
              key={id}
              title={name}
            />
          ))}
          {services.map((service) => (
            <ServiceRow
              choices={choices}
              key={service.id}
              onChanged={onChanged}
              service={service}
            />
          ))}
          {plugins.map((plugin) => (
            <PluginRow choices={choices} key={plugin.id} onChanged={onChanged} plugin={plugin} />
          ))}
        </ItemList>
      </CardContent>
    </Card>
  );
};
