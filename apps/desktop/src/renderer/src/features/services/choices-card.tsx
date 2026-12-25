import { WORKS } from "@packages/services/service-types";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@packages/ui/components/card";
import type { ServicesView } from "../../../../shared/services";
import { ChoiceRow } from "./choice-row";

interface ChoicesCardProps {
  onChanged: () => Promise<void>;
  view: ServicesView;
}

export const ChoicesCard = ({ onChanged, view }: ChoicesCardProps) => (
  <Card className="max-w-xl">
    <CardHeader>
      <CardTitle>Who does what</CardTitle>
      <CardDescription>
        A service with a key costs money for each picture or script, also with &quot;Make all&quot;.
        The free key of Google AI Studio makes no pictures.
      </CardDescription>
    </CardHeader>
    <CardContent className="divide-y [&>*]:py-4 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0">
      {WORKS.map((work) => (
        <ChoiceRow key={work} onChanged={onChanged} view={view} work={work} />
      ))}
    </CardContent>
  </Card>
);
