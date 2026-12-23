# Strata robot

It watches BTC, ZEC, gold, ETH and SOL while your PC is off and posts alerts to your Discord channel.
It only sends messages. It can't trade and it knows no account or password.

**Never paste your webhook link in a chat, not even to an AI, and never into a file here.** Anyone who has it can post in your channel. It goes in one place only: the secret box in step 4.

## Set it up (about 5 minutes, on your PC)

You need: a GitHub account, an empty **public** repo named `strata-robot`, and your Discord webhook link.
(Webhook: Discord > move the mouse over your channel > gear > **Integrations** > **Webhooks** > **New Webhook** > click it > **Copy Webhook URL**.)

### 1. Unzip
Right-click `strata-robot.zip` > **Extract All** > **Extract**. Open the folder `strata-robot` until you see `robot.mjs`.

### 2. Upload the files
1. Open your repo on github.com and click **uploading an existing file** (blue words near the top).
   Can't find it? **Add file** > **Upload files**.
2. In the unzipped folder press **Ctrl+A** and drag everything onto the GitHub page. Wait until all names are listed.
3. Press the green **Commit changes**.
4. Check: `robot.mjs` is right there in the file list of your repo, not inside another folder.

### 3. Add the timer file by hand
GitHub's upload page leaves out folders that start with a dot, so `.github` is probably missing now. That's normal.
Already see a folder `.github` in your repo? Skip to step 4.

1. **Add file** > **Create new file**.
2. In the name box type exactly `.github/workflows/strata.yml` (each `/` makes a folder).
3. Open `timer.txt` from the unzipped folder (Windows may call it just `timer`). Press **Ctrl+A**, **Ctrl+C**. Click the big empty box on GitHub, press **Ctrl+V**.
4. **Commit changes...**, then **Commit changes** again.
5. Check: your repo now shows a folder `.github`. Click it until you see `strata.yml`.

### 4. Tell it your secrets
**Settings** (top of the repo) > **Secrets and variables** (left) > **Actions** > **New repository secret**. Do this twice:

| Name | Secret |
|---|---|
| `DISCORD_WEBHOOK` | your webhook link |
| `ACCOUNT_USD` | your account in dollars, like `5000`. Without it the robot uses 10000 |

Nobody else can read secrets, not even in a public repo.

### 5. Start it
1. Tab **Actions**. If there is a green button to enable workflows, press it.
2. Left: **Strata robot**. Right: **Run workflow** > leave **Send a test message** ticked > green **Run workflow**.
3. The test message is in Discord within a minute or two. From now on it runs by itself, about every 10 minutes.

### 6. Make your phone buzz
1. Discord app on your phone, same account. Hold your finger on the channel > **Notifications** > **All Messages**.
2. Allow notifications with sound for Discord in your phone's settings.
3. Discord on your PC: **User Settings** > **Notifications** > **Push Notification Inactive Timeout** > 1 minute. Otherwise your phone stays quiet while Discord is open on the PC.
4. Press **Run workflow** once more to check that it buzzes.

## Change something
- **Account size:** Settings > Secrets and variables > Actions > the pencil next to `ACCOUNT_USD`. Type the new number, save.
- **Smaller trades:** same page, tab **Variables** > **New repository variable**. Name `SIZE`, value `0.5` (half), `0.25` (a quarter) or `0` (no new trades, only close messages). `1` is normal.
- **Test:** Actions > Strata robot > **Run workflow**.
- **Pause:** Actions > Strata robot > the **...** button on the right > **Disable workflow**. The same button turns it on again. While it's paused you get no close messages either.

## What you get
- **New trade:** buy or sell near, stop, size, risk, when to skip it, when to close it.
- **Close:** for every trade it sent, when time is up, the trend fades, the stop is hit or the weekly exit comes.
- **Early news:** only big first-hand news about BTC, ZEC or gold, and only while price hasn't moved much. Smaller news is only noted in `news-log.jsonl`.
- **About 7:30am:** one quiet message with the open ideas. Nothing by 9am? Then the robot isn't running.
- **No prices for 3 hours:** it tells you once.

**1am to 8am Sydney:** only A+ trades and big news buzz. Everything else waits until 8am, and new trades then only come if they're still good. So always set your stop on Lighter.

| Setup | Markets | Hold |
|---|---|---|
| Calm breakout | BTC, ZEC, gold, ETH, SOL | 5 days, gold 7 |
| 4h trend | BTC, ZEC, gold, ETH, SOL | until the trend fades |
| Weekly breakout | BTC | until it closes back in the range |

Scalps, real pump, discount buy, Monday unwind and trapped buyers need the app open on your PC. They use data that GitHub's computers can't reach.

## Good to know
- **It can be late.** GitHub often starts minutes late and sometimes skips a check. These trades run for days, so the "Skip if price is" line tells you when it's too late.
- **App and robot disagree on a 4h trend?** Trust the app. The robot has to guess what small traders are doing from yesterday's number.
- **Losing?** Set `SIZE` to `0.5` when your account is 10% below its best, `0.25` at 15% and `0` at 18%. The app does the same with its paper account.
- **Anyone can see** the trade rules, past alerts and logs in a public repo. Your webhook, account size and dollar amounts are not in there.

## If something is wrong
- **A red cross in Actions:** click it, then the step with the cross. The last line says what's wrong. One now and then is nothing.
- **"Could not save the memory":** Settings > Actions > General > **Workflow permissions** > **Read and write permissions** > Save.
- **It doesn't run by itself:** wait an hour first. Then open `README.md` in the repo, press the pencil, add a space and commit. That wakes the timer.
- **Actions is blocked:** confirm your e-mail address at GitHub first.
- **You leaked the webhook:** delete it in Discord, make a new one and save that as `DISCORD_WEBHOOK`.
- **Never delete `state.json`:** it's the robot's memory of what it sent and which trades are open.
