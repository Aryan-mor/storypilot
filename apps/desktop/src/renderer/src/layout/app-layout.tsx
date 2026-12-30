import { Outlet, useRouterState } from "@tanstack/react-router";
import { motion, MotionConfig } from "motion/react";
import { MovedNotice } from "@/features/tabgate/moved-notice";
import { SidebarInset, SidebarProvider } from "@packages/ui/components/sidebar";
import { Toaster } from "@packages/ui/components/sonner";
import { AppSidebar } from "./app-sidebar";
import { TitleBar } from "./title-bar";
import { useLiveData } from "./use-live-data";

export const SCROLL_AREA = "page";

export const AppLayout = () => {
  useLiveData();
  // Changes in the same render as the Outlet, so the new page is not mounted twice.
  const page = useRouterState({ select: ({ matches }) => matches.at(-1)?.pathname });

  return (
    <MotionConfig reducedMotion="user">
      <SidebarProvider className="h-svh min-h-0 flex-col overflow-hidden">
        <TitleBar />
        <div className="flex h-(--content-height) w-full">
          <AppSidebar />
          <SidebarInset className="overflow-y-auto" data-scroll-restoration-id={SCROLL_AREA}>
            <main className="mx-auto w-full max-w-6xl px-8 py-8">
              <motion.div
                animate={{ opacity: 1, y: 0 }}
                initial={{ opacity: 0, y: 6 }}
                key={page}
                transition={{ duration: 0.18 }}
              >
                <Outlet />
              </motion.div>
            </main>
          </SidebarInset>
        </div>
      </SidebarProvider>
      <MovedNotice />
      <Toaster position="bottom-center" />
    </MotionConfig>
  );
};
