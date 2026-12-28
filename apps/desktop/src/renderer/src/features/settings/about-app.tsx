import { ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@packages/ui/components/button";
import { REPOSITORY_URL } from "../../../../shared/about";

export const AboutApp = () => {
  const [version, setVersion] = useState("");

  useEffect(() => {
    void window.storypilot.about.readVersion().then(setVersion);
  }, []);

  return (
    <section aria-labelledby="about-heading" className="mt-10">
      <h2 className="mb-2 font-medium" id="about-heading">
        About
      </h2>
      <div className="flex flex-wrap items-center gap-x-4">
        <p className="text-sm">Version {version}</p>
        <Button
          // The button adds its own padding when it holds an icon.
          className="h-auto px-0 has-[>svg]:px-0"
          onClick={() => {
            void window.storypilot.about.openRepository();
          }}
          variant="link"
        >
          {REPOSITORY_URL.replace("https://", "")}
          <ExternalLink aria-hidden />
        </Button>
      </div>
    </section>
  );
};
