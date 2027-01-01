# Luke is the no0b of all nuuuubs

A street-view geolocation guessing game built with Vue 3, Vite and Pinia on the Google Maps JavaScript API. You are dropped at a random Google Street View location, you look around, and you pin your guess on a map. Each round is scored by great-circle distance, and a summary map shows every guess at the end.

## Quick start

```bash
npm install
cp .env.example .env.local   # then paste your Google Maps key into .env.local
npm run dev                  # opens http://localhost:5173
```

`.env.local` is ignored by git, so your key stays on your machine. Only `.env.example` (blank) is committed.

## How it works

| Piece | File | Role |
|---|---|---|
| Game store | `src/stores/game.js` | Holds the phase (menu, playing, result, summary), settings, rounds, scores and best score per region, and looks for each place ahead of time, so nobody waits for one: on the start screen for the settings showing, during each round for the next, and on the summary for "Play again". |
| Location finder | `src/lib/randomPanorama.js`, `src/lib/regions.js` | Samples a random point inside weighted regions with good coverage, then asks `StreetViewService` for the nearest official Google outdoor panorama, up to 64 times in one country before it moves on to another. In the World, a country's size counts but levels off (`worldWeight` in `src/lib/pickAreas.js`), at most 40% of a game's rounds are in countries under 50,000 km² (1 of 3, 2 of 5, 4 of 10), and a game never has the same country (or US state) twice, in any region: its searches share the countries already taken. The countries of the last 5 rounds sit out too (`src/lib/recentCountries.js`): the player's own in this browser, or for a challenge its creator's. A daily goes by its track's days before, never by a player's own rounds, as everyone gets the same places. A challenge's places are looked for ten at a time. |
| Rounds setting | `src/lib/rounds.js`, `src/components/RoundsField.vue` | Any number from 1 to one per country for the region and movement (`mostRounds`): World 115 in Move around and 212 in No move, Europe 48 and 52, Asia 30 and 49, Africa 14 and 43, the United States 51 (states and DC), Famous places 55. A game as long as that goes to the small countries and the recent ones too. If the last countries left have no photo to show, one comes up again. |
| Later screens | `src/screens.js`, `src/lib/deferred.js` | Everything past the start screen is one second download, fetched once that's up and after Firebase, so the first screen shows sooner. A new screen goes in `screens.js` and is used through `deferred('Name')`; importing it directly puts it back in the first download. |
| Getting ready | `src/lib/warmUp.js` | Fetches Google's libraries and the grey countries' outlines on the screen before a game, so the first round doesn't wait for them. It makes no map or viewer, so it uses no loads. |
| Script loader | `src/lib/googleMaps.js` | Loads the Maps JavaScript API once with `loading=async`, then pulls libraries with `importLibrary`. |
| Map helpers | `src/lib/mapHelpers.js` | Creates maps, coloured advanced markers and the dashed geodesic guess line. |
| Scoring | `src/lib/geo.js` | Haversine distance and a 5,000-point exponential score (`5000 * e^(-km / scale)`). From scoring version 8 the scale is `2000 * sqrt(5 / minutes)`, so short rounds forgive a miss more and long ones less, with 5-minute rounds unchanged and anything past 60 minutes, or no limit, counted as 60. From version 15, rounds over 5 minutes also take more off close misses and less off far ones, by raising `km / scale` to a power, `sqrt(5 / minutes)` but at least 0.5, and any pin within 150 feet gets all 5,000. New games have both in every region. If the Scoring setting is "Speed counts", that's multiplied by speed. Nothing else counts: since scoring version 6 there are no penalties for the wrong country, state or continent, and no latitude bonus. Each challenge saves its scoring version, so older ones keep the rules they were made with (version 5 took off 200 for the wrong country or US state and 300 for the wrong continent, and gave No move World a latitude bonus that earned some of that back). |
| Scoring info | `src/components/ScoringInfo.vue`, `ScoringRules.vue`, `ScoringChart.vue` | The "i" button on the cards and the "How scoring works" window, with every number taken from the scoring code. Sliders try out other round times, distances and guess times without changing the game, and the charts, points, formula and example follow them. The charts, of points by distance and by speed (`src/lib/scoringCharts.js`), use ECharts (`vue-echarts`), a big download that's only fetched once the window is opened. |
| How to play | `src/lib/howToPlay.js`, `src/components/HowToPlay.vue`, `GameBasics.vue` | The rules in plain words: the "How to play" link on the start card (how a round goes, each kind of game, and fair play: no outside help), and a box on every challenge's and daily's start page that says what its own settings mean. |
| Reigning champ | `src/lib/champ.js`, `src/components/challenge/ChampNote.vue` | On The Daily, Hare and Tortoise, for anyone signed in: whoever won the game yesterday, ranked as the leaderboard ranks them, with "3× title holder" after wins on days in a row. A shared first place names everyone. The note opens yesterday's board. Nothing about it moves, as motion makes some people sick.
| Confetti | `src/lib/topScore.js`, `src/components/Confetti.vue` | On the leaderboard, a three-second burst for whoever has just finished with the top score, unless they're the first to finish. A line says so in words too, which is all there is where the device asks for less motion. |
| Place penalties | `src/lib/places.js` | Works out the country and continent under a pin, from the same outlines the game picks spots from. Only older challenges (scoring 2 to 5) use it. |
| Movement setting | `src/lib/movement.js`, `src/lib/noMoveCountries.js` | Move around, or No move: one spot only. Also the Scoring setting for games with a time limit: "Accuracy only" (the default), or "Speed counts", with a 10-second free look and then a clock that lowers the score to a tenth, fastest at first. Rounds under a minute open with a 3-second countdown while the view loads. No move also uses people's 360° photos, which adds about 100 countries, and Tanzania, Madagascar and Guernsey come up only there. A country dropped from Move around stays clear on the guess map in a game that already has a place there (`areasFor` in `src/lib/countryShading.js`). |
| Shared map and viewer | `src/lib/sharedMap.js`, `src/lib/sharedPanorama.js` | One Google map and one Street View viewer per visit, moved between screens, because Google bills each new one. |
| Screens | `src/components/*.vue` | `StartScreen`, `PlayScreen` (Street View, HUD, timer, guess map), `RoundResult` and `GameSummary`. |

Street View is shown with road labels and the address box turned off so the answer isn't given away. Google's logo and "Report a problem" link to the exact spot, and its terms don't allow hiding them, so during a round they stay visible but do nothing when clicked (`stopSpotLinks` in `src/lib/sharedPanorama.js`). The Terms link works. It can't stop someone reading the address from the browser's developer tools.

The game walks with the arrow keys (and W and S) itself, in `src/lib/steps.js`: each tap goes straight to the next photo, where Google would drop taps made while it glides, and the keys work after a click on any of the game's buttons. On the guess map they still move the map. A first click or tap on the road is Google's, since it can jump further; those that quickly follow each step on the way that was clicked. Turning is Google's.

## Google Cloud setup

1. In the [Google Cloud console](https://console.cloud.google.com/), create a project and attach a billing account (Google requires one even for free-tier usage).
2. Enable **Maps JavaScript API** under APIs & Services, then create an API key under Credentials.
3. Restrict the key so it is useless to anyone who copies it:
   - Under **Application restrictions**, choose **Websites** and add `http://localhost:5173/*` plus the address you deploy to, if any.
   - Under **API restrictions**, allow only **Maps JavaScript API**.
4. Cap daily usage under APIs & Services, Maps JavaScript API, **Quotas**: set **Map loads per day** to 300. Google counts map and Street View loads together towards it. To let unused loads carry forward, set up the job in [`job/`](job/README.md), which then sets this number every night.
5. Add a budget alert under Billing, **Budgets & alerts**: create a $1 budget with email alerts at 50%, 90% and 100%, so you hear about any charge right away.
6. For production styling you can create your own Map ID under Map Management and set `VITE_GOOGLE_MAP_ID`. The default `DEMO_MAP_ID` is fine for personal use.

## Expected cost

Prices from the [Google Maps Platform pricing page](https://developers.google.com/maps/billing/pricing) as of December 2026:

| SKU | Free per month | Price after that | Used per 5-round game |
|---|---|---|---|
| Dynamic Street View | 5,000 loads | $14 per 1,000 | 1 per visit |
| Dynamic Maps | 10,000 loads | $7 per 1,000 | 1 per visit |
| Street View Metadata | Unlimited | Free | location lookups |

Street View is the limit, at roughly 5,000 visits a month before anything is billed. Moving around inside the viewer isn't a new load. Family play should cost $0. The daily limit keeps normal play inside both free allowances, but it can't tell maps from Street View: someone who deliberately loaded only Street View up to the limit every day could cost about $60 a month.

## Usage stats

`/admin` shows games and different signed-in players per day, the settings people choose, average scores with and without speed, the time zones games come from, the countries rounds take place in, challenge totals, join codes for open challenges, players' feedback, signed-in players by name, which pages players open and an estimate of Google usage.

- `src/lib/usage.js` adds to plain daily counters in the database (`stats/daily/DATE`), only on the live site. Nothing that identifies a player is sent; the time zone ("America/Denver") comes from the device's clock settings, and no IP addresses are looked up or saved. Challenge numbers come from the saved challenges (`src/lib/adminStats.js`).
- The database rules check that a challenge's total is its rounds added up. They can only do that for up to 10 rounds, so a longer one also saves `played`, the number of rounds done, and each round must add exactly its own points. The rules take up to 212 rounds: raise that (four places) if the game gets more countries, which a test checks.
- `src/lib/playerGames.js` saves a small record of each single player game (name, settings including whether speed counts, rounds played, points, start and finish times) under the player's account, only if they're already signed in with Google. Other single player games are in the daily totals only. Players can write only their own records, and can't change finished ones. Delete my data (in Settings) removes all of theirs.
- "Where rounds take place" (`src/lib/pickStats.js`, `LocationStats.vue`) adds up places by country. Challenges and dailies save their places, so past ones count too; a country is worked out from the exact borders when the page opens. Single player doesn't save places, so each round adds to a counter for its country (`pick-REGION-MOVEMENT-COUNTRY`), only from when that went live. Games the owner could still play are left out, so the page can't give their places away.
- `src/lib/pageViews.js` saves each page a signed-in player opens, for "Where players go": `pageViews/DAY/UID/ID` holds the page's name, the one before it (`entry` for the first of a visit), phone or wide, the time, `invited` in a challenge someone else created, and `card` on Home when the daily's card on a leaderboard sent them there. `src/lib/pageNames.js` names the pages, and never includes a challenge's code; a new page needs a name there and in `database.rules.json`. Players can only add their own, the owner's (anyone under `admins`) are refused, and Delete my data removes them. Days older than 90 are removed each time the admin page loads (`removeOldViews`), as there's no server to do it.
- Only accounts listed in the database under `admins/ACCOUNT_ID: true` can read the numbers; `database.rules.json` enforces it. Add one in the Firebase console, under Realtime Database. A Google account that isn't listed sees its own ID on the page.
- Anyone can add to the counters, because single player has no sign-in, but only one step at a time, and nobody can lower, delete or read them.

## Challenge

The **Challenge** tab on the start screen runs asynchronous challenges: one person creates a challenge (an optional name, region, number of rounds, time per round in whole seconds from 10 to 59, whole minutes from 1 to 180, or no limit, and how long it stays open, from 1 hour up to 7 days but never less than one person needs to play every round at the full time limit, unless that's over 7 days), shares the 5-character code or `/c/CODE` link (older `?c=CODE` links still work), and everyone plays the same locations on their own time. A challenge can only be joined with its link or code, unless its creator turned on "List it for everyone": the tab lists the open ones you created or joined, then any listed for everyone that you aren't in yet. Scores stay hidden until you finish; then the leaderboard shows everyone's totals and pins and updates live. Equal totals go to the shorter distance over all rounds (a round with no guess counts as half way round the world), and equal round scores to the shorter distance in that round (`src/lib/roundRankings.js`). After the closing time it shows the final standings and no one new can play.

It runs on Firebase (project `pinpoint-roam-8c75f`, free Spark plan) with Google sign-in and the Realtime Database. Challenges need a Google account, so each person has one entry on every device and appears under their Google name and photo.

| Piece | File | Role |
|---|---|---|
| Firebase setup | `src/lib/firebase.js`, `src/lib/firebaseSdk.js` | Initialises Firebase from the `VITE_FIREBASE_*` settings and handles Google sign-in. The Firebase library is more than half the download, so it's a file of its own (`firebaseSdk.js`), fetched once the first screen is up; only `firebase.js` imports it. |
| Addresses | `src/lib/route.js` | `/` is single player, `/play/CODE/ROUND` a single player game (kept in that browser by `src/lib/savedGames.js`, so a reload carries on, with the clock still running; Exit stops the clock and lists the game under "Paused games" on the Single player tab for a week), `/challenge` the Challenge tab and `/c/CODE` one challenge, so Back, Forward and reloads work. New ones need a `no-cache` header in `firebase.json`. |
| Challenge store | `src/stores/challenge.js` | Creates and opens challenges, saves each round as it is played, and mirrors the leaderboard live. |
| Screens | `src/components/challenge/*.vue` | Create/join menu, intro, play, round result and standings. |
| Security rules | `database.rules.json` | Challenges can't be changed once created; each player writes only their own result, only before closing and only until they finish. Only admins can list challenges; anyone signed in can open one by its code. Each player's own list (`myChallenges/UID`, code and closing time, written when they create or start one by `src/lib/myChallenges.js`) is theirs alone. A challenge made with "List it for everyone" has `listed: true`, and is also in `listedChallenges` (code and closing time), which anyone signed in can read. That's the one thing its creator can change later, from their own list, until it closes (`ListSwitch.vue`). |

**Daily challenges** (`src/lib/daily.js`, `DailyCard.vue`, `DailyLayout.vue`): three a day for everyone, World, Move around (`TRACKS`): The Daily, the main one (5 rounds of 3 minutes, accuracy only, the only one before December 23, 2026), and two featured games under it, Hare (5 rounds of 1 minute, speed counts) and Tortoise (3 rounds of 30 minutes, accuracy only). Each has its own places and leaderboard every day, and its own streak (`players/UID/streak` for The Daily, `players/UID/streaks` for the others; only The Daily's earns badges). All three use the scoring that goes by the round's time limit; dailies made before December 24, 2026 keep version 7. With no server on the free plan, the first person to open it finds the places and saves them under that track's code for the day (9, the track's letter, A for The Daily, B for Hare or C for Tortoise, then the day number; other codes never start with 9). The rules keep only the first save, only with that track's settings (or 5 minutes a round for The Daily, as it was before, for copies of the game still open from then), closing within 50 hours. A day is a date, by each player's own device: it starts and ends at their midnight, and everyone on that date shares its places and leaderboard. The board closes once the date is over everywhere (12:00 UTC the next day, `boardCloses`), which is when wins and all-time count it. Your own midnight is a hard stop: from then on you can't start, carry on or finish that day's, only see its board. Whoever opens a daily also finds the next day's places, for all three tracks, in the background and saves them under `dailyAhead/CODE`, which nobody can read until that day starts somewhere (only its `ready` flag). The time saved with them, `opensAt`, is midnight in Chicago, and the rules count from it: readable from 20 hours before, when the first time zone reaches that date, so from then on nobody waits for places.

**On to the daily** (`NextDailyCard.vue`): on a finished challenge's leaderboard, also when reopened later, everyone who played it and hasn't started any of today's dailies gets a card saying there are three new ones every day on the Home screen. Its button goes Home rather than to the daily, so they learn where it is, and the daily there has a still outline for that visit (`src/lib/dailyPointer.js`). It doesn't show on a daily's own board, or when the day's map loads are used up.

**Past challenges** (`/past`, `src/lib/pastChallenges.js`, `src/stores/past.js`, `PastPage.vue`): every closed daily (their codes follow from the date) and the closed challenges you created or joined, each opening its final leaderboard. All-time has one board for The Daily, with everyone (Hare and Tortoise count on neither board), and one for the challenges you played in. It ranks by average points per round, as a share of the most each game could earn, with 10 games at the group's average added to everyone's so a few good games count for less than many (`STARTING_GAMES`). A player needs 20 finished games on that board to be ranked (`FEWEST_GAMES`), and their first 10 are left out of the average (`PRACTICE_GAMES`). Games whose points go by the time limit count as if their rounds were 5 minutes, worked out from the saved distances. No maps load here.

Challenges from before `myChallenges` existed are added once with `node scripts/fill-my-challenges.mjs` (see the file).

**Deleting and hiding** (`src/lib/removeChallenge.js`, `src/stores/hidden.js`, `RemoveChallenge.vue`): on both lists, a challenge you created has Delete until someone else starts it, and Hide after that. Deleting removes the challenge for everyone, for good. The rules only allow it once there are no results, as they can't tell whose are there, so the creator's own result is removed first. Hiding (`hiddenChallenges/UID/CODE`, which only that player can read) takes it off your own lists only: its link still works and it counts in All-time. Dailies have neither.

**Your daily** (`src/lib/soloDaily.js`, `src/stores/soloDaily.js`, `SoloDailyCard.vue`): a single player daily for signed-in players, against their own scores only: average, best, streak and the last 7 days. It has the same three games as the group's, once a day each, all with scoring version 8, and its own places, the same for everyone, saved and hidden until their day like the group's (`soloDaily/CODE`), and its day also ends at the player's own midnight, even in the middle of a round. The streak, average, best and last 7 days are apart for each game. Until December 2026 there was one game a day, for which players chose the time limit and scoring (`players/UID/daily`, which nothing reads now; the rules still take it, for copies of the game still open). Those results have the daily's own codes and keep the `timeLimit` and `speed` they were started with (none means 5 minutes, accuracy only): they count for its streak and last 7 days, but for its average and best only with the same settings and the same points for the same miss. Each round is saved as it's played (`soloResults/UID/CODE`, which only that player and admins can read), so there's one go a day on any device. Exiting mid-round stops the clock: `pausedAfter` (how long the round had been going, in milliseconds) takes the place of `roundStartedAt` until any device carries on. Closing the tab doesn't stop it. Its address is `/play/DAILY/ROUND`, or `/play/DAILY-HARE/ROUND` or `/play/DAILY-TORTOISE/ROUND` for a featured game.

**Share** (`src/lib/shareResult.js`): a finished player can share their place and round scores as text (no places or distances).

**Streaks and badges** (`src/lib/badges.js`, `src/stores/player.js`, `/badges`): each player's daily streak, countries guessed right and badges are saved under `players/UID`, written and read only by that player (others can read the streak), each badge once. A country counts when it was the answer and the player's pin was in it too. A daily's result also keeps the streak up to that day (`challenges/CODE/results/UID/streak`, written once), which is what its board shows; `node scripts/fill-streaks.mjs` adds it to results from before that (see the file). Some badges have levels, Bronze to Platinum (`TRACKS`): right guesses in all (50, 200, 500, 1,000), saved per challenge in `players/UID/right/CODE` so each counts once, and different countries (25, 50, 100, all 212), and guesses within 1 mile, 1 to 10 and 10 to 100 miles, each guess in one band only (10, 50, 200, 500 each), saved in `players/UID/close/CODE`. Challenges finished before the levels existed are added once with `node scripts/fill-tiers.mjs` (see the file). Wins count when a closed board is seen, saved in `players/UID/wins/CODE` with how many players it had: First win needs 2, and the Wins badge (5, 20, 50, 100) counts those with 3 or more. A badge is dated by when the game that earned it was finished, however late its board is opened; `node scripts/date-badges.mjs` puts dates saved before that right (see the file).

**Settings** (the gear on the start card, `src/components/account/SettingsDialog.vue`) is a window over the start screen. It has its own address, `/settings`, so links to it work and Back closes it:

- Units are kept in the browser (`src/lib/settings.js`), so they work signed out. Every distance shown goes through `formatDistance` in `src/lib/geo.js`; scoring and saved distances stay in kilometres.
- The name on leaderboards is saved as the Firebase account's display name, which is what the database rules check names against. Finished challenges keep the old one.
- "What we store" lists what is saved and who sees it. Update it (`PrivacyBox.vue`) whenever the game starts saving something new.
- Send feedback (`src/components/account/FeedbackBox.vue`, `src/lib/feedback.js`), at the top of the window, takes bug reports and feature requests from signed-in players: `feedback/UID/r1` to `r99`, the most one account can send. Bug reports add the browser and window size. A player can't change what they sent, and only admins can read everyone's, on the admin page under Feedback, where each can be marked done. Admins can't send any from the live site or localhost, which uses the live database: the window links to the test site instead, so tests never mix with players' reports.
- Delete my data (`src/lib/deleteData.js`) removes everything under the player's account ID in one write, their results and round checks in challenges included, then their Firebase account. A new place that stores player data must be added to `pathsOf`, with a rule that lets its owner delete it. It finds challenges through `myChallenges/UID`. An admin who uses it loses admin access.

**Worth a look** (`src/lib/cheatFlags.js`, on the admin page): hints of cheating in challenges and the group daily. Players are never stopped or told. It lists scores that don't match the saved pin or total (past games too, except the first challenges, which had other scoring), two or more guesses within about 650 feet in under 15 seconds (not in Famous places), guesses more than 30 seconds past the limit, a speed score with a faster time than the database saw, and guesses within a mile after 20 seconds or more away.

- `checks/CODE/UID/ROUND` holds each round's `startedAt` and `guessedAt`, set by the database's clock, and `away` and `awaySeconds` from `src/lib/away.js`. Only admins can read it, and each value is set once. The game saves it beside the result and carries on if that fails.
- "Time away from the game" (`src/lib/awayReport.js`, `AwayReport.vue`), below it on the admin page, lists every round with time away for each player, however short it was and wherever the guess landed. It counts only time while the round's clock ran: time after the limit is taken off, and rounds without a limit are left out. Time away is saved with the guess, so a round without one is only counted. Single player games and Your daily aren't recorded.
- It can't see a second device, or someone reading the places from the database, and time away comes from the player's own browser.

**Daily limit** (`src/lib/dailyCap.js`, `CapNotice.vue`): Google gives no sign when its daily limit is reached, so the game compares the limit (`stats/limit`, saved by the job in [`job/`](job/README.md), or 300 without it) with today's loads and turns Start off until midnight Pacific. Today's loads are the game's own `maps` and `viewers` counters added together, or Google's count from the job's last hourly run if that's higher, since Google also counts testing. A visit that already has its map carries on. This is only a message: Google's limit is what stops the loads.

Setup:

1. Add the web app settings to `.env.local` (Firebase console, Project settings, Your apps). They are listed in `.env.example`:
   `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_DATABASE_URL`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`.
   Set `VITE_FIREBASE_AUTH_DOMAIN=lukeisn00b.web.app`, so Google's sign-in screen names the game's own address. That address must be in Firebase Auth's authorized domains, and `https://lukeisn00b.web.app/__/auth/handler` must be an authorized redirect URI on the project's OAuth web client in Google Cloud.
   Without them the tab shows a "not set up yet" note and single player still works.
2. Publish the database rules after changing them: `npx firebase-tools deploy --only database`.
3. Publish the site: `npm run build && npx firebase-tools deploy --only hosting`. It is served at https://lukeisn00b.web.app (with zeros; the earlier addresses are switched off).
4. Add the hosted addresses (`https://lukeisn00b.web.app/*` and `https://lukeisn00b.firebaseapp.com/*`) to the Google Maps key's website restrictions, or Street View won't load there.

## Test site

A second copy of the game for trying out a branch before it goes live, on a Firebase project of its own, so its players, scores and database rules never touch the real ones. Its start card says "Test version" and has a Send feedback button; reports show on that site's `/admin`.

`npm run deploy:test` publishes the checked-out branch and its `database.rules.json` there (`scripts/deploy-test.mjs`). It stops if any setting, or the finished build, is the live project's, and it builds into `dist-test`, never `dist`. Add `-- --dry-run` to build and check only.

Setup, once:

1. Create a Firebase project with a web app, a default Realtime Database in us-central1, and Google sign-in turned on.
2. Put the web app's five `VITE_FIREBASE_*` settings in `.env.test-site.local`, which git ignores. Use `PROJECT.firebaseapp.com` for `VITE_FIREBASE_AUTH_DOMAIN`, and share that address with testers: sign-in already allows it. The Maps key comes from `.env.local` unless this file has its own.
3. Add `https://PROJECT.firebaseapp.com/*` to the Maps key's website restrictions. With a shared key, visits to the test site count towards the live game's daily limit.
4. Sign in there once, then add your account ID (shown on `/admin`) under `admins` in the test database.

To try things with real history, `node scripts/copy-live-to-test.mjs` says what copying the live database there would change, and `--write` does it, after a backup of the test database. It only reads the live project. Whoever has signed in to the test site gets their history under their account there, so run it again for anyone who signs in later. Everyone else gets a made-up name with their real scores and guesses, except those whose email is given (`node scripts/copy-live-to-test.mjs EMAIL …`). Today's dailies are left out, so they can still be played there. What was played there stays and wins over the copy, unless you add `--replace`, which makes the live copy replace it.

After a change of scoring, `node scripts/rescore.mjs` works out what every saved guess is worth with today's rules, and the wins and badges that follow (see the file for how to run it on a project's database).

## Famous places

"Famous places" is a Region choice for single player and challenges, in Move around or No move. Every round is a well-known landmark, seen from Google's own Street View and facing it, and the round result names it. No country is greyed out on the guess map. A game never repeats a landmark, and each browser steers clear of the ones it has shown lately. The country is picked first, by the World's rules (its size, a limit on small ones, and the last 5 rounds' countries sitting out), and then one of its landmarks.

To change the landmarks:

1. Edit `src/lib/famousLandmarks.json`. Each landmark needs an `id` (lower case, dashes), `name`, `city`, `country` (may be empty), and the landmark's own `lat` and `lng`. Optional: `min`, how many metres away to stand at least so the whole thing is in view (default 30); `view`, a `[lat, lng]` spot to stand on instead, such as a lookout or the far bank; `target`, a `[lat, lng]` to face instead of the landmark's point; `pitch`, degrees to look up at the start (negative looks down).
2. With the dev server running on localhost:5173, run `node scripts/build-famous-places.mjs`. It looks up only new landmarks and ones whose position, `min`, `view` or `target` changed (`--all` checks every one again, `--only id,id` just those), and rewrites `src/lib/famousPlaces.json`, which the game plays from. The lookups are free and count against no quota. With `STREET_VIEW_KEY=...` set it uses Google's metadata service instead of the dev server.
3. A landmark with no photo of Google's own nearby is listed at the end and left out of the game: try another `min`, or a `view` spot where Google has driven or walked.
4. `npm test` checks the list. Play a few rounds to see the views, then deploy as usual.

## On the home screen

The game installs as an app: on an iPhone with Safari's Share, **Add to Home Screen**; on Android and in desktop Chrome with **Install**. It then opens full screen, without the browser's bars. It still needs the internet.

- `public/manifest.webmanifest` holds the name, colours and icons. `node scripts/build-icons.mjs` redraws the icons in `public/icons` from `public/favicon.svg`.
- `public/sw.js`, the service worker, never keeps a copy of the game, so a deploy reaches everyone on their next visit. It only keeps `offline.html`, the page shown with no internet, and leaves scripts, Google and Firebase alone. After changing `offline.html`, raise the number in `CACHE`.
- `src/lib/newVersion.js`: gets open copies onto a new version. Between games they check every 5 minutes, and once more before any game starts, then reload; never during a game. A version is only loaded once it has been up for 90 seconds, as its last scripts can arrive after its page. What's filled in on the start screen is kept.

## Scripts

- `npm run dev` starts the dev server with hot reload.
- `npm run build` creates a production build in `dist/`.
- `npm run preview` serves the production build locally.
- `node scripts/build-borders.mjs <folder>` rebuilds `public/geo/borders/`, the exact country borders a photo near a land border is checked against, so a round picked in Monaco or Laos doesn't land in France or Thailand. The steps to download the source (geoBoundaries CGAZ, about 100 MB zipped) are at the top of the script.
- `node scripts/build-coverage.mjs` rebuilds `public/geo/coverage.json`, the coverage map Move around rounds draw their random points from: which squares of each Street View country have Google's own photos. It makes about 56,000 Street View metadata requests (free, and they count against no quota) with a separate key that allows only the **Street View Static API**, given as `STREET_VIEW_KEY=... node scripts/build-coverage.mjs`. Keep that key out of `.env` and out of git. `--dry-run` only counts the squares. A stopped run carries on from `.coverage-cache.json`. Without the file the game picks points anywhere in a country, as before.
- `node scripts/build-famous-places.mjs` finds the Street View photo for each famous landmark: see [Famous places](#famous-places).
- `npm test` runs the unit tests (`tests/unit`) of everything in `src/lib` and `src/stores`: scoring, picking places, addresses, saved games, challenges, the admin numbers, and the hosting and database settings. Run it after every change. `npm run test:coverage` also shows which lines they miss.
- `npm run test:rules` tries `database.rules.json` on Firebase's own database emulator, with made-up data on this computer. It needs Java, and the first run downloads the emulator. Run it after every change to the rules. The code of a daily holds its day, and the long sums in the rules read it back.
- `npm run test:e2e` goes through every screen in your installed Chrome (`tests/e2e`), phone sizes included. `npm run test:all` runs both.
- Google Maps, sign-in and the database are replaced by the stand-ins in `tests/support`, and no `.env` file is read, so tests use no map loads and can't touch real challenges. They can't show that the real services accept what the game sends: after changing `database.rules.json` or a Maps setting, try it for real too.

## Credits

Country shapes on the guess map, used to grey out countries without Street View, come from [Natural Earth](https://www.naturalearthdata.com/) (public domain), via the [world-atlas](https://github.com/topojson/world-atlas) package (ISC licence).

The exact borders used to check which country a photo is in come from [geoBoundaries](https://www.geoboundaries.org/) CGAZ (Runfola et al., 2020, CC BY 4.0), simplified. The licence asks for credit, so the "How scoring works" window shows it too.
