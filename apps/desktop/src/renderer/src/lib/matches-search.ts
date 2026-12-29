/** Whether a name contains what the user typed, whatever the case. */
export const matchesSearch = (name: string, search: string): boolean =>
  name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
