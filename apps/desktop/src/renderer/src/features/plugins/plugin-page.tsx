import { listOf } from "@/features/services/service-details";
import { PageHeader } from "@/layout/page-header";
import type { PluginInfo } from "@packages/services/service-types";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@packages/ui/components/card";
import type { PluginForm as SavedForm } from "../../../../shared/services";
import { PluginForm } from "./plugin-form";

interface PluginPageProps {
  form: SavedForm;
  plugin: PluginInfo;
}

export const PluginPage = ({ form, plugin }: PluginPageProps) => (
  <>
    <PageHeader
      summary={`Plugin ${plugin.version}. Can do: ${listOf(plugin.makes)}. Choose it under Connections to give it work.`}
      title={plugin.name}
    />
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>Settings</CardTitle>
        <CardDescription>
          They are encrypted on this computer. The plugin gets them each time it runs.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <PluginForm fields={plugin.settings} pluginId={plugin.id} saved={form} />
      </CardContent>
    </Card>
  </>
);
