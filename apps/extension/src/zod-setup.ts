import { z } from "zod";

// Extensions may not build code from text, which Zod does to be faster. This must run before any
// schema is made, so it is the first import of the background worker.
z.config({ jitless: true });
