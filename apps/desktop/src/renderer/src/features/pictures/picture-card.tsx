import type { CommandOutput } from "@packages/core/commands";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@packages/ui/components/card";
import type { PictureState } from "../../../../shared/pictures";
import { PictureForm } from "./picture-form";
import { PictureProgress } from "./picture-progress";
import { usePictureState } from "./use-picture-state";

interface PictureCardProps {
  savedState: PictureState;
  stories: CommandOutput<"stories.list">;
}

export const PictureCard = ({ savedState, stories }: PictureCardProps) => {
  const state = usePictureState(savedState);

  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>Pictures</CardTitle>
        <CardDescription>
          Makes one test picture with whoever is chosen for pictures. With Google Flow, you press
          its button. Flow has its own limits, and Google may restrict an account that uses
          automation, so StoryPilot stops at the first warning.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <PictureForm isBusy={state.state === "working"} stories={stories} />
        <PictureProgress state={state} />
      </CardContent>
    </Card>
  );
};
