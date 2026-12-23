import { Link } from "@tanstack/react-router";
import { OVERVIEW } from "@/sections";
import { Button } from "@packages/ui/components/button";
import { PageHeader } from "./page-header";

export const NotFoundPage = () => (
  <>
    <PageHeader summary="This page does not exist in StoryPilot." title="Page not found" />
    <Button asChild>
      <Link to={OVERVIEW.path}>Go to the overview</Link>
    </Button>
  </>
);
