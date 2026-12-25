import { PageHeader } from "@/layout/page-header";
import { Card, CardDescription, CardHeader, CardTitle } from "@packages/ui/components/card";
import { STAGES } from "./stages";

export const OverviewPage = () => (
  <>
    <PageHeader
      summary="Every episode will go through these steps. You approve each one, or let it run on its own."
      title="From idea to video"
    />
    <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {STAGES.map((stage, index) => (
        <li key={stage.title}>
          <Card className="h-full">
            <CardHeader>
              <div className="mb-3 flex items-center justify-between text-muted-foreground">
                <stage.icon className="size-5" />
                <span className="text-sm tabular-nums">{index + 1}</span>
              </div>
              <CardTitle>{stage.title}</CardTitle>
              <CardDescription>{stage.description}</CardDescription>
            </CardHeader>
          </Card>
        </li>
      ))}
    </ol>
  </>
);
