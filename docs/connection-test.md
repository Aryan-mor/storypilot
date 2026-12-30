# Testing a connection

On **Connections**, each service has **Test**. The add and edit forms have it too, so you can try
the values before you save. Testing never saves a key, a service or a plugin setting.

The check is cheap and read-only where the service allows it:

| Connection                              | What is checked                                                    |
| --------------------------------------- | ------------------------------------------------------------------ |
| Google AI Studio                        | Lists models with the key                                          |
| Google Vertex AI                        | Gets a token from the service account, then lists publisher models |
| OpenAI                                  | Lists models with the key                                          |
| OpenRouter                              | Asks `/key`, because the model list can be public                  |
| Other service                           | Lists models at the address, with the key if there is one          |
| Command line                            | Looks for the program. Does not run the command                    |
| Plugin                                  | Looks for the installed files. Does not run the plugin             |
| Gemini in Chrome, Google Flow in Chrome | Whether the Chrome extension is connected                          |
| Postiz (Accounts page)                  | Lists channels with the key                                        |

A saved key is used when the form leaves the key empty, and only while the type and address stay
the same. A saved key is never sent to another host.

The result says whether it worked, or why it failed: a refused key, no network, a timeout, a quota
or billing limit, a local service or the extension that is not running, invalid settings, or an
answer StoryPilot cannot read. Keys are not shown in the result.

## Agents

While MCP is on, an agent can call `connections_list` and `connections_test`. The test takes only
an id of a saved or built-in connection. It cannot add, change or remove a service, cannot run a
command, and cannot send a saved key to an address the agent chooses.

The MCP server runs inside StoryPilot. There is no separate MCP program that can open the encrypted
keys: Electron's `safeStorage` belongs to the running app. Tests therefore work only while
StoryPilot is open. The tools never return a key.
