import { useState } from "react";
import { ActionMenu, type MenuAction } from "@/components/action-menu";
import { choosePictureDialog } from "@/components/choose-picture-dialog";
import { DeleteDialog } from "@/components/delete-dialog";
import { FormDialog } from "@/components/form-dialog";
import { FormDialogButton } from "@/components/form-dialog-button";
import { ProblemText } from "@/components/problem-text";
import { RemakeDialog } from "@/components/remake-dialog";
import { ZoomablePicture } from "@/components/zoomable-picture";
import { problemOf } from "@/lib/command-result";
import type { WorldId } from "@packages/db/worlds/worlds";
import { Button } from "@packages/ui/components/button";
import { Details } from "./details";
import { KindForm } from "./kind-form";
import { OutfitImage } from "./outfit-image";
import { builtInOutfit } from "./outfit-pictures";
import type { KindView } from "./use-worlds";

interface KindTileProps {
  isBusy: boolean;
  kind: KindView;
  onChanged: () => Promise<void>;
  worldId: WorldId;
}

const OutfitView = ({ kind, worldId }: KindTileProps) => {
  const { id, name, picture, subject } = kind;
  const hasOutfit =
    subject === "adult" ||
    (subject === "child" && (picture !== null || builtInOutfit(worldId, id) !== undefined));
  if (!hasOutfit) {
    return (
      <p className="p-3 text-center text-xs text-pretty text-muted-foreground">
        Drawn from words, without an outfit picture.
      </p>
    );
  }
  if (picture) {
    return (
      <ZoomablePicture
        description="Every sheet of this kind shows this outfit."
        key={picture}
        name={picture}
        title={`outfit of ${name}`}
      />
    );
  }
  return (
    <>
      <OutfitImage
        alt={`Outfit of ${name}`}
        className="peer size-full object-contain"
        kind={kind}
        worldId={worldId}
      />
      <p className="hidden p-3 text-center text-xs text-pretty text-muted-foreground only:block">
        No outfit picture yet. Sheets of this kind need one.
      </p>
    </>
  );
};

type OwnKindProps = Omit<KindTileProps, "worldId">;

const outfitName = (kind: KindView): string => `outfit of ${kind.name}`;

const NEW_OUTFIT_EFFECT =
  "It replaces the picture that is there and is used at once. The sheets of this kind then need your approval again.";

const chooseOutfitDialog = ({ isBusy, kind, onChanged }: OwnKindProps) =>
  choosePictureDialog({
    effect: NEW_OUTFIT_EFFECT,
    isBusy,
    name: outfitName(kind),
    onChoose: async (bytes) => {
      const input = { bytes, kindId: kind.id };
      const problem = problemOf(await window.storypilot.worlds.chooseOutfit(input));
      await onChanged();
      return problem;
    },
    shape: "tall",
  });

const drawOutfit = async ({ kind, onChanged }: OwnKindProps, note?: string): Promise<string> => {
  const input = { kindId: kind.id, ...(note === undefined ? {} : { note }) };
  const problem = problemOf(await window.storypilot.worlds.drawOutfit(input));
  await onChanged();
  return problem;
};

/** What the user can do with a picture that is there. */
const pictureActions = (props: OwnKindProps): MenuAction[] => {
  const { isBusy, kind } = props;
  const chooseDialog = chooseOutfitDialog(props);
  return [
    {
      dialog: (control) => (
        <RemakeDialog
          control={control}
          effect={NEW_OUTFIT_EFFECT}
          isBusy={isBusy}
          onSubmit={(note) => drawOutfit(props, note)}
          title={outfitName(kind)}
        />
      ),
      isDisabled: isBusy,
      label: "Draw again",
    },
    {
      dialog: (control) => <FormDialog control={control} {...chooseDialog} />,
      isDisabled: isBusy,
      label: "Choose picture",
    },
  ];
};

const KindMenu = (props: OwnKindProps) => {
  const { kind, onChanged } = props;
  const { body, clothes, firstDescription, id, name, picture, subject } = kind;
  const actions: MenuAction[] = [
    ...(picture ? pictureActions(props) : []),
    {
      dialog: (control) => (
        <FormDialog
          control={control}
          description="After a new outfit, body or what it is, the sheets of its characters need your approval again. When you change the outfit of an adult, also draw or choose its picture again."
          title={`Edit ${name}`}
        >
          {(finish) => (
            <KindForm
              firstSubject={subject}
              firstText={{ body, clothes, firstDescription, name }}
              onSubmit={async (text) => {
                const result = await window.storypilot.run("worlds.updateKind", { ...text, id });
                await onChanged();
                return finish(problemOf(result));
              }}
              submitText="Save"
            />
          )}
        </FormDialog>
      ),
      label: "Edit",
    },
    {
      dialog: (control) => (
        <DeleteDialog
          control={control}
          description="You cannot undo this. A kind with characters cannot be deleted."
          name={name}
          onDelete={async () => {
            const result = await window.storypilot.run("worlds.deleteKind", { id });
            await onChanged();
            return problemOf(result);
          }}
        />
      ),
      isDestructive: true,
      label: "Delete",
    },
  ];
  return <ActionMenu actions={actions} name={name} />;
};

/** The two ways to get a first outfit picture. */
const FirstOutfit = (props: OwnKindProps) => {
  const [problem, setProblem] = useState("");

  return (
    <div className="mt-auto space-y-2">
      <ProblemText problem={problem} />
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={props.isBusy}
          onClick={() => {
            void drawOutfit(props).then(setProblem);
          }}
          size="sm"
          variant="outline"
        >
          Draw outfit
        </Button>
        <FormDialogButton
          {...chooseOutfitDialog(props)}
          buttonText="Choose"
          isDisabled={props.isBusy}
          variant="ghost"
        />
      </div>
    </div>
  );
};

/** Everything about a kind of a world. */
export const KindTile = (props: KindTileProps) => {
  const { kind } = props;
  const { body, clothes, firstDescription, isBuiltIn, name, picture, subject } = kind;

  return (
    <li aria-label={name} className="flex gap-4 rounded-xl border bg-card p-3 shadow-panel">
      <div className="flex aspect-[9/16] w-32 shrink-0 items-center justify-center self-start overflow-hidden rounded-lg border bg-muted">
        <OutfitView {...props} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex min-h-8 items-center justify-between gap-1">
          <h3 className="min-w-0 truncate font-medium" title={name}>
            <bdi>{name}</bdi>
          </h3>
          {isBuiltIn ? null : <KindMenu {...props} />}
        </div>
        <Details
          entries={[
            ["First description", firstDescription],
            ["Basic outfit", clothes],
            ["Body", body],
          ]}
        />
        {isBuiltIn || subject !== "adult" || picture ? null : <FirstOutfit {...props} />}
      </div>
    </li>
  );
};
