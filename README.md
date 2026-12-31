# Strata robot

It watches BTC, ZEC, gold, ETH and SOL while your PC is off and sends every trade to your Discord: what to do, why, where the stop and the target are, with a picture.
It only sends messages. It can't trade and it knows no account or password.

**Never paste your webhook link in a chat, not even to an AI, and never into a file here.** Anyone who has it can post in your channel. It goes in two places only: the secret box on GitHub (step 3) and the Discord box in Strata's settings (step 5).

## You already have the robot? Update it (5 minutes)

### 1. Upload the new files
1. Right-click `strata-robot.zip` > **Extract All** > **Extract**. Open the folder until you see `robot.mjs`.
2. Open your repo on github.com > **Add file** > **Upload files**.
3. In the unzipped folder press **Ctrl+A** and drag everything onto the GitHub page. Wait until all names are listed, 6 files.
4. Press the green **Commit changes**.

Your timer, your secrets and the robot's memory stay as they are.

### 2. Make a second channel for news
You can skip this. Then news and trades come in one channel.
1. In Discord press the **+** next to **Text Channels**, name it `news`, press **Create Channel**.
2. Move the mouse over the new channel > gear > **Integrations** > **Webhooks** > **New Webhook** > click it > **Copy Webhook URL**.

### 3. Put both links into the secret
1. Copy the link of your trades channel too: gear next to that channel > **Integrations** > **Webhooks** > click the webhook > **Copy Webhook URL**. GitHub never shows the old one, so you need both.
2. On GitHub: **Settings** (top of the repo) > **Secrets and variables** (left) > **Actions** > the pencil next to `DISCORD_WEBHOOK`.
3. Paste the **trades link first**, then a space, then the **news link**. Press **Update secret**.

### 4. Test it
**Actions** > left **Strata robot** > right **Run workflow** > leave **Send a test message** ticked > green **Run workflow**.
Within two minutes there is a message with a picture of the five markets in your trades channel, and a short one in the news channel.

### 5. Connect Strata on your PC
Some trades last only minutes and need numbers GitHub can't read. Strata sends those itself while it's open.
In Strata: the three dots at the bottom left > **Settings** > **Discord** > paste the link of your **trades** channel > **Connect** > **Send a test**.
Then switch on **The robot has the new files**. From then on Strata leaves the four new trades to the robot, so nothing comes twice.

## What you get

| Message | When | Sound |
|---|---|---|
| **Plan** | about 9 am: what every market waits for, up and down, for both setups | yes |
| **Wait** | a trade is close, but there is none yet. The card changes by itself to "Started" or "No trade" | yes |
| **Trade** | what to do, until when, stop, target, three sizes to pick from, why, how sure | yes |
| **Too late** | the trade's own card shrinks to this. It never comes back | no |
| **Move the stop** | a 4h trend is far in profit, or a quiet day trade in gold moves your way | yes |
| **Close it** | target, stop, time is up or the trend is over | yes |
| **Recap** | about 9 pm: what ended today, what is open, the last 30 days | yes |
| **Early news** | only big first-hand news about BTC, ZEC or gold, while price hasn't moved much | yes |

**Trades come at night too**, also moved stops and closes. "Wait" cards don't come between 1 am and 8 am. Want quiet nights? Open `discord.mjs` here on GitHub, press the pencil, change `NIGHT = true` to `NIGHT = false` and commit. Then only A+ trades come at night and the rest waits until 8 am.

Always set your stop on Lighter, and the target if there is one.

**Two accounts on Lighter.** Every message says which one:

| Setup A, quick trade: second account | Markets | You can get in for | Ends |
|---|---|---|---|
| Range break | all five | 3 hours | after 24 hours, has a target |
| Dip buy | ZEC | 2 hours | after 24 hours, has a target |
| Quiet day | gold | 30 minutes | after 24 hours. The stop follows the price |

| Setup B, longer hold: main account | Markets | You can get in for | Ends |
|---|---|---|---|
| Calm breakout | all five | 8 hours | after 5 days, gold 7 |
| Slow breakout | all five | 8 hours | after 10 days, gold 14 |
| Day break | all five | 1 hour | after 3 days, gold 4 |
| Market pump | ZEC, ETH, SOL | 4 hours | after 2 days |
| Real pump | ZEC, SOL | 6 hours | after 2 days |
| 4h trend | BTC, ZEC, gold | 8 hours | when the trend fades |
| Weekly breakout | BTC | 24 hours | when a day closes back in the range |
| Crowd gone | BTC, ZEC, ETH, SOL | 8 hours | after 3 days, has a target |

Market panic, quiet break, discount buy, Monday unwind and trapped buyers come from Strata on your PC. "Crowd gone" and "Real pump" come from both, because the app is surer. Same trade twice? Take it once.
Slow breakout, day break, market pump and quiet day come from both too, until you switch on **The robot has the new files** in Strata (step 5).

**You pick the size.** Each trade shows how many coins you may buy to lose at most about 0.25%, 0.5% or 1% of your account.

## Start from zero
1. On github.com: a new **public** repo named `strata-robot`. Then step 1 above.
2. GitHub's upload page leaves out folders that start with a dot, so `.github` is probably missing. **Add file** > **Create new file**. Name: `.github/workflows/strata.yml` (each `/` makes a folder). Open `timer.txt` from the unzipped folder, copy everything, paste it into the big box. **Commit changes...** > **Commit changes**.
3. **Settings** > **Secrets and variables** > **Actions** > **New repository secret**, twice:

| Name | Secret |
|---|---|
| `DISCORD_WEBHOOK` | the trades link, or the trades link, a space and the news link |
| `ACCOUNT_USD` | both Lighter accounts together in dollars, like `10000` |

4. Tab **Actions**: if there is a green button to enable workflows, press it. Then step 4 above. From now on it runs by itself, about every 10 minutes.

**Make your phone buzz:** Discord app > hold your finger on the channel > **Notifications** > **All Messages**. Allow notifications with sound for Discord in your phone's settings. Discord on the PC: **User Settings** > **Notifications** > **Push Notification Inactive Timeout** > 1 minute, else the phone stays quiet while Discord is open on the PC.

## Change something
- **Account size:** Settings > Secrets and variables > Actions > pencil next to `ACCOUNT_USD`.
- **Smaller sizes:** same page, tab **Variables** > **New repository variable**, name `SIZE`, value `0.5` (half) or `0` (no new trades, only close messages). `1` is normal.
- **Pause:** Actions > Strata robot > the **...** button on the right > **Disable workflow**. The same button turns it on again. While it's paused you get no close messages either.

## Good to know
- **It can be late.** GitHub often starts minutes late and sometimes skips a check. Every trade says until when and up to which price it counts.
- **It doesn't know what you took.** It follows every trade it sent and counts results in "times your risk", not in dollars.
- **App and robot disagree?** Trust the app. The robot sees small traders on another exchange, or a day later.
- **Losing?** Set `SIZE` to `0.5` when your account is 10% below its best, `0.25` at 15% and `0` at 18%.
- **Anyone can see** the trade rules, past trades and logs in a public repo. Your webhook and your account size are not in there.

## If something is wrong
- **A red cross in Actions:** click it, then the step with the cross. The last line says what's wrong. One now and then is nothing.
- **"Could not save the memory":** Settings > Actions > General > **Workflow permissions** > **Read and write permissions** > Save.
- **It doesn't run by itself:** wait an hour first. Then open `README.md` in the repo, press the pencil, add a space and commit. That wakes the timer.
- **You leaked the webhook:** delete it in Discord, make a new one and save it as `DISCORD_WEBHOOK` and in Strata.
- **Never delete `state.json`:** it's the robot's memory of what it sent and which trades are open.
