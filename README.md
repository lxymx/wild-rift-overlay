# Wild Rift Manual Overlay

A small control room (Hub) with two stream overlays for Wild Rift:

- **Draft overlay** (`/overlay/draft`): pick and ban board.
- **In-game overlay** (`/overlay/game`): objective spawn timers and team panels.
- **Bracket overlay** (`/overlay/bracket`): animated tournament bracket graphic built from the tournament teams and schedule. Every stage you ticked gets its own bracket, using the matches for that stage. Play-ins shows its groups of 4 teams and says which teams advance to the next stage. It has no on/off switch; every page reload plays the animation again.

The Hub page sends every change to the overlay pages in real time. Add the overlay pages to OBS as Browser Sources.

## Requirements

- Node.js 20 or newer
- npm
- OBS Studio (to show the overlays on stream)

## Setup

1. Install the packages:

   ```bash
   npm install
   ```

2. Build the overlay pages and start the Hub server:

   ```bash
   npm run serve
   ```

   `npm run serve` runs `npm run build` and then `npm start`. To start again later without a new build, run `npm start`.

3. Open the Hub in your browser:

   ```
   http://localhost:3001
   ```

   The server listens on port `3001`. To use another port, set `PORT`, for example `PORT=4000 npm start`, and use that port in the links below.

## Add the overlays to OBS

1. In OBS, click **+** under **Sources** and choose **Browser**.
2. Set **Width** to `1920` and **Height** to `1080`.
3. Set the **URL**:
   - Draft overlay: `http://localhost:3001/overlay/draft`
   - In-game overlay: `http://localhost:3001/overlay/game`
   - Bracket overlay: `http://localhost:3001/overlay/bracket`
4. Keep the page background transparent (it is transparent by default).
5. Click **OK**.

The Hub also has an **Open window** button to preview an overlay in a browser window, and a **Copy OBS URL** button to copy the link.

## Use the Hub

### Modes

When you first open the Hub, it asks you to choose a mode:

- **Test mode**: use the draft and in-game overlays freely with any team and any data.
- **Tournament mode**: set up a tournament first. Click **Change mode** at the top right to go back and choose again.

### Tournament setup

Tournament mode runs a 3-step setup:

1. **Details**: tournament name, an optional **Tournament default logo** (used for teams without a logo) and the stages. Tick a stage (Play-ins, Group stage, Swiss stage, Playoffs / Knockout rounds), then choose its format: Single elimination, Double elimination, Swiss format (for Group stage and Swiss stage) or Other format (type your own).
2. **Teams**: choose how many teams, then fill in each team: team name, team color, an optional team logo (if empty, the tournament default logo is used), coach and 5 players in role order: Top, Jungle, Mid, Bot, Support. The players fill draft slots P1 to P5 in this order when you load a match. If Play-ins is ticked, the **Play-ins groups** section at the bottom makes groups of 4 teams (Group A, Group B, ...). You can change the teams in each group, choose how many teams advance from each group (Top 1, 2 or 3) and click **Auto make groups** to split the teams in list order.
3. **Schedule**: add matches with a stage (the stages you ticked), the two teams, a date, a time and the best of (Bo3, Bo5 or Bo7).

After setup, the Hub shows a **Tournament** card with the schedule. Click **Load match** on a match to fill the draft with both teams, their players, coaches, colors and the best of. Click **Edit setup** to change the tournament details again. Click **Create** at the top right to start a new tournament: the current tournament is saved in **Previous tournaments**, and the new one starts with zero champion stats. All previous tournaments stay in the **Previous tournaments** list; click **Open** to go back to one with its own setup and champion stats. Stats belong to each tournament only.

### Overlays

- **Show: on / off**: show or hide each overlay.
- **Open window**: open the overlay in a separate window.
- **Copy OBS URL**: copy the overlay link for OBS.

### Draft

- **Score**: set the series score (Bo3, Bo5 or Bo7).
- **Sponsors**: add up to 4 sponsor images for the top bar.
- **Timer**: seconds for each draft step, the current step, **Start the game** to start the timer bar, and **Back / Next** to move between steps.
- **Team box** (blue and red): team tag, team logo, coach name, ban colour, picks and bans.
  - Type a champion name to fill its icon. You can also upload your own icon.
  - **Lock** locks a slot. On the active pick step, locking a slot or pressing **Next** moves to the next step.
  - At a pick step that is not P1, locking P1 or pressing **Next** swaps P1 with that step's slot (for example P1 and P4). P2 and P3 stay as they are.
  - Drag the **⋮⋮** handle of a pick onto another pick row on the same team to swap the champions.
- **Center logo** and **Center background**: images for the middle of the draft overlay.
  - **Clear draft**: clears both teams and resets the draft step.
- **Champion stats**: counted automatically. Locked picks and bans add to the counts, and the series score (+ / −) adds wins and losses for the picked champions. The overlay shows **Pick / Ban %**, **Pick Rate %** and **W-L** when a pick is locked, for 2 seconds, then the card shrinks back.

### In-game

- **Event name**, **game number** and **patch**.
- **Clock**: **Start / Pause**, **Reset**, **-1:00**, **+1:00**, or type a time (`mm:ss`) and click **Set**.
- **Dragon about to spawn**: choose **Infernal**, **Ocean** or **Mountain**. The dragon timer uses this icon.
- **Objective rows** (Dragon, Rift Herald, Baron, Elder): click **Blue kill** or **Red kill** to record the kill, or **Undo** / **Reset**.
- Objective timing:
  - Dragon: first spawn 6:00, respawn 4:15, leaves the pit at 18:30. Three dragons max.
  - Rift Herald: spawn 6:00, leaves at 11:30. One only.
  - Baron: appears only after the Rift Herald is killed.
  - Elder: appears only after 3 dragons.
  - Dragon buff bar: shows under the HUD for 6 seconds after the kill, then fades out.
  - Baron countdown: the side that got the Baron shows a 2 minute countdown.
- The overlay keeps the objective spawn timers in the top-left corner, apart from the team panels and clock in the top center.

## Saved data

- The Hub saves the live state in `data/state.json`.
- Uploaded icons are saved in `data/icons/`.
  - These files are created automatically and are not in git.
- To clear all saved data, stop the server and delete `data/state.json`, then start the server again.

## Project files

- `server.js`: local web server with the `/api/state`, `/api/events` and `/api/icon` routes.
- `shared/state.js`: shared state model, draft order, objective rules and timer helpers.
- `src/`: React pages for the Hub, the draft overlay and the in-game overlay, with their CSS.
- `public/`: champion icons, objective icons and role icons used by the pages.
- `worker.js`, `site/worker.js`, `site.manifest.json`: Cloudflare Worker demo of the Hub (for the Freebuff Sites preview). Not needed for local use.
