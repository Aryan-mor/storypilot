import { Badge } from "@packages/ui/components/badge";

export const ApprovalBadge = ({ approvedAt }: { approvedAt: Date | null }) => (
  <Badge className="px-1.5" variant={approvedAt ? "secondary" : "default"}>
    {approvedAt ? "Approved" : "Needs your approval"}
  </Badge>
);
