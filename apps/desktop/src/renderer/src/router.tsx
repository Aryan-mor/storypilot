import {
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  notFound,
} from "@tanstack/react-router";
import { ConnectionsPage } from "@/features/connections/connections-page";
import { EpisodePage } from "@/features/episodes/episode-page";
import { OverviewPage } from "@/features/overview/overview-page";
import { PlannedPage } from "@/features/planned/planned-page";
import { ProjectsPage } from "@/features/projects/projects-page";
import { SettingsPage } from "@/features/settings/settings-page";
import { StoriesPage } from "@/features/stories/stories-page";
import { StoryPage } from "@/features/stories/story-page";
import { AppLayout } from "@/layout/app-layout";
import { NotFoundPage } from "@/layout/not-found-page";
import { valueOf } from "@/lib/command-result";
import { CONNECTIONS, findSection, OVERVIEW, PROJECTS, SETTINGS, STORIES } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";

const rootRoute = createRootRoute({ component: AppLayout, notFoundComponent: NotFoundPage });

const overviewRoute = createRoute({
  component: OverviewPage,
  getParentRoute: () => rootRoute,
  path: OVERVIEW.path,
});

const settingsRoute = createRoute({
  component: SettingsPage,
  getParentRoute: () => rootRoute,
  path: SETTINGS.path,
});

const connectionsRoute = createRoute({
  component: function ConnectionsRoute() {
    return <ConnectionsPage {...connectionsRoute.useLoaderData()} />;
  },
  // The cards start from this data, so an old copy must not be shown first.
  gcTime: 0,
  getParentRoute: () => rootRoute,
  loader: async () => {
    const [accounts, extensionStatus, mcpStatus, pictureState, savedVoice, stories] =
      await Promise.all([
        window.storypilot.accounts.read(),
        window.storypilot.extension.read(),
        window.storypilot.mcp.read(),
        window.storypilot.pictures.read(),
        window.storypilot.voice.read(),
        window.storypilot.run("stories.list", {}).then(valueOf),
      ]);
    return { accounts, extensionStatus, mcpStatus, pictureState, savedVoice, stories };
  },
  path: `/${CONNECTIONS.slug}`,
});

const projectsRoute = createRoute({
  component: function ProjectsRoute() {
    return <ProjectsPage projects={projectsRoute.useLoaderData()} />;
  },
  getParentRoute: () => rootRoute,
  loader: async () => valueOf(await window.storypilot.run("projects.list", {})),
  path: `/${PROJECTS.slug}`,
});

const storiesRoute = createRoute({
  component: function StoriesRoute() {
    return <StoriesPage {...storiesRoute.useLoaderData()} />;
  },
  getParentRoute: () => rootRoute,
  loader: async () => {
    const [projects, stories] = await Promise.all([
      window.storypilot.run("projects.list", {}).then(valueOf),
      window.storypilot.run("stories.list", {}).then(valueOf),
    ]);
    return { projects, stories };
  },
  path: `/${STORIES.slug}`,
});

const findStory = async (storyId: string): Promise<CommandOutput<"stories.rename">> => {
  const stories = valueOf(await window.storypilot.run("stories.list", {}));
  const story = stories.find(({ id }) => id === storyId);
  if (!story) {
    // eslint-disable-next-line @typescript-eslint/only-throw-error -- TanStack Router's way to show the not-found page
    throw notFound();
  }
  return story;
};

const storyRoute = createRoute({
  component: function StoryRoute() {
    return <StoryPage {...storyRoute.useLoaderData()} />;
  },
  getParentRoute: () => rootRoute,
  loader: async ({ params: { storyId } }) => {
    const [episodes, story] = await Promise.all([
      window.storypilot.run("episodes.list", { storyId }),
      findStory(storyId),
    ]);
    return { episodes: valueOf(episodes), story };
  },
  path: "/stories/$storyId",
});

const episodeRoute = createRoute({
  component: function EpisodeRoute() {
    const data = episodeRoute.useLoaderData();
    // A new page for each episode, so nothing typed for one shows up in another.
    return <EpisodePage {...data} key={data.episode.id} />;
  },
  // The progress starts from this data, so an old copy must not be shown first.
  gcTime: 0,
  getParentRoute: () => rootRoute,
  loader: async ({ params: { episodeId, storyId } }) => {
    const story = await findStory(storyId);
    const episodes = valueOf(await window.storypilot.run("episodes.list", { storyId }));
    const episode = episodes.find(({ id }) => id === episodeId);
    if (!episode) {
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- TanStack Router's way to show the not-found page
      throw notFound();
    }
    const [
      characters,
      savedChatState,
      savedPictureState,
      savedQueueState,
      savedScript,
      savedStoryboard,
    ] = await Promise.all([
      window.storypilot.run("characters.list", { storyId }).then(valueOf),
      window.storypilot.chat.read(),
      window.storypilot.pictures.read(),
      window.storypilot.storyboard.read(),
      window.storypilot.run("scripts.get", { episodeId }).then(valueOf),
      window.storypilot.run("storyboard.get", { episodeId }).then(valueOf),
    ]);
    return {
      characters,
      episode,
      savedChatState,
      savedPictureState,
      savedQueueState,
      savedScript,
      savedStoryboard,
      story,
    };
  },
  path: "/stories/$storyId/episodes/$episodeId",
});

const plannedRoute = createRoute({
  component: function PlannedRoute() {
    return <PlannedPage section={plannedRoute.useLoaderData()} />;
  },
  getParentRoute: () => rootRoute,
  loader: ({ params }) => {
    const section = findSection(params.slug);
    if (!section) {
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- TanStack Router's way to show the not-found page
      throw notFound();
    }
    return section;
  },
  path: "/$slug",
});

/** Hash history, because the packaged app loads from a file and has no server paths. */
export const router = createRouter({
  history: createHashHistory(),
  routeTree: rootRoute.addChildren([
    overviewRoute,
    settingsRoute,
    connectionsRoute,
    projectsRoute,
    storiesRoute,
    storyRoute,
    episodeRoute,
    plannedRoute,
  ]),
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
