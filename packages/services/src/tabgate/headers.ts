/** The extras of a request. What is empty or missing is left out. */
export const tabgateHeaders = ({
  accounts,
  chat,
  project,
}: {
  accounts?: readonly string[] | undefined;
  chat?: string | undefined;
  project?: string | undefined;
}): Record<string, string> => ({
  ...(accounts && accounts.length > 0 && { "X-Tabgate-Accounts": accounts.join(", ") }),
  ...(chat !== undefined && { "X-Tabgate-Chat": chat }),
  ...(project !== undefined && { "X-Tabgate-Project": project }),
});
