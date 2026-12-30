import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { FormDialogButton } from "@/components/form-dialog-button";
import { ItemList, ItemRow } from "@/components/item-list";
import { ProblemText } from "@/components/problem-text";
import { TestConnection } from "@/features/services/test-connection";
import { PageHeader } from "@/layout/page-header";
import { problemOf } from "@/lib/command-result";
import { ACCOUNTS } from "@/sections";
import { Button } from "@packages/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@packages/ui/components/card";
import type { PostizInput, PostizView } from "../../../../shared/publish";
import { ConnectForm } from "./connect-form";
import { DisconnectForm } from "./disconnect-form";
import { PLATFORM_TITLES } from "./post-labels";

const COSTS = [
  "Postiz Cloud costs money each month. Its apps for Instagram and YouTube are ready, and it posts while this computer is off.",
  "A Postiz on your own server needs your own Meta and Google apps.",
  "A Postiz on this computer also needs those, and public storage such as R2 for Instagram. It does not post while the computer is off.",
];

export const ChannelsPage = ({ saved }: { saved: PostizView }) => {
  const router = useRouter();
  const reload = (): Promise<void> => router.invalidate();
  const [problem, setProblem] = useState("");
  const { address, channels, isConnected } = saved;

  const connect = async (input: PostizInput): Promise<string> => {
    const result = await window.storypilot.publish.connect(input);
    await reload();
    return problemOf(result);
  };

  return (
    <>
      <PageHeader summary={ACCOUNTS.summary} title={ACCOUNTS.title} />
      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle>Postiz</CardTitle>
          <CardDescription>
            {isConnected
              ? `Connected to ${address || "Postiz Cloud"}. The key is encrypted on this computer.`
              : "StoryPilot posts through Postiz, a scheduler for social media."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {isConnected ? (
            <>
              <ProblemText problem={saved.problem || problem} />
              {channels.length > 0 ? (
                <ItemList>
                  {channels.map(({ id, isOff, name, platform }) => (
                    <ItemRow
                      actions={null}
                      detail={`${PLATFORM_TITLES[platform]}${isOff ? ", switched off in Postiz" : ""}`}
                      key={id}
                      title={name}
                    />
                  ))}
                </ItemList>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No Instagram or YouTube channel is connected in Postiz yet.
                </p>
              )}
              <div className="flex flex-wrap gap-3">
                <Button
                  onClick={() => {
                    void window.storypilot.publish.openPostiz().then((result) => {
                      setProblem(problemOf(result));
                    });
                  }}
                >
                  Add a channel
                </Button>
                <Button
                  onClick={() => {
                    void reload();
                  }}
                  variant="outline"
                >
                  Refresh
                </Button>
                <FormDialogButton
                  buttonText="Change"
                  description="The new address or key has to show the channels of waiting posts."
                  title="Change Postiz"
                  variant="ghost"
                >
                  {(finish) => (
                    <ConnectForm
                      onSubmit={async (input) => finish(await connect(input))}
                      savedAddress={address}
                    />
                  )}
                </FormDialogButton>
                <TestConnection input={{ kind: "postiz" }} />
                <FormDialogButton
                  buttonText="Disconnect"
                  description="StoryPilot forgets the address and the key."
                  title="Disconnect Postiz"
                  variant="ghost"
                >
                  {(finish) => <DisconnectForm finish={finish} onChanged={reload} />}
                </FormDialogButton>
              </div>
            </>
          ) : (
            <>
              <ConnectForm onSubmit={connect} savedAddress="" />
              <ul className="list-disc space-y-1 ps-5 text-sm text-pretty text-muted-foreground">
                {COSTS.map((cost) => (
                  <li key={cost}>{cost}</li>
                ))}
              </ul>
            </>
          )}
        </CardContent>
      </Card>
    </>
  );
};
