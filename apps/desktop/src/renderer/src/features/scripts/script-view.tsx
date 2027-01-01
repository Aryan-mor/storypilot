import type { CommandOutput } from "@packages/core/commands";
import { ScenePositions } from "./scene-positions";
import { endingTitle } from "./script-form";

type Script = NonNullable<CommandOutput<"scripts.get">["script"]>;
type Scene = Script["scenes"][number];
type Shot = Scene["shots"][number];

interface NameOf {
  /** The narrator is empty. */
  nameOf: (speaker: string | null) => string;
}

interface ShotItemProps extends NameOf {
  number: number;
  shot: Shot;
}

const ShotItem = ({ nameOf, number, shot }: ShotItemProps) => (
  <li className="grid grid-cols-[1.75rem_1fr] gap-x-2 py-3">
    <span className="text-sm text-muted-foreground tabular-nums">{number}</span>
    <div className="min-w-0 space-y-2">
      {shot.lines.map(({ speaker, style, text }, index) => (
        <div key={index}>
          <p className="text-xs text-muted-foreground">
            <bdi className="font-medium text-foreground">{nameOf(speaker)}</bdi> ({style})
          </p>
          <p className="text-left" dir="auto">
            {text}
          </p>
        </div>
      ))}
      <p className="text-sm text-pretty text-muted-foreground">{shot.picture}</p>
      {shot.characters.map(({ id, look }) =>
        look === null ? null : (
          <p className="text-xs text-muted-foreground" key={id}>
            Look of <bdi>{nameOf(id)}</bdi>: <bdi className="font-medium">{look}</bdi>
          </p>
        ),
      )}
    </div>
  </li>
);

interface ScriptViewProps extends NameOf {
  /** Those of the episode. */
  characters: readonly { id: string; name: string }[];
  isBusy: boolean;
  onChanged: () => Promise<void>;
  script: Script;
}

/** The whole script to read before approving it. */
export const ScriptView = ({ characters, isBusy, nameOf, onChanged, script }: ScriptViewProps) => {
  const { ending, hook, looks, options, places, question, scenes, teaser } = script;
  const firstNumbers = scenes.map(
    (_scene, index) =>
      1 + scenes.slice(0, index).reduce((count, { shots }) => count + shots.length, 0),
  );

  return (
    <div className="space-y-6">
      <section className="space-y-1">
        <h3 className="text-sm font-medium">Hook</h3>
        <p className="text-left" dir="auto">
          {hook}
        </p>
      </section>
      <section className="space-y-2">
        <h3 className="text-sm font-medium">Places</h3>
        <ul className="space-y-2 text-sm">
          {places.map(({ changedFrom, description, id, name, placeId }) => (
            <li key={id}>
              <bdi className="font-medium">{name}</bdi>
              {changedFrom ? (
                <span className="text-muted-foreground">
                  {" "}
                  (changed from <bdi>{changedFrom}</bdi>)
                </span>
              ) : null}
              {placeId ? null : <span className="text-muted-foreground"> (new)</span>}
              <p className="text-pretty text-muted-foreground">{description}</p>
            </li>
          ))}
        </ul>
      </section>
      {looks.length > 0 ? (
        <section className="space-y-2">
          <h3 className="text-sm font-medium">Looks</h3>
          <ul className="space-y-2 text-sm">
            {looks.map(({ characterId, id, lookId, name, outfit }) => (
              <li key={id}>
                <bdi className="font-medium">{nameOf(characterId)}</bdi>: <bdi>{name}</bdi>
                {lookId ? null : <span className="text-muted-foreground"> (new)</span>}
                <p className="text-pretty text-muted-foreground">{outfit}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {scenes.map(({ id, place, positions, shots, time }, sceneIndex) => (
        <section className="space-y-1" key={id}>
          <h3 className="text-sm font-medium">
            Scene {sceneIndex + 1}: <bdi>{place}</bdi>
          </h3>
          <p className="text-sm text-muted-foreground">{time}</p>
          <ScenePositions
            characters={characters}
            isBusy={isBusy}
            nameOf={nameOf}
            number={sceneIndex + 1}
            onChanged={onChanged}
            positions={positions}
            sceneId={id}
          />
          <ol className="divide-y">
            {shots.map((shot, shotIndex) => (
              <ShotItem
                key={shot.id}
                nameOf={nameOf}
                number={(firstNumbers[sceneIndex] ?? 1) + shotIndex}
                shot={shot}
              />
            ))}
          </ol>
        </section>
      ))}
      <section className="space-y-1">
        <h3 className="text-sm font-medium">Ending</h3>
        <p>{endingTitle(ending)}</p>
        {ending === "question" ? (
          <>
            <p className="text-left" dir="auto">
              {question}
            </p>
            <ol className="list-inside list-decimal text-left" dir="auto">
              {options.map((option) => (
                <li key={option}>{option}</li>
              ))}
            </ol>
          </>
        ) : null}
        {ending === "to_be_continued" && teaser.trim() === "" ? (
          <p className="text-sm font-medium">The closing teaser is missing. Fill it in below.</p>
        ) : null}
        {ending === "to_be_continued" && teaser.trim() !== "" ? (
          <p className="text-left" dir="auto">
            {teaser}
          </p>
        ) : null}
      </section>
    </div>
  );
};
