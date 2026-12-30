import { ActionMenu } from "@/components/action-menu";
import { DeleteDialog } from "@/components/delete-dialog";
import { ItemRow } from "@/components/item-list";
import { WORKS, type Work } from "@packages/services/service-types";
import type { ServicesView } from "../../../../shared/services";
import { listOf } from "./service-details";
import { TestConnection } from "./test-connection";

/** What happens to each work when its service or plugin is gone. */
const AFTER_DELETE = {
  chat: "Chat goes back to Gemini in Chrome.",
  picture: "Pictures go back to Google Flow in Chrome.",
  voice: "Voice is left without a choice.",
} as const satisfies Record<Work, string>;

const deleteText = (lost: string, choices: ServicesView["choices"], serviceId: string): string => {
  const used = WORKS.filter((work) => choices[work]?.serviceId === serviceId);
  const after =
    used.length === 0
      ? ["It is not chosen for any work."]
      : [`It is chosen for: ${listOf(used)}.`, ...used.map((work) => AFTER_DELETE[work])];
  return [lost, ...after].join(" ");
};

type Action = React.ComponentProps<typeof ActionMenu>["actions"][number];

interface PerformerRowProps {
  choices: ServicesView["choices"];
  detail: string;
  /** The actions before "Delete". */
  extraActions?: Action[];
  /** What is deleted with it, as the first sentence of the question. */
  lost: string;
  name: string;
  /** Returns the problem, or an empty text when it worked. */
  onDelete: () => Promise<string>;
  /** Changes after a save, so a previous test result is not kept. */
  resultKey?: number;
  serviceId: string;
  /** Its own page, if it has one. */
  to?: string | undefined;
}

/** A saved service or an installed plugin in the list. */
export const PerformerRow = ({
  choices,
  detail,
  extraActions = [],
  lost,
  name,
  onDelete,
  resultKey,
  serviceId,
  to,
}: PerformerRowProps) => (
  <ItemRow
    actions={
      <div className="flex items-start gap-2">
        <TestConnection input={{ id: serviceId, kind: "saved" }} key={resultKey} />
        <ActionMenu
          actions={[
            ...extraActions,
            {
              dialog: (control) => (
                <DeleteDialog
                  control={control}
                  description={deleteText(lost, choices, serviceId)}
                  name={name}
                  onDelete={onDelete}
                />
              ),
              isDestructive: true,
              label: "Delete",
            },
          ]}
          name={name}
        />
      </div>
    }
    detail={detail}
    title={name}
    to={to}
  />
);
