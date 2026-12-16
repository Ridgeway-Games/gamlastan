<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Game logic and state live in plain TS under src/game, never importing React; React only mounts the canvas and draws overlays from Engine snapshots. Why: the game is developed further elsewhere.
- Map, dialogue and palette data live only in src/content JSON; no hex colours or game text in code. Why: recolour by swapping palettes, edit content without code.
- Engine constants belong in src/game/config.ts. Why: one place to tune.
- The story is script steps in src/content/scripts.json run by the engine's script runner; effects, once-only tracking and conditions are engine logic, and maps only name script ids. Why: new scenes are added as content, not code.
- Hidden values (integrity, leverage, flags, counts) never enter UiSnapshot; hidden counters are named in chapter.json "counts" and raised by a script's "count" effect; only the debug panel reads them through Engine.debugInfo(). Why: they must never show during play.
- Menu pausing belongs to the engine; React renders the notebook from the snapshot. Why: menus cannot advance gameplay.
- The console shell and dialogue box read --pal-* from the fixed shell palette; overlays inside the game screen read --scene-* from the scene's palette. Why: scenes recolour without changing the shell.
- Game progress is validated and saved in localStorage, restored after hydration; no game server functions or online integrations. Why: the game runs locally without accounts or network services.
- Notebook clues are ids in src/content/clues.json, added by a script's "clue" effect and tested with "clue:id" conditions; a "pick" step asks the player to choose clues and runs the matching script. Why: evidence and deductions stay content.
- Hiding places and talk-across-the-counter tiles are map "spots"; optional finds glint only on maps with "hints": true, vital ones (prop or spot "clue") always, and harder after HINT_ASSIST_MS without progress. Why: hints taper by scene without code changes.
- Scripted prompts on movement are map "triggers" (tiles that start a conversation when the player tries to step onto them, optionally as if talking to a named actor); the engine never hard-codes positions. Why: exits and ambushes stay content.
- Sitting actors are ordinary one-tile sprites placed beside a table tile, as the drinker is; no furniture is drawn inside a character's tile. Why: the figure must read as a person at a table.
- Lettering on wall signs and boards is pixel rows in src/content/signs.json drawn by render's drawSign. Why: sign wording stays content.
- Travel between scenes is content: door spots and triggers run choice scripts whose options run "scene" steps; a revisited scene changes through actor and prop "requires", and progress gates are script conditions. Why: going back for missed clues needs no engine code.
- A script's "run" list hands over to the first script that applies; "runAll" queues every listed script that applies, in order. Why: doors and deductions rely on first-match, scenes with optional asides need all.
- Races are a "race" script step; dogs and per-race result tables live in src/content/races.json, the maths in src/game/race.ts. Why: results can be randomised later without touching scripts.
- The save records the script step on show (state.at) and a reload resumes there; a card is saved the moment its step runs. Why: payments and hidden changes must never repeat by replaying a conversation.
- Scene splash pointers live in src/content/stills and are selected by map splash ids; the engine pauses until A and saves the pending splash, while React shows the original-resolution image. Why: arrivals preserve detailed art without advancing or replaying story effects.
- In-game sound is the plain-TS module src/game/chapter-audio.ts, synthesised from src/content/chapter-audio.json with no audio files; one step clock schedules music and weather together, effects are throttled one-shots outside that clock, and a map names its weather. Why: layers can never drift, and scores and weather stay content.
- There is no loading screen; the game opens on the title. Title music is the plain-TS Web Audio controller in src/game/loading-music.ts with melody data in src/content/loading-music.json, started only by a tap on the title's music button (which also switches the phone audio session to media playback) and closed on leaving the title, page hiding or unmount. Why: the supplied melody stays editable, is audible with a phone's silent switch on, and never leaks into gameplay or SSR.
