import { problemOf } from "@/lib/command-result";
import { pluginServiceId, type PluginInfo } from "@packages/services/service-types";
import type { ServicesView } from "../../../../shared/services";
import { PerformerRow } from "./performer-row";
import { listOf } from "./service-details";

interface PluginRowProps {
  choices: ServicesView["choices"];
  onChanged: () => Promise<void>;
  plugin: PluginInfo;
}

export const PluginRow = ({ choices, onChanged, plugin }: PluginRowProps) => {
  const { id, makes, name, settings, version } = plugin;

  const remove = async (): Promise<string> => {
    const result = await window.storypilot.services.removePlugin(id);
    await onChanged();
    return problemOf(result);
  };

  return (
    <PerformerRow
      choices={choices}
      detail={`Plugin ${version}. Can do: ${listOf(makes)}.`}
      lost="Its installed files and saved settings are deleted."
      name={name}
      onDelete={remove}
      serviceId={pluginServiceId(id)}
      to={settings.length > 0 ? `/plugins/${id}` : undefined}
    />
  );
};
