import { Badge } from "@packages/ui/components/badge";

export const ApprovalBadge = ({ approvedAt }: { approvedAt: Date | null }) => (
  <Badge variant={approvedAt ? "secondary" : "default"}>
    {approvedAt ? "Approved" : "Needs your approval"}
  </Badge>
);
