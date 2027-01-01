# Fixed positions in a scene

Status: built on `feat/scene-positions`.

## Problem

Every shot is drawn alone, from the character sheets and a picture of the empty place. Nothing says
where the others sit, so people change places between shots, or a close-up shows their table empty.

## Solution

1. **Positions.** A scene says who is where: a list from the viewer's left to right, each with a side
   (`left`, `center`, `right`) and a spot ("seated in a gold chair behind the table, facing the camera").
2. **Main picture.** A scene with two or more positions gets one picture of everybody in place, drawn
   from their sheets and the place. The user approves it like every picture.
3. **Position lock.** Shots of such a scene are drawn from the sheets and the main picture, and their
   prompt says where everybody is. Somebody whose seat is in view is drawn in it, also when the shot
   does not name them. Only a close-up leaves the others out.

Somebody who moves for good starts a new scene with its own positions, as a changed place does.

## Rules

- **Limit.** A service takes `MAX_REFERENCES` (5) pictures. So the main picture takes the place of the
  place picture in a shot, which shows the same place, and a scene has at most `MAX_PEOPLE` positions.
- **Everybody's sheet.** A shot is also sent the sheets of the others in the scene, as many as fit in the
  limit, because they are too small in the main picture to copy a face, hair or clothes from. They
  have no part in the key of the shot.
- **No lock** for a scene with fewer than two positions, a shot without characters, and a shot that is a
  flashback cut-in. Those are drawn exactly as before, with the same prompt.
- **Saved pictures stay.** The key of a shot picture is still made from its words, its time, its sheets
  and its place picture, never from positions or the main picture. Adding positions loses no picture
  and no approval. Whoever wants the lock on an old shot makes it again.
- **Key of a main picture:** `"scene"`, the time, and the character, side and spot of each position, with its sheets and the place
  picture as references. So it survives a new version of the script, whose scenes get new ids.
- **Waiting.** A main picture waits for the same things as a shot. A locked shot also waits until the
  main picture of its scene is approved: "Approve the main picture of scene 3 first".
- **Waiting blocks drawing only.** A shot that has its picture stays approved and ready while the main
  picture is missing, drawn again or not approved. Takes, scenes and the finished video go on.
- **Side and order are fixed, the pose is not.** Where the text of a shot gives a person in the frame
  another pose, such as sitting down, the text wins.
- **Extras.** A person in a shot who has no position, such as a waiter who comes by, is drawn as the text
  says. When nobody in the shot has a position, the others are only "out of the frame".
- **Shared.** Scenes with the same place, time, sheets and positions have one key, so they share one
  main picture, and one approval counts for all of them.
- **Look.** A person wears in the main picture what they wear in the first shot of the scene that shows
  them, or their own clothes when no shot does. Flashback cut-ins do not count.

## Names

| Part             | Name                                                                                                                                                 |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Table            | `scene_positions` (`scene_id`, `character_id`, `position`, `side`, `spot`), deleted with the scene                                                   |
| Values           | `SIDES = ["left", "center", "right"]` in `packages/db/src/scripts/style-enums.ts`, type `Side`                                                       |
| Type             | `ScenePosition = { characterId: CharacterId; side: Side; spot: string }`                                                                             |
| On a scene       | `positions?` in `SceneContent` and in the script schema (empty when left out), `positions` always in `SavedScene`                                    |
| Limit            | `TEXT_LENGTHS.spot = 200`                                                                                                                            |
| Write            | `setScenePositions(db, sceneId, positions): boolean` in the query file                                                                               |
| Command          | `scripts.setScenePositions` `{ sceneId, positions }`, effect `write`, keeps approval and ids. An empty list removes them                             |
| Storyboard item  | kind `"scene"`, id `SceneId`, title `Scene 3`, source: the place. `ITEM_KINDS = ["place", "scene", "shot"]`, which is also the order to draw them in |
| `storyboard.get` | a third list, `scenes`: only the scenes with a main picture                                                                                          |
| In the app       | "Positions" on a scene of the script, "Main pictures" between Places and Shots                                                                       |

## Later

The camera that flies to the speaker, shots cut from the main picture, and a check of positions with
local face detection.
