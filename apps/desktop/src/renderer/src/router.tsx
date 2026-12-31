import {
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  notFound,
  useRouter,
} from "@tanstack/react-router";
import { CharacterPage } from "@/features/characters/character-page";
import { CharactersPage } from "@/features/characters/characters-page";
import { ConnectionsPage } from "@/features/connections/connections-page";
import { EpisodePage } from "@/features/episodes/episode-page";
import { HelperSkillsPage } from "@/features/helper-skills/helper-skills-page";
import { OverviewPage } from "@/features/overview/overview-page";
import { PlacePage } from "@/features/places/place-page";
import { PlacesPage } from "@/features/places/places-page";
import { PlannedPage } from "@/features/planned/planned-page";
import { PluginPage } from "@/features/plugins/plugin-page";
import { ProjectsPage } from "@/features/projects/projects-page";
import { ChannelsPage } from "@/features/publish/channels-page";
import { SchedulePage } from "@/features/publish/schedule-page";
import { SettingsPage } from "@/features/settings/settings-page";
import { extraLanguagesOf } from "@/features/stories/extra-languages";
import { StoriesPage } from "@/features/stories/stories-page";
import { StoryPage } from "@/features/stories/story-page";
import { readWork } from "@/features/work/use-work";
import { WORLD_PATH } from "@/features/worlds/world-actions";
import { WorldPage } from "@/features/worlds/world-page";
import { WorldsPage } from "@/features/worlds/worlds-page";
import { AppLayout, SCROLL_AREA } from "@/layout/app-layout";
import { NotFoundPage } from "@/layout/not-found-page";
import { valueOf } from "@/lib/command-result";
import {
  ACCOUNTS,
  CHARACTERS,
  CONNECTIONS,
  findSection,
  HELPER_SKILLS,
  OVERVIEW,
  PLACES,
  PROJECTS,
  SCHEDULE,
  SETTINGS,
  STORIES,
  WORLDS_SECTION,
} from "@/sections";
import type { CommandOutput } from "@packages/core/commands";

const rootRoute = createRootRoute({
  component: AppLayout,
  // Many pages name worlds and kinds, and the menu names plugins, so they load with every page.
  loader: async () => {
    const [worlds, { plugins }] = await Promise.all([
      window.storypilot.run("worlds.list", {}).then(valueOf),
      window.storypilot.services.read(),
    ]);
    return { plugins, worlds };
  },
  notFoundComponent: NotFoundPage,
});

const overviewRoute = createRoute({
  component: function OverviewRoute() {
    return <OverviewPage {...overviewRoute.useLoaderData()} />;
  },
  getParentRoute: () => rootRoute,
  loader: async () => {
    const [characters, places, projects, stories] = await Promise.all([
      window.storypilot.run("characters.list", {}).then(valueOf),
      window.storypilot.run("places.list", {}).then(valueOf),
      window.storypilot.run("projects.list", {}).then(valueOf),
      window.storypilot.run("stories.list", {}).then(valueOf),
    ]);
    return { characters, places, projects, stories };
  },
  path: OVERVIEW.path,
});

const settingsRoute = createRoute({
  component: SettingsPage,
  getParentRoute: () => rootRoute,
  path: SETTINGS.path,
});

const connectionsRoute = createRoute({
  component: function ConnectionsRoute() {
    const router = useRouter();
    return (
      <ConnectionsPage
        {...connectionsRoute.useLoaderData()}
        onChanged={() => router.invalidate()}
      />
    );
  },
  // The cards start from this data, so an old copy must not be shown first.
  gcTime: 0,
  getParentRoute: () => rootRoute,
  loader: async () => {
    const [localVideoState, mcpStatus, pictureState, services, stories, tabgateState] =
      await Promise.all([
        window.storypilot.localVideo.read(),
        window.storypilot.mcp.read(),
        window.storypilot.pictures.read(),
        window.storypilot.services.read(),
        window.storypilot.run("stories.list", {}).then(valueOf),
        window.storypilot.tabgate.read(),
      ]);
    return { localVideoState, mcpStatus, pictureState, services, stories, tabgateState };
  },
  path: `/${CONNECTIONS.slug}`,
});

const pluginRoute = createRoute({
  component: function PluginRoute() {
    const { pluginId } = pluginRoute.useParams();
    // A new form for each plugin, so nothing typed for one shows up in another.
    return <PluginPage {...pluginRoute.useLoaderData()} key={pluginId} />;
  },
  gcTime: 0,
  getParentRoute: () => rootRoute,
  loader: async ({ params: { pluginId } }) => {
    const [{ plugins }, result] = await Promise.all([
      window.storypilot.services.read(),
      window.storypilot.services.readPluginForm(pluginId),
    ]);
    const plugin = plugins.find(({ id, settings }) => id === pluginId && settings.length > 0);
    if (!plugin || !result.ok) {
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- TanStack Router's way to show the not-found page
      throw notFound();
    }
    return { form: result, plugin };
  },
  path: "/plugins/$pluginId",
});

const projectsRoute = createRoute({
  component: function ProjectsRoute() {
    return <ProjectsPage {...projectsRoute.useLoaderData()} />;
  },
  getParentRoute: () => rootRoute,
  loader: async () => {
    const [characters, places, projects, stories] = await Promise.all([
      window.storypilot.run("characters.list", {}).then(valueOf),
      window.storypilot.run("places.list", {}).then(valueOf),
      window.storypilot.run("projects.list", {}).then(valueOf),
      window.storypilot.run("stories.list", {}).then(valueOf),
    ]);
    return { characters, places, projects, stories };
  },
  path: `/${PROJECTS.slug}`,
});

const charactersRoute = createRoute({
  component: function CharactersRoute() {
    return <CharactersPage {...charactersRoute.useLoaderData()} />;
  },
  // The progress starts from this data, so an old copy must not be shown first.
  gcTime: 0,
  getParentRoute: () => rootRoute,
  loader: async () => {
    const [characters, savedWork] = await Promise.all([
      window.storypilot.run("characters.list", {}).then(valueOf),
      readWork(),
    ]);
    return { characters, savedWork };
  },
  path: `/${CHARACTERS.slug}`,
});

const characterRoute = createRoute({
  component: function CharacterRoute() {
    const { characterId } = characterRoute.useParams();
    return (
      <CharacterPage
        {...characterRoute.useLoaderData()}
        characterId={characterId}
        key={characterId}
      />
    );
  },
  // The progress starts from this data, so an old copy must not be shown first.
  gcTime: 0,
  getParentRoute: () => rootRoute,
  loader: async () => {
    const [characters, savedWork, stories] = await Promise.all([
      window.storypilot.run("characters.list", {}).then(valueOf),
      readWork(),
      window.storypilot.run("stories.list", {}).then(valueOf),
    ]);
    return { characters, extraLanguages: extraLanguagesOf(stories), savedWork };
  },
  path: `/${CHARACTERS.slug}/$characterId`,
});

const placesRoute = createRoute({
  component: function PlacesRoute() {
    return <PlacesPage {...placesRoute.useLoaderData()} />;
  },
  // The progress starts from this data, so an old copy must not be shown first.
  gcTime: 0,
  getParentRoute: () => rootRoute,
  loader: async () => {
    const [places, savedWork] = await Promise.all([
      window.storypilot.run("places.list", {}).then(valueOf),
      readWork(),
    ]);
    return { places, savedWork };
  },
  path: `/${PLACES.slug}`,
});

const placeRoute = createRoute({
  component: function PlaceRoute() {
    const { placeId } = placeRoute.useParams();
    return <PlacePage {...placeRoute.useLoaderData()} key={placeId} placeId={placeId} />;
  },
  // The progress starts from this data, so an old copy must not be shown first.
  gcTime: 0,
  getParentRoute: () => rootRoute,
  loader: async () => {
    const [places, savedWork] = await Promise.all([
      window.storypilot.run("places.list", {}).then(valueOf),
      readWork(),
    ]);
    return { places, savedWork };
  },
  path: `/${PLACES.slug}/$placeId`,
});

const worldsRoute = createRoute({
  component: WorldsPage,
  getParentRoute: () => rootRoute,
  path: `/${WORLDS_SECTION.slug}`,
});

const worldRoute = createRoute({
  component: function WorldRoute() {
    const { worldId } = worldRoute.useParams();
    return <WorldPage {...worldRoute.useLoaderData()} key={worldId} worldId={worldId} />;
  },
  // The progress starts from this data, so an old copy must not be shown first.
  gcTime: 0,
  getParentRoute: () => rootRoute,
  loader: async () => ({ savedWork: await readWork() }),
  path: WORLD_PATH,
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

const findStory = async (storyId: string): Promise<CommandOutput<"stories.list">[number]> => {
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
    const [episodes, followTexts, speech, story] = await Promise.all([
      window.storypilot.run("episodes.list", { storyId }),
      window.storypilot.run("stories.getFollowTexts", { storyId }),
      window.storypilot.run("stories.getSpeech", { id: storyId }),
      findStory(storyId),
    ]);
    return {
      episodes: valueOf(episodes),
      followTexts: valueOf(followTexts),
      speech: valueOf(speech),
      story,
    };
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
      cast,
      characters,
      chosenPlaces,
      places,
      savedPublish,
      savedRecorder,
      savedScript,
      savedTakes,
      savedText,
      savedVideo,
      savedWork,
      speech,
      storyboard,
      voiceParts,
    ] = await Promise.all([
      window.storypilot.run("characters.list", { episodeId }).then(valueOf),
      window.storypilot.run("characters.list", {}).then(valueOf),
      window.storypilot.run("places.list", { episodeId }).then(valueOf),
      window.storypilot.run("places.list", {}).then(valueOf),
      window.storypilot.publish.read({ episodeId }),
      window.storypilot.voice.read(),
      window.storypilot.run("scripts.get", { episodeId }).then(valueOf),
      window.storypilot.takes.read({ episodeId }),
      window.storypilot.run("publish.getText", { episodeId }).then(valueOf),
      window.storypilot.video.read({ episodeId }),
      readWork(),
      window.storypilot.run("stories.getSpeech", { id: storyId }).then(valueOf),
      window.storypilot.run("storyboard.get", { episodeId }).then(valueOf),
      window.storypilot.run("voice.get", { episodeId }).then(valueOf),
    ]);
    const library = { characters, places };
    return {
      cast,
      chosenPlaces,
      episode,
      library,
      savedPublish,
      savedRecorder,
      savedScript,
      savedTakes,
      savedText,
      savedVideo,
      savedWork,
      speech,
      story,
      storyboard,
      voiceParts,
    };
  },
  path: "/stories/$storyId/episodes/$episodeId",
});

const helperSkillsRoute = createRoute({
  component: function HelperSkillsRoute() {
    return <HelperSkillsPage {...helperSkillsRoute.useLoaderData()} />;
  },
  gcTime: 0,
  getParentRoute: () => rootRoute,
  loader: async () => {
    const [initialSkills, stories] = await Promise.all([
      window.storypilot.run("helperSkills.list", {}).then(valueOf),
      window.storypilot.run("stories.list", {}).then(valueOf),
    ]);
    return { initialSkills, stories };
  },
  path: `/${HELPER_SKILLS.slug}`,
});

const accountsRoute = createRoute({
  component: function AccountsRoute() {
    return <ChannelsPage saved={accountsRoute.useLoaderData()} />;
  },
  // Channels are connected in Postiz meanwhile, so an old copy must not be shown.
  gcTime: 0,
  getParentRoute: () => rootRoute,
  loader: () => window.storypilot.publish.readPostiz(),
  path: `/${ACCOUNTS.slug}`,
});

const scheduleRoute = createRoute({
  component: function ScheduleRoute() {
    return <SchedulePage saved={scheduleRoute.useLoaderData()} />;
  },
  gcTime: 0,
  getParentRoute: () => rootRoute,
  loader: () => window.storypilot.publish.readSchedule(),
  path: `/${SCHEDULE.slug}`,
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
  // A new page starts at its top, and going back returns to where the user was.
  scrollRestoration: true,
  scrollToTopSelectors: [`[data-scroll-restoration-id="${SCROLL_AREA}"]`],
  routeTree: rootRoute.addChildren([
    overviewRoute,
    settingsRoute,
    connectionsRoute,
    pluginRoute,
    projectsRoute,
    worldsRoute,
    worldRoute,
    charactersRoute,
    characterRoute,
    placesRoute,
    placeRoute,
    storiesRoute,
    storyRoute,
    episodeRoute,
    helperSkillsRoute,
    accountsRoute,
    scheduleRoute,
    plannedRoute,
  ]),
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
