import { DeleteDialog } from "@/components/delete-dialog";
import { problemOf } from "@/lib/command-result";
import type { CommandOutput } from "@packages/core/commands";
import type { SheetKind } from "@packages/db/characters/sheet-kinds";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@packages/ui/components/card";
import type { CharacterText } from "./character-form";
import { EditCharacter } from "./edit-character";
import { SheetPanel } from "./sheet-panel";

interface CharacterCardProps {
  character: CommandOutput<"characters.create">;
  isBusy: boolean;
  onChanged: () => Promise<void>;
}

export const CharacterCard = ({ character, isBusy, onChanged }: CharacterCardProps) => {
  const { description, id, name, outfit, sheets } = character;
  const sheetOf = (kind: SheetKind) => sheets.find((sheet) => sheet.kind === kind);
  const identity = sheetOf("identity");
  const panel = { characterId: id, characterName: name, isBusy, onChanged };

  const save = async (text: CharacterText): Promise<string> => {
    const result = await window.storypilot.run("characters.update", { ...text, id });
    await onChanged();
    return problemOf(result);
  };

  const remove = async (): Promise<string> => {
    const result = await window.storypilot.run("characters.delete", { id });
    await onChanged();
    return problemOf(result);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <bdi>{name}</bdi>
        </CardTitle>
        <CardDescription className="space-y-1">
          <p className="line-clamp-3 text-left whitespace-pre-line" dir="auto">
            {description}
          </p>
          <p className="line-clamp-2 text-left whitespace-pre-line" dir="auto">
            {outfit}
          </p>
        </CardDescription>
        <CardAction>
          <EditCharacter character={character} onSave={save} />
          <DeleteDialog
            description="You cannot undo this. The picture files stay on this computer."
            name={name}
            onDelete={remove}
          />
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-2">
        <SheetPanel {...panel} kind="identity" sheet={identity} />
        <SheetPanel
          {...panel}
          kind="outfit"
          sheet={sheetOf("outfit")}
          waitingFor={identity?.approvedAt ? undefined : "Approve the identity sheet first."}
        />
      </CardContent>
    </Card>
  );
};
