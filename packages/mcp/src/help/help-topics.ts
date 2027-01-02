import { scriptGuide } from "@packages/core/scripts/script-prompt";
import { MOVEMENT_RULES } from "@packages/core/takes/write-movements";

/**
 * What an agent can read with help_get. A new topic is one more entry. Keep each one true to the
 * code: change it in the same change as the behaviour.
 */
export const HELP_TOPICS = {
  helperSkills: {
    title: "Helper skills: production know-how to load before you write",
    text: `Helper skills are named, reusable rules and guides of the way these videos are made: a hook, pacing, the ending question, covers, dialogue coverage, wardrobe, vehicles, shot prompts, Google Flow, and how to write and translate. The app's own writer, the checks of the import and you all use the same ones.
Before you write a script, a cover or a shot prompt, load the enabled skills of the category that fits, and follow them:
1. helperSkills_list with the storyId of the episode's story, enabledOnly true and a category: script, hook, cover, wardrobe, sequence, image-provider, voice or subtitles. For a whole script load script, hook, wardrobe, sequence and subtitles. For a cover, cover. For a translation, subtitles. When a picture service refuses something, image-provider.
2. helperSkills_get with each slug to read its markdown body.
Built-in skills ship with the app, are read only and have a version. Dialogue coverage (topic dialogueCoverage) is on by default. Continuous sequence is an option that is off until the user turns it on (helperSkills_setEnabled). The user can switch them off for all stories or for one story (helperSkills_setEnabled, with storyId for one story; enabled null makes a story follow all stories again). The user's own skills are made with helperSkills_create, changed with helperSkills_update and removed with helperSkills_delete, for all stories or for one (storyId). Make or change a skill only when the user asked.
The app puts the enabled skills of the right categories into the messages of its own writer (scripts_write, scripts_change, scripts_rewriteVersion), where they do not override its rules.
Checks of the import: scripts_importSequences returns warnings from the built-in skills that are on for the story: a silent stretch over 4 seconds (pacing), a first spoken line after 3 seconds or no dialogue of a character in the first 15 seconds (hook), two characters speaking in one sequence or a new place that does not open on a wide shot (dialogue-coverage), and clothes or state that contradict each other in one sequence (wardrobe). A warning never stops the import. Fix what it names and import again.
Cover plan: covers_get reads the plan of an episode with the template of the series (1080x1920, key content in the centred 1080x1080 safe zone), covers_save saves one image prompt, a headline of 3 to 6 words and the badge for each language of the story. The app does not draw the finished cover picture yet: use the plan to make it.`,
  },
  parts: {
    title: "What the parts are",
    text: `project: a folder for stories. Its videos go to the channels chosen for it.
story: a series in a project. Its world decides how it is drawn. Its languages are set once, when it is made (stories_create), and changed with stories_setLanguages; stories_list shows them. originalLanguage is the language of its scripts, and null only for an old story whose episodes disagree on it: then choose it with stories_setLanguages. The other languages are translations of the spoken lines.
episode: one video of a story. It has characters, places, one script, pictures, a voice and a video.
character: a person or animal in the library, which all projects share. Its identity sheet is the picture that shows who it is. An episode chooses its characters.
look: another outfit or condition of a character, with its own outfit sheet.
place: a location in the library, with one picture. A place that something changed for good is a place of its own.
world: a drawing style and its kinds of character. The worlds of the app are fixed, except for added kinds. A kind of the user's own world with subject adult has an outfit picture.
script: the hook, scenes, shots and spoken lines of an episode, and how it ends: a question with options (a vote), to be continued, or the end of the story.
positions: who is where in a scene, from the viewer's left to right, each with a side (left, center, right) and a spot.
pictures: one for each place and each shot of a script, and a main picture, with everybody in place, for each scene with two or more positions. Character and place sheets are pictures too.
voice: the recordings of the spoken lines, in parts. The last part is the vote or end card. An episode can also be told in the other languages of its story.
video: the pictures and recordings of an episode, made into one video.
post: the video of an episode on one channel, at one time, through Postiz.`,
  },
  workflow: {
    title: "The order of work from a project to a published episode",
    text: `1. projects_create, then stories_create (it starts with one episode). worlds_list shows the worlds. Give the languages of the story here: originalLanguage and languages, from English (en), Persian (fa), German (de) and Turkish (tr).
2. characters_create or episodes_chooseCharacters. places_create or episodes_choosePlaces.
3. characters_drawSheet, look at it with pictures_view, characters_approveSheet. The same for looks (looks_drawSheet, looks_approveSheet).
4. scripts_save (you write it; read the topic script first) or scripts_write (the app's AI writes it). Read it with scripts_get, then scripts_approve. New places and looks of the script enter the library with this.
5. Places without an approved picture: storyboard_draw with kind place (or places_drawPicture), then storyboard_approvePictures or places_approvePicture.
6. New looks of the script need their sheets: looks_drawSheet, looks_approveSheet.
7. Every scene with two or more people needs positions before its shots are drawn: give them in scripts_save, or set them with scripts_setScenePositions (scene ids from scripts_get). Then storyboard_draw with kind scene, look at each main picture with pictures_view, and storyboard_approvePictures with the scene id as itemId.
8. storyboard_draw with kind shot, then storyboard_approvePictures. storyboard_get shows what waits.
9. characters_chooseVoice for each speaking character, voice_record, voice_approve.
10. video_make, and video_status until it is there.
11. publish_writeText or publish_saveText. publish_getChannels, publish_chooseChannels.
12. publish_schedule, publish_status, publish_get. publish_takeBack takes back a post that waits.
The camera can follow the speaker: stories_setStyle with followSpeaker true, when the user wants it. Then video_make flies to the face of whoever says each line and uses the pictures, not Flow clips. It finds faces on this computer and tells people apart by their approved sheets. A line of the narrator, or of somebody whose face is not to be seen, shows the whole picture; a shot where no speaker is found moves as usual. Episodes made of videos stay as they are.
Positions keep people in their places from shot to shot. List everybody who is there, also those out of frame in a shot and those who only sit in the background. A good spot says seated or standing, on what, where and facing which way, such as "seated in a gold chair behind the table, facing the camera". A shot that already has its picture keeps it until you draw it again (storyboard_draw with its id as itemId). Somebody who moves for good needs a new scene with its own positions. Scenes with the same place, time, sheets and word-for-word equal positions share one main picture and one approval, so reuse the same words.
For each other language of the story: scripts_saveVersion or scripts_rewriteVersion (both with that language), scripts_approveVersion, choose voices with that language (characters_chooseVoice, voice_chooseNarrator), then voice_record, voice_approve, video_make and publish with language.`,
  },
  script: {
    title: "Writing a script: the director rules and the self-check",
    text: scriptGuide(),
  },
  approvals: {
    title: "What needs approval first, and what withdraws an approval",
    text: `The approve tools approve for real, the same as the user's click. Use them only when the user asked you to approve.

Needed first:
- an outfit sheet: the approved identity sheet of its character.
- the picture of a changed place: the approved picture of the place before.
- drawing the main picture of a scene: an approved script, approved sheets of everyone in its positions, and an approved picture of its place.
- drawing shots: an approved script, approved sheets of everyone in the shot, and an approved picture of its place. In a scene with a main picture also that picture approved, unless the shot is a flashback cut-in or has no characters.
- recording: an approved script (for another language, its approved lines) and a voice for each speaker.
- a video: the approved script, approved shot pictures and approved recordings.
- a post: a video that is current.

Withdraws approval:
- a new picture of a sheet or place, drawn or chosen, needs approval again. A new identity sheet also withdraws the outfit sheets of that character, and they must be drawn again from it. A new place picture also withdraws the places that changed from it.
- a new description or kind of a character, a new outfit or reference picture of a look, a new description of a place.
- a new style of a world, or new words or a new outfit picture of a kind.
- any change of a script (scripts_save, scripts_saveShot, scripts_importSequences, scripts_change, scripts_write, scripts_setEnding, scripts_setVote) withdraws the script, and the lines of the other languages must be read and approved again.
- scripts_saveVersion withdraws the lines of that language.
A shot keeps its picture and approval while its words, time, sheets and place picture stay the same. scripts_setScenePositions keeps the approval of the script. Changed positions need a new main picture and its approval, but a shot that has its picture stays approved and goes into takes and the video; only drawing it again waits. A recording stays while its words and voices stay the same. An episode keeps using the sheets and place pictures that its shots were drawn from, until storyboard_takeSheet or storyboard_takePlace.`,
  },
  jobs: {
    title: "How to start, watch and stop long jobs",
    text: `These return at once. Ask the status tool every few seconds until the work has ended.
- drawing: characters_drawSheet, looks_drawSheet, places_drawPicture, worlds_drawOutfit, storyboard_draw. Watch pictures_status, stop pictures_stop. A paused episode queue says why; pictures_clearQueue forgets it. The step waitingForPress or waitingForRetry means that the user has to press the button in the chosen service's page in Chrome, so tell them.
- writing by the app's AI: scripts_write, scripts_change, scripts_rewriteVersion, takes_writeMovements, publish_writeText. Watch writing_status, stop writing_stop.
- recording: voice_record. Watch voice_status, stop voice_stop.
- video: video_make. Watch video_status, stop video_stop.
- video clips of Flow (cost credits): flowVideo_make. Watch flowVideo_status, stop flowVideo_stop. Read the topic flowVideos.
- shot videos (takes): takes_make. Watch takes_status, stop takes_stop. takes_view shows start, middle and end frames; takes_approve approves one; takes_delete removes one.
- render queue (batch / night runs): renderQueue_add, renderQueue_remove, renderQueue_move, renderQueue_start, renderQueue_status, renderQueue_stop, renderQueue_setAfter, renderQueue_setOptions, renderQueue_summary. Only the render queue retries failed shots (up to its configured try limits) and pauses to cool the GPU. screensOffEnabled (off by default) covers screens with a black fullscreen window while running, closes on any key, Esc, or mouse move, reopens after idleMinutes (default 3), closes on end/stop, and never turns displays off or uses SC_MONITORPOWER.
- scheduling: publish_schedule. Watch publish_status. publish_stop works only before the first post is sent.
Only one job of each of these runs at a time, and it is shared with the user, who sees your work in the app. Individual jobs do not retry by themselves; the render queue retries failed shot videos within its time budget and try limits.
Gemini and Google Flow are used through tabgate (topic tabgate), which runs one request at a time, also for other programs, so drawing and writing can wait in line (step inLine). pictures_stop and writing_stop also cancel the request there. What was already sent to Google can still arrive.`,
  },
  errors: {
    title: "Common errors and what to do",
    text: `"already drawing / writing / recording / making a video / scheduling": watch the status tool and wait, or stop the job.
A warning (isWarning, or state warning in tabgate_status): stop working with Flow or Gemini, whichever warned, and tell the user. Other services keep working. Only the user can lift it, on tabgate's own page.
"tabgate is not running", "tabgate is not connected", or "tabgate did not answer": call tabgate_status and tell the user its nextStep. After "did not answer" or "tabgate was restarted", the user looks in Gemini or Flow before you try again, so that nothing is made twice.
"Approve ... first": see the topic approvals.
"This story does not use ...": that language is not one of the story (stories_list). Use one of its languages.\n"The episodes of this story do not agree on one original language": choose it with stories_setLanguages.\n"This picture was replaced", "This script was replaced", "The script has changed": read it again and use the new name or id. Every change of a script gives all its parts new ids.
A character without a voice: characters_chooseVoice.
A kind without an outfit picture: worlds_drawOutfit or worlds_chooseOutfit.
No service for pictures, voice or writing, or Postiz not connected: only the user can set these up in the app. Keys, sign-ins, plugins and connections are never done through MCP.
A paused picture queue: read its problem, fix it, then call storyboard_draw again.
A post that failed or is unknown: publish_refresh. Freeing the channel of a failed post is done by the user in the app.`,
  },
  tabgate: {
    title: "Gemini and Google Flow through tabgate",
    text: `tabgate is a separate program on this computer that works in the user's own Gemini and Flow tabs in Chrome. StoryPilot uses it while Gemini writes or Flow draws. Other services do not need it.
tabgate_status gives its state, what uses it (isUsedFor) and nextStep, the thing to tell the user. You cannot connect, install or start tabgate.
- ready: drawing and writing can start.
- notInstalled, notRunning: the user installs or starts tabgate.
- otherProgram: another program answers at its address. Nothing is sent to it.
- tooOld: the user updates tabgate.
- notConnected, removed: the user connects it under Connections in StoryPilot.
- waiting: the user allows StoryPilot in tabgate.
- chromeNotPaired, chromeOffline: the user pairs the extension, or opens Chrome.
- warning: Google warned on a site. Stop work with that site (Flow draws, Gemini writes) and tell the user. Other services keep working. Only the person lifts it, with a click on tabgate's own page. No tool, program or key can do that, and StoryPilot cannot either.`,
  },
  shotVideos: {
    title: "Episodes made of short videos instead of still pictures",
    text: `episodes_setVisuals makes an episode of pictures (the default, with a moving camera) or of video: each shot gets a short video, made from its approved picture. Choose it before the script is written. A new episode takes over the choice of the one before.
Who is seen speaking decides how many videos a shot needs:
- nobody (narration, a voice from outside, a person seen from behind): all languages share one video.
- one person: one video for each spoken language, because the lips differ.
- two or more: a video moves the lips of one person only. Until somebody chooses, the one with the most lines is seen speaking and the others are heard while their lips stay still, and takes_status says so in the field warning of the shot. Cut the shot on every speaker change with scripts_splitShotBySpeaker (topic dialogueCoverage), choose the one who is seen speaking with scripts_setShotSpeaker (the warning stays), or keep its picture with scripts_setShotVisual.
- over the shoulder: the listener is seen from behind with no face, so only one face talks. People who do not speak get a quiet listening movement, such as a blink or a small nod, with closed lips.
scripts_setShotMovement sets the one small movement of a shot. takes_writeMovements has the app's AI write those that are missing. These choices keep the script approved. They stay with a shot while the words of its picture stay the same; a new picture text clears the movement.
Rules for a movement:
${MOVEMENT_RULES}
stories_setSpeech sets, for each language of the story, if the video model speaks by itself (model) or if the lips follow the approved recording (recording), and which language is heard. stories_getSpeech reads it.
takes_status shows every shot's kind, movement, prompt, waitingFor reasons and saved takes. takes_make makes one short video (omit language for shared shots, omit seed for a fresh seed on retry). takes_view extracts start, middle and end frames to inspect before approving. takes_approve approves a take (only when the user asked), takes_delete removes one, and takes_stop stops the running job.
scripts_importSequences imports a sequence-based script JSON (one sequence = one shot; with dialogue coverage one for each speaker turn), splitting sequences over 10 seconds into chained clips sharing the same start frame, checking fixed left/right character positions, and rejecting talking sequences that start on a kissing or closed-mouth pose. It saves no positions (topic workflow).
Where a new place or time opens, the finished video dips to black for 0.3 seconds. The length of the video, the voice and the subtitles do not move.`,
  },
  dialogueCoverage: {
    title: "Dialogue coverage: cut on every speaker change, and rebuild an episode with it",
    text: `The editing of a professional drama reel. In dialogue, every change of speaker is a cut, and each shot shows only the person who talks, so that a video of the shot moves one pair of lips and the picture stays sharp. This is the default. The helper skill dialogue-coverage (category sequence) holds the rules, and the app's own writer and the checks of the import follow it. The older rule, one continuous shot for a whole scene, is the option continuous-sequence, off until the user turns it on.
Rules:
- One shot for each speaker turn. Consecutive lines of the same speaker may share a shot.
- Frame the speaker as a close-up or medium close-up, or over the shoulder of the listener: the listener is seen from behind with no face, and only the speaker's face talks.
- Short reaction shots (1 to 2 seconds, no line) of the listener where a line lands: a look, a blink, a small nod, lips closed.
- A wide establishing shot opens each new place or time. The video dips to black there (0.3 seconds, no shift of voice, subtitles or length).
- Every entrance, exit, sit and stand happens on screen, in a shot of its own.
- Each character keeps the same side of the screen in a place (the 180-degree rule). A new shot continues the state of the shot before it: no pop-ins.
A new episode: load the helper skills of category sequence (topic helperSkills), write with scripts_save or scripts_importSequences (one sequence for each speaker turn), read the warnings of the import, then scripts_reviewCoverage until issueCount is 0.
Rebuild the shots of an existing episode with these rules (scripts_get first, and the user decides when to approve):
1. helperSkills_list with the storyId, category sequence, enabledOnly true; helperSkills_get dialogue-coverage and shot-prompts-scene-master.
2. scripts_get, then scripts_reviewCoverage with the episodeId. Its shots say who speaks, how many speaker turns each has, and the issues two-speakers and no-establishing-shot.
3. For each shot with two-speakers, scripts_splitShotBySpeaker with the episodeId and the shotId. Without pictures, each turn becomes a close-up crop of its speaker from the picture of the shot (no new picture to draw). With pictures, one new picture text for each turn in order (a close-up, or over the shoulder with the listener seen from behind), the turns are drawn again. Every call gives all shots new ids, so use newShotIds, or read scripts_get again, before the next split.
4. Tune a crop with scripts_setShotFraming (framing, cropX, cropY, cropZoom). Tune a picture or a line with scripts_saveShot.
5. To add a wide establishing shot, a reaction shot, or an entrance or exit on screen, write the whole script again with scripts_save (a silent shot has an empty lines list) or scripts_importSequences: a shot whose picture words are the same keeps its picture. scripts_save keeps only the positions that you give, and scripts_importSequences saves none: set them again with scripts_setScenePositions (topic workflow). scripts_change has the app's AI re-plan the script from your note instead (read the topic script first). Then scripts_reviewCoverage again.
6. The user approves the script (scripts_approve, only when asked). Then storyboard_get shows what to draw, storyboard_draw with kind scene for the main pictures that are missing, storyboard_approvePictures (only when asked), then storyboard_draw with kind shot for the shots with new pictures, storyboard_approvePictures (only when asked), voice_status and voice_record (only for what needs a recording again), takes_writeMovements, and takes_status: no shot has a warning any more.
7. takes_make for each shot (language for shots with a speaker), takes_view, takes_approve (only when asked), then video_make.
A shot with two speakers is never made silent without a word: takes_status gives its warning, and scripts_splitShotBySpeaker is the fix.`,
  },
  flowVideos: {
    title: "Video clips made by Google Flow (costs credits), and using them in the video",
    text: `A scene is one clip of about 8 seconds that Google Flow (Veo 3.1 Lite, 9:16) makes from a start frame, optionally an end frame, and a prompt. It covers shots of the script that follow each other. tabgate presses the buttons in Flow.
1. The script is approved. scenes_set with the episodeId and every scene in order: prompt, shotIds, and optionally startFrame and endFrame (each {file} or {picture}). Without startFrame, the approved picture of the first shot is used. Write the prompt in English: what moves, the camera, who speaks which words and how, and the sound. Keep names of real or well-known people out of it, or Flow refuses.
2. Only when the user asked for it: flowVideo_make with allowCredits true. Every clip costs credits. Watch flowVideo_status; flowVideo_stop stops.
3. A failed scene carries the exact words of Flow in problem. Change its prompt or frames with scenes_set and make it again. When maybeSent is true, Flow may already have the video: the user can look in Flow, and scenes_attachVideo puts that file on the scene. scenes_attachVideo also takes any other mp4.
4. Trim a clip with trimStartSeconds and trimEndSeconds in scenes_set.
5. video_make uses the clips with their own sound, one after another with the subtitles of their lines, then the end card. The shots that a clip covers need no picture, recording or shot video; all other shots are made as before. The end card still needs its recording. A language that is heard in the words of another one uses the same clips with its own subtitles; a language with its own speech does not use them.
A rewrite of the script gives the shots new ids: set shotIds again (scenes_list shows coverageProblem).
Nothing is sent to Flow a second time by itself. A failure that is not about one scene, such as no credits, a timeout or a problem in the Flow page, stops the queue until flowVideo_make is called again. Otherwise the queue goes on after a restart of the app.`,
  },
  localVideo: {
    title: "Videos made from pictures on this computer",
    text: `StoryPilot can turn a picture into a short video with WanGP, a separate free program that the user installs. It runs on the graphics card of this computer, costs nothing and needs no internet.
localVideo_status gives its state and nextStep, the thing to tell the user. You cannot install WanGP or choose its folder.
- ready: videos can be made. warnings name what is not tested on this computer.
- broken: problem says what is wrong, such as a WanGP of another version or a missing model. The user fixes it.
- notConnected: the user chooses the folder of WanGP under Connections in StoryPilot.`,
  },
} as const;
