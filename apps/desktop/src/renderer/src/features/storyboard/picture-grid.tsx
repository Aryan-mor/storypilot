import type { ReactNode } from "react";

export const PictureGrid = ({ children }: { children: ReactNode }) => (
  <ul className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-x-3 gap-y-5">
    {children}
  </ul>
);
