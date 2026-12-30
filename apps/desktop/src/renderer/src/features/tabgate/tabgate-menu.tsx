import { ActionMenu } from "@/components/action-menu";
import { ConfirmForm } from "@/components/confirm-form";
import { FormDialog } from "@/components/form-dialog";
import { problemOf } from "@/lib/command-result";
import { TabgateAccounts } from "./tabgate-accounts";

const disconnect = async (): Promise<string> =>
  problemOf(await window.storypilot.tabgate.disconnect());

export const TabgateMenu = ({ onOpenTabgate }: { onOpenTabgate: () => void }) => (
  <ActionMenu
    actions={[
      { dialog: (control) => <TabgateAccounts control={control} />, label: "Google accounts" },
      { label: "Open tabgate", run: onOpenTabgate },
      {
        dialog: (control) => (
          <FormDialog
            control={control}
            description="Its key is deleted here. You can connect again."
            title="Disconnect tabgate?"
          >
            {(finish) => (
              <ConfirmForm
                buttonText="Disconnect"
                onSubmit={async () => finish(await disconnect())}
              />
            )}
          </FormDialog>
        ),
        isDestructive: true,
        label: "Disconnect",
      },
    ]}
    name="tabgate"
  />
);
