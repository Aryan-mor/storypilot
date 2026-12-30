/** Turns "the port is taken" into something the user can act on. */
export const portProblem = (error: NodeJS.ErrnoException, port: number, hostName: string): Error =>
  error.code === "EADDRINUSE"
    ? new Error(`Another program is using port ${port}. Close it, then start ${hostName} again.`)
    : error;
