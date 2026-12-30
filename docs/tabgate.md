# StoryPilot and tabgate

StoryPilot uses Gemini and Google Flow through [tabgate](https://github.com/Aryan-mor/tabgate), a separate
program that works in your own Chrome. StoryPilot talks to it over HTTP on this computer and holds none of its
code. Other services, such as an API key or a command line program, work without it.

Installing, pairing the extension, the commands, the API and troubleshooting are in tabgate's own guide, in the
folder [`docs/guide`](https://github.com/Aryan-mor/tabgate/tree/main/docs/guide) of its repository.

## Connect

1. Install and start tabgate. Pair its Chrome extension on tabgate's page.
2. In StoryPilot, open **Connections**, then **Services**, and choose **Connect** on the tabgate card.
3. tabgate opens its page. Click **Allow** there, if it shows the same code as StoryPilot.

The key that StoryPilot gets is saved encrypted. StoryPilot checks that the server knows the key before it
sends it. If the button does not work, choose **Enter address and key**: tabgate shows both under **Settings**.
**Disconnect** forgets the key in both programs.

Without a connection, a job that needs Gemini or Flow does not run, and no other service is used instead.

## Warnings

When Google warns about limits or unusual activity, tabgate stops all work on that site. StoryPilot shows the
warning, with a button that opens tabgate's page. Look at the site in Chrome, then click **Unlock** on that
page.

A warning holds back only the jobs that would go to the warned site: pictures from Flow, or writing by Gemini.
Every other service keeps working, and Flow or Gemini stays held back if you switch to another and back.

**Only a person's click there lifts a warning.** StoryPilot cannot, and neither can an agent through MCP, another
program, a key or a command. StoryPilot only learns from tabgate that the warning is gone.

## Move from a version with the built-in extension

Your stories, pictures, Flow projects, Gemini chats, chosen services and Google accounts stay as they are. The
database does not change for this move.

1. Before you update, finish or stop what is being drawn or written, and look at any warning. A warning that
   the old version showed is not passed to tabgate. StoryPilot forgets it once tabgate is connected and holds no
   warning itself.
2. Install the new StoryPilot and tabgate.
3. In Chrome, turn off or remove StoryPilot's old extension. Add tabgate's extension and pair it.
4. Connect, as described above.

Other programs that used StoryPilot's Local API need tabgate's address and a key from tabgate. Their saved
conversations are not carried over. The old files of the pairing and the Local API stay in StoryPilot's data
folder, and nothing reads them.

## Go back

1. Close StoryPilot. Run `tabgate autostart off`, then `tabgate stop`, so that the ports are free.
2. Install the last StoryPilot build from before the move that has the same database migrations. An older
   release, such as 0.1.13, may not open the current database. To go back that far, you need a copy of the data
   folder from before the update.
3. In Chrome, turn off tabgate's extension and load the one of that build. Pair it on StoryPilot's **Chrome**
   page. A pairing from before still works if that extension was never paired with tabgate.
4. Turn on the Local API again if you need it. Its old key is still there.

Pictures continue in the same Flow projects, because StoryPilot kept saving their paths. The old version does
not know a warning that tabgate holds, so look at the site before you go on.
