export const SITES = ["flow", "gemini"] as const;
export type Site = (typeof SITES)[number];

export const SITE_NAMES = { flow: "Flow", gemini: "Gemini" } as const satisfies Record<
  Site,
  string
>;

/** Where the host keeps the warnings, so that they are still there after a restart. */
export interface WarningStore {
  read: () => ReadonlyMap<Site, string>;
  write: (warnings: ReadonlyMap<Site, string>) => void;
}

/** A warning of a site about limits or unusual activity. Nothing starts there while it is kept. */
export interface WarningLock {
  lock: (site: Site, problem: string) => void;
  /** What the site warned about, until a person looked at it. */
  read: (site: Site) => string | undefined;
  /** Only for a person who looked at the site. Never for an agent or another program. */
  unlock: (site: Site) => void;
}

export const createWarningLock = (
  store?: WarningStore,
  onChange: () => void = () => undefined,
): WarningLock => {
  const warnings = new Map(store?.read());

  const save = (): void => {
    try {
      store?.write(warnings);
    } catch {
      // The lock still holds until the app closes, and the report must go on to the job.
    }
  };

  return {
    lock: (site, problem) => {
      warnings.set(site, problem);
      save();
      onChange();
    },
    read: (site) => warnings.get(site),
    unlock: (site) => {
      if (warnings.delete(site)) {
        save();
        onChange();
      }
    },
  };
};
