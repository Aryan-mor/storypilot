import {
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  notFound,
} from "@tanstack/react-router";
import { ConnectionsPage } from "@/features/connections/connections-page";
import { OverviewPage } from "@/features/overview/overview-page";
import { PlannedPage } from "@/features/planned/planned-page";
import { ProjectsPage } from "@/features/projects/projects-page";
import { SettingsPage } from "@/features/settings/settings-page";
import { AppLayout } from "@/layout/app-layout";
import { NotFoundPage } from "@/layout/not-found-page";
import { CONNECTIONS, findSection, OVERVIEW, PROJECTS, SETTINGS } from "@/sections";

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
    const [extensionStatus, mcpStatus, pictureState, savedVoice] = await Promise.all([
      window.storypilot.extension.read(),
      window.storypilot.mcp.read(),
      window.storypilot.pictures.read(),
      window.storypilot.voice.read(),
    ]);
    return { extensionStatus, mcpStatus, pictureState, savedVoice };
  },
  path: `/${CONNECTIONS.slug}`,
});

const projectsRoute = createRoute({
  component: function ProjectsRoute() {
    return <ProjectsPage projects={projectsRoute.useLoaderData()} />;
  },
  getParentRoute: () => rootRoute,
  loader: async () => {
    const result = await window.storypilot.run("projects.list", {});
    if (!result.ok) {
      throw new Error(result.problem);
    }
    return result.value;
  },
  path: `/${PROJECTS.slug}`,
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
    plannedRoute,
  ]),
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
