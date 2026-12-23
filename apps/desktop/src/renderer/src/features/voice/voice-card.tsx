import { useState } from "react";
import { Button } from "@packages/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@packages/ui/components/card";
import type { VoiceDetails } from "../../../../shared/voice";
import { VoiceForm } from "./voice-form";
import { VoiceSample } from "./voice-sample";

interface VoiceCardProps {
  savedVoice: undefined | VoiceDetails;
}

export const VoiceCard = ({ savedVoice }: VoiceCardProps) => {
  const [saved, setSaved] = useState(savedVoice);

  const remove = async (): Promise<void> => {
    await window.storypilot.voice.remove();
    setSaved(undefined);
  };

  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>Voice</CardTitle>
        <CardDescription>
          The service that speaks your stories. The key is encrypted on this computer.
        </CardDescription>
        {saved ? (
          <CardAction>
            <Button
              onClick={() => {
                void remove();
              }}
              size="sm"
              variant="ghost"
            >
              Remove key
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-6">
        <VoiceForm key={saved ? "saved" : "new"} onSaved={setSaved} saved={saved} />
        {saved ? <VoiceSample /> : null}
      </CardContent>
    </Card>
  );
};
