import { useState } from "react";
import { ActionMenu, type MenuAction } from "@/components/action-menu";
import { choosePictureDialog } from "@/components/choose-picture-dialog";
import { DeleteDialog } from "@/components/delete-dialog";
import { FormDialog } from "@/components/form-dialog";
import { FormDialogButton } from "@/components/form-dialog-button";
import { ProblemText } from "@/components/problem-text";
import { RemakeDialog } from "@/components/remake-dialog";
import { TextForm } from "@/components/text-form";
import { ZoomablePicture } from "@/components/zoomable-picture";
import { problemOf } from "@/lib/command-result";
import type { WorldId } from "@packages/db/worlds/worlds";
import { Button } from "@packages/ui/components/button";
import { builtInOutfit } from "./outfit-pictures";
import type { KindView } from "./use-worlds";
import { KIND_FIELDS } from "./world-fields";

interface KindTileProps {
  isBusy: boolean;
  /** False for the kinds of the worlds that come with the app. */
  isOwn: boolean;
  kind: KindView;
  onChanged: () => Promise<void>;
  worldId: WorldId;
}

const OutfitView = ({ kind: { id, name, picture }, worldId }: KindTileProps) => {
  const builtIn = builtInOutfit(worldId, id);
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
  return builtIn ? (
    <img alt={`Outfit of ${name}`} className="size-full object-contain" src={builtIn} />
  ) : (
    <p className="p-3 text-center text-xs text-pretty text-muted-foreground">
      No outfit picture yet. Sheets of this kind need one.
    </p>
  );
};

type OwnKindProps = Omit<KindTileProps, "isOwn" | "worldId">;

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
  const { body, clothes, firstDescription, id, name, picture } = kind;
  const actions: MenuAction[] = [
    ...(picture ? pictureActions(props) : []),
    {
      dialog: (control) => (
        <FormDialog
          control={control}
          description="After a new outfit or body, the sheets of its characters need your approval again. When you change the outfit, also draw or choose its picture again."
          title={`Edit ${name}`}
        >
          {(finish) => (
            <TextForm
              fields={KIND_FIELDS}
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

/** A kind of a world: its outfit and what a new character of it starts with. */
export const KindTile = (props: KindTileProps) => {
  const { isOwn, kind } = props;

  return (
    <li aria-label={kind.name} className="flex flex-col gap-2">
      <div className="flex aspect-[9/16] items-center justify-center overflow-hidden rounded-lg border bg-muted">
        <OutfitView {...props} />
      </div>
      <div className="flex h-8 items-center justify-between gap-1">
        <h3 className="min-w-0 truncate text-sm font-medium" title={kind.name}>
          <bdi>{kind.name}</bdi>
        </h3>
        {isOwn ? <KindMenu {...props} /> : null}
      </div>
      <p
        className="line-clamp-3 text-xs text-pretty text-muted-foreground"
        dir="auto"
        title={kind.firstDescription}
      >
        {kind.firstDescription}
      </p>
      {isOwn && !kind.picture ? <FirstOutfit {...props} /> : null}
    </li>
  );
};
