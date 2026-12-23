import { Outlet } from "@tanstack/react-router";
import { SidebarInset, SidebarProvider } from "@packages/ui/components/sidebar";
import { AppSidebar } from "./app-sidebar";
import { TitleBar } from "./title-bar";
import { useLiveData } from "./use-live-data";

export const AppLayout = () => {
  useLiveData();

  return (
    <SidebarProvider className="h-svh min-h-0 flex-col overflow-hidden">
      <TitleBar />
      <div className="flex h-(--content-height) w-full">
        <AppSidebar />
        <SidebarInset className="overflow-y-auto">
          <main className="mx-auto w-full max-w-5xl px-8 py-8">
            <Outlet />
          </main>
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
};
