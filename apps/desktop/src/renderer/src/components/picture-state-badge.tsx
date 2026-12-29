import { ApprovalBadge } from "@/components/approval-badge";
import { Badge } from "@packages/ui/components/badge";

interface PictureStateBadgeProps {
  isApproved: boolean;
  /** Drawn from an older picture, so it has to be made again. */
  isOutdated: boolean;
  picture: string | null;
}

/** What still waits for the user, said on a card of the library. */
export const PictureStateBadge = ({ isApproved, isOutdated, picture }: PictureStateBadgeProps) => {
  if (!picture) {
    return <Badge variant="outline">Not drawn</Badge>;
  }
  if (isOutdated) {
    return <Badge variant="outline">Outdated</Badge>;
  }
  return isApproved ? null : <ApprovalBadge approvedAt={null} />;
};
