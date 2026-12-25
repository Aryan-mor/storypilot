import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@packages/ui/components/card";
import { VoiceSample } from "./voice-sample";

export const VoiceCard = () => (
  <Card className="max-w-xl">
    <CardHeader>
      <CardTitle>Voice</CardTitle>
      <CardDescription>Hear the voice that is chosen for your stories.</CardDescription>
    </CardHeader>
    <CardContent>
      <VoiceSample />
    </CardContent>
  </Card>
);
