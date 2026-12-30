import { useEffect, useState } from "react";
import type { DialogControl } from "@/components/dialog-control";
import { FormDialog } from "@/components/form-dialog";
import { AccountsForm } from "@/features/accounts/accounts-form";
import type { Accounts } from "../../../../shared/accounts";

/** Read when the dialog opens, so that it shows the list as it is now. */
const SavedAccounts = () => {
  const [saved, setSaved] = useState<Accounts>();

  useEffect(() => {
    void window.storypilot.accounts.read().then(setSaved);
  }, []);

  return saved ? <AccountsForm saved={saved} /> : null;
};

export const TabgateAccounts = ({ control }: { control: DialogControl }) => (
  <FormDialog
    control={control}
    description="StoryPilot asks tabgate to use only these accounts. tabgate's own list always wins."
    title="Google accounts"
  >
    {() => <SavedAccounts />}
  </FormDialog>
);
