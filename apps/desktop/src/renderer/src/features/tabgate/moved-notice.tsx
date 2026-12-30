import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CONNECTIONS } from "@/sections";
import { Button } from "@packages/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@packages/ui/components/dialog";

/** Shown once after the update, to a user whose Gemini or Flow needs tabgate now. */
export const MovedNotice = () => {
  const [isShown, setIsShown] = useState(false);

  useEffect(() => {
    void window.storypilot.tabgate.takeNotice().then((isDue) => {
      // A second question answers no, and must not close what the first one opened.
      if (isDue) {
        setIsShown(true);
      }
    });
  }, []);

  const close = (): void => {
    setIsShown(false);
  };

  return (
    <Dialog onOpenChange={setIsShown} open={isShown}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Gemini and Flow moved to tabgate</DialogTitle>
          <DialogDescription>
            Gemini and Flow now run through tabgate, a separate program. Your stories, pictures and
            Flow projects are unchanged. Install tabgate, connect it and pair the extension once
            more.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button onClick={close} variant="ghost">
            OK
          </Button>
          <Button asChild>
            <Link onClick={close} to={`/${CONNECTIONS.slug}`}>
              Open Connections
            </Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
