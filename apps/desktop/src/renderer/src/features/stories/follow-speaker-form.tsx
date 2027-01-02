import { useState } from "react";
import { ProblemText } from "@/components/problem-text";
import { problemOf } from "@/lib/command-result";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@packages/ui/components/card";
import { Label } from "@packages/ui/components/label";
import { Switch } from "@packages/ui/components/switch";

interface FollowSpeakerFormProps {
  followSpeaker: boolean;
  onChanged: () => Promise<void>;
  storyId: string;
}

/** Turns on the camera that flies to whoever is speaking. */
export const FollowSpeakerForm = ({
  followSpeaker,
  onChanged,
  storyId,
}: FollowSpeakerFormProps) => {
  const [problem, setProblem] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const save = async (isOn: boolean): Promise<void> => {
    setIsSaving(true);
    try {
      const result = await window.storypilot.run("stories.setStyle", {
        followSpeaker: isOn,
        id: storyId,
      });
      setProblem(problemOf(result));
      await onChanged();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Camera</CardTitle>
        <CardDescription>
          The camera flies to the face of whoever is speaking, found on this computer. The video is
          made from the pictures, so Flow clips are left out. Episodes made of videos stay as they
          are.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="flex items-center gap-3">
          <Switch
            checked={followSpeaker}
            disabled={isSaving}
            id="follow-speaker"
            onCheckedChange={(isOn) => {
              void save(isOn);
            }}
          />
          <Label htmlFor="follow-speaker">Follow the speaker</Label>
        </div>
        <ProblemText problem={problem} />
      </CardContent>
    </Card>
  );
};
