# Rolling daily limit

A small job in Google Cloud that sets Google's daily limit on map and Street View loads, so loads left over on quiet days carry forward:

    (9,000 - this month's loads before today) / days left, counting today

- **One limit for both.** Google counts maps and Street View together towards "Map loads per day". Checked against the billing report for December 15 to 19, 2026: the two added up to Google's count exactly, every day.
- **Why 9,000.** 10,000 maps and 5,000 Street View loads a month are free. In normal play every Street View load comes with a map load, so 9,000 together stays inside both. Someone who deliberately loaded only Street View could cost about $56 a month.
- **At most 1,000 a day,** in case the job stops with a high limit in place. If Google gives no count, at most 300.
- **Google's own count is used,** because the game's counters miss testing.
- **It runs at five past every hour.** The limit changes once a day, after midnight Pacific. The other runs put right a failed one and save Google's counts for today and this month to `stats/limit` in the game's database, for the "free plays are used up" message and the admin page.
- **When a run fails,** the last limit stands and an email is sent, at most every 12 hours. No email is sent if the schedule itself is paused or deleted.
- **Cost:** expected to be $0. It uses one of the three free Cloud Scheduler jobs, and about 730 short runs a month.

## Setting it up

1. Deploy the database rules (`stats/limit` has to be readable) and the game.
2. Run `node job/build-setup.mjs`, which saves `setup-rolling-limit.sh`.
3. Open [Cloud Shell](https://console.cloud.google.com/?project=pinpoint-roam&cloudshell=true), choose **Upload** from its three-dot menu, and pick that file.
4. Run `bash setup-rolling-limit.sh`. It has four steps and asks before each one. Step 2 shows the limit it would set before anything changes.

The job runs as its own account, with no key to store. It can change quotas and read usage in the Maps project, and it can write to the game's whole database, because Google has no narrower role.

## Turning it off

    gcloud scheduler jobs pause rolling-limit --project=pinpoint-roam --location=us-central1

Then set **Map loads per day** back to 300 by hand, and delete `stats/limit` in the Firebase console so the game goes back to 300 too.
