import { Link, useRouter } from "@tanstack/react-router";
import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { ActionButton } from "@/components/action-button";
import { ActionMenu } from "@/components/action-menu";
import { BackLink } from "@/components/back-link";
import { ProblemText } from "@/components/problem-text";
import { PictureTile } from "@/features/storyboard/picture-tile";
import { useWork, type Work } from "@/features/work/use-work";
import { WorkStatus } from "@/features/work/work-status";
import { useWorldName } from "@/features/worlds/use-worlds";
import { NotFoundPage } from "@/layout/not-found-page";
import { PageHeader } from "@/layout/page-header";
import { problemOf } from "@/lib/command-result";
import { PLACES } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";
import type { Problem } from "@packages/core/problem";
import { placeActions, type Place } from "./place-actions";

const PlaceLink = ({ id, name }: Place) => (
  <Link
    className="underline underline-offset-4 hover:text-foreground"
    params={{ placeId: id }}
    to="/places/$placeId"
  >
    <bdi>{name}</bdi>
  </Link>
);

interface FactsProps {
  place: Place;
  places: readonly Place[];
}

const Facts = ({ place: { changedFromId, description, id }, places }: FactsProps) => {
  const source = places.find((other) => other.id === changedFromId);
  const changed = places.filter((other) => other.changedFromId === id);

  return (
    <div className="space-y-4 rounded-xl border bg-card p-4 shadow-panel">
      <div>
        <h2 className="text-sm font-medium">Description</h2>
        <p className="mt-1 text-sm whitespace-pre-line text-muted-foreground" dir="auto">
          {description}
        </p>
      </div>
      {source ? (
        <p className="text-sm text-muted-foreground">
          Made from <PlaceLink {...source} />
        </p>
      ) : null}
      {changed.length > 0 ? (
        <div>
          <h2 className="text-sm font-medium">Changed places</h2>
          <ul className="mt-1 space-y-1 text-sm text-muted-foreground">
            {changed.map((other) => (
              <li key={other.id}>
                <PlaceLink {...other} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
};

interface PlacePageProps {
  placeId: string;
  places: CommandOutput<"places.list">;
  savedWork: Work;
}

/** Everything about one place. */
export const PlacePage = ({ placeId, places, savedWork }: PlacePageProps) => {
  const router = useRouter();
  const worldName = useWorldName();
  const reload = (): Promise<void> => router.invalidate();
  const [problem, setProblem] = useState("");
  const { isBusy, work } = useWork(savedWork);
  const place = places.find(({ id }) => id === placeId);

  if (!place) {
    return <NotFoundPage />;
  }
  const [edit, addChanged, remove] = placeActions(place, reload, () =>
    router.navigate({ to: `/${PLACES.slug}` }),
  );

  const run = async (job: Promise<Problem | { ok: true }>): Promise<string> => {
    const nextProblem = problemOf(await job);
    await reload();
    return nextProblem;
  };

  const finish = async (job: Promise<Problem | { ok: true }>): Promise<void> => {
    setProblem(await run(job));
  };

  return (
    <>
      <BackLink to={`/${PLACES.slug}`}>All places</BackLink>
      <PageHeader
        action={
          <>
            <ActionButton action={addChanged} icon={Plus} variant="default" />
            <ActionButton action={edit} icon={Pencil} />
            <ActionMenu actions={[remove]} name={place.name} />
          </>
        }
        summary={worldName(place.world)}
        title={place.name}
      />
      <div className="space-y-4">
        <WorkStatus work={work} />
        <ProblemText problem={problem} />
        <div className="grid items-start gap-4 md:grid-cols-[18rem_minmax(0,1fr)]">
          <ul className="max-w-72 rounded-xl border bg-card p-3 shadow-panel">
            <PictureTile
              hasWords={false}
              isBusy={isBusy}
              isDrawing={false}
              item={{
                ...place,
                drawWaitingFor: null,
                kind: "place",
                source: place.changedFrom,
                title: place.name,
              }}
              onApprove={(picture) => {
                const input = { picture, placeId: place.id };
                void finish(window.storypilot.places.approvePicture(input));
              }}
              onChoose={(bytes) =>
                run(window.storypilot.places.choosePicture({ bytes, placeId: place.id }))
              }
              onDraw={() => {
                void finish(window.storypilot.places.startPicture({ placeId: place.id }));
              }}
              onRemake={(note) =>
                run(window.storypilot.places.startPicture({ note, placeId: place.id }))
              }
            />
          </ul>
          <Facts place={place} places={places} />
        </div>
      </div>
    </>
  );
};
