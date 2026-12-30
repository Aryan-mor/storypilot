import type { ReactNode } from "react";
import { ProblemText } from "@/components/problem-text";
import type { DoorStatus } from "@packages/mcp/door/keyed-door";
import { Button } from "@packages/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@packages/ui/components/card";

interface DoorCardProps {
  /** Shown while it is on. */
  children: ReactNode;
  description: string;
  isBusy: boolean;
  /** Shown first, on or off. */
  notice?: ReactNode;
  onTurnOff: () => void;
  onTurnOn: () => void;
  status: DoorStatus;
  title: string;
}

/** A way into the app for other programs, which the user turns on and off. */
export const DoorCard = ({
  children,
  description,
  isBusy,
  notice,
  onTurnOff,
  onTurnOn,
  status,
  title,
}: DoorCardProps) => (
  <Card className="max-w-xl">
    <CardHeader>
      <CardTitle>{title}</CardTitle>
      <CardDescription>{description}</CardDescription>
      {status.state === "off" ? null : (
        <CardAction>
          <Button disabled={isBusy} onClick={onTurnOff} size="sm" variant="ghost">
            Turn off
          </Button>
        </CardAction>
      )}
    </CardHeader>
    <CardContent className="space-y-4">
      {notice}
      {status.state === "unavailable" ? <ProblemText problem={status.problem} /> : null}
      {status.state === "on" ? (
        children
      ) : (
        <Button disabled={isBusy} onClick={onTurnOn} variant="outline">
          {status.state === "off" ? "Turn on" : "Try again"}
        </Button>
      )}
    </CardContent>
  </Card>
);
