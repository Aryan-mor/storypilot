import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from "@packages/ui/components/empty";

interface EmptyStateProps {
  /** What solves it. */
  action: ReactNode;
  children: ReactNode;
  icon?: LucideIcon | undefined;
}

export const EmptyState = ({ action, children, icon }: EmptyStateProps) => {
  const Icon = icon;
  return (
    <Empty className="border md:p-10">
      <EmptyHeader>
        {Icon ? (
          <EmptyMedia variant="icon">
            <Icon />
          </EmptyMedia>
        ) : null}
        <EmptyDescription>{children}</EmptyDescription>
      </EmptyHeader>
      {action ? <EmptyContent>{action}</EmptyContent> : null}
    </Empty>
  );
};
