# Portalsweeper: a daily Minesweeper for 500 Portal NFTs on Portaldot V3

Portalsweeper is a daily puzzle game for Portaldot players. MIT licensed, with 497 tests. There are 500 Portals, each gets its own Minesweeper board every day, its traits change the rules, and clearing the board shows the Portal's art.

The site runs on **Portaldot mainnet**: **https://portalsweeper.sireadell.tech**

> **Can you clear today's board fastest?**

## Check it in one minute

No wallet and no sign-up for these.

| Open this | What you'll see |
|---|---|
| [/try](https://portalsweeper.sireadell.tech/try) | Type 9 and play a Legendary Portal: 10 by 16, 25 mines, and its stone frame takes one hit for you |
| [/chain](https://portalsweeper.sireadell.tech/chain) | Which Portaldot features are live and which are not yet, read from the chain when you open the page |
| [/verify](https://portalsweeper.sireadell.tech/verify) | Pick a finished day and a Portal. Your browser asks Portaldot for that day's fingerprint, rebuilds the board and says match or mismatch |

## Playing

Connect Portaldot Wallet, MetaMask, SubWallet or Talisman for a ranked try. Quick Play needs no wallet and has no limit.

The Challenge of the Day is one shared Portal. Each wallet gets one ranked try a day, timed by the server.

The 30 fastest clears earn points: 100, 60, 40, then 20 for 4th to 10th and 10 for 11th to 30th. Clearing seven days in a row adds 50. Points are kept by the site. They are not a token and nothing is sent to the chain for them. From 23 December you also need a cleared board on an earlier day before you can earn.

1,000 points will redeem a Portal as a native NFT. Redeeming is switched off for now.

You can also send a friend a link to race on the same hidden board, or watch games live at [/live](https://portalsweeper.sireadell.tech/live).

## On mainnet today

| Part | State |
|---|---|
| Portal NFT collection (Nfts collection 0) | Live. 1 of 500 minted |
| Daily fingerprint | Live, posted as a note from the game's wallet |
| Portaldot Wallet connect | Live |
| iBridge | Get POT page: shows the address that receives your POT, opens iBridge, reads your balance. Moving POT happens on iBridge |
| Daily ledger contract | Written and tested, not deployed on mainnet |
| Chain random number in the board | Built, not switched on |
| Stakes, backing a player, Portal sale | Ran on testnet only, off on mainnet |

## The testnet build (Portaldot Hacker House 2026)

Portalsweeper won 1st place in the Ecosystem DApps track of [Portaldot Hacker House 2026](https://dorahacks.io/hackathon/portaldot-hacker-house-2026). That build ran on testnet with a SHARD token, tPOT stakes and two contracts, and is still up at https://portalsweeper.vercel.app. Demo video of it (3 min): https://youtu.be/mbksh0u9McQ

Everything from here to "How a board works" describes that testnet build.

### How it used Portaldot on testnet

Portaldot V3 runs an EVM side and a native side on one chain. Portalsweeper uses both, and a normal 0x wallet reaches the native modules directly.

| Portaldot feature | What Portalsweeper does with it |
|---|---|
| Nfts (native NFT module) | The 500 Portals live in collection 25. Each mint carries the Portal's name, image link and traits on chain. Portal swaps, pre-signed mints and Portal stakes all use it |
| Assets (native token module) | SHARD is asset 5555, no contract needed. The chain also shows it as a normal ERC-20 at `0x000015b300000000000000000000000000010000`. A SHARD and tPOT trading pool is open |
| Utility batch | One all-or-nothing action for the award (mint, traits, SHARD, note), the daily SHARD prizes, a redeem, a Portal stake payout and a backing payout |
| Identity | The game's own account is named "Portalsweeper". Player names set in Identity show on /live and on backing pages |
| System remark | A short note on chain for each award, redeem and payout, with the winner's move log fingerprint |
| EVM side (pallet-revive) | Two Solidity contracts: the stake escrow and the daily ledger. Wallets connect and sign here |
| EVM plus native | A normal 0x wallet calls Nfts through the chain's built-in bridge address, so swaps, pre-signed mints and Portal stakes need no second wallet. A Portal minted to a player lands on the native account Portaldot links to their 0x wallet |
| Chain random number | Each day's board mixes in a number from Portaldot's block producers, read after the fingerprint is posted. On from 5 Nov |

Why native modules and not more contracts: on this testnet a contract locks about 0.06 tPOT per byte of code. A small ERC-721 would lock hundreds of tPOT. A native NFT mint locks about 0.1 tPOT.

### Testnet proof

Every row is a real transaction on the Portaldot V3 testnet, read back from the chain before it was listed. The same list is on [/chain](https://portalsweeper.vercel.app/chain) of the testnet site, and the money side is on [/money](https://portalsweeper.vercel.app/money). Each link opens the block in the Portaldot node console.

| What happened | Portaldot feature | Hash | Block |
|---|---|---|---|
| Stake contract put on the chain | EVM contract | `0x490eabae…301da1` | [326760][b326760] |
| Stake match won: the contract paid the winner | EVM contract | `0xdb681400…a5eec1` | [327257][b327257] |
| Stake match drawn: the contract refunded both players | EVM contract | `0x86c39476…dceabb` | [327267][b327267] |
| First daily fingerprint written to the ledger contract | EVM contract | `0x74f8c3de…c207b1` | [327450][b327450] |
| A wallet on the EVM side calling a native chain feature in one step | EVM plus native | `0xcf5201a2…3d3279` | [326771][b326771] |
| Daily note written with the System Remark call | System | `0x166121e0…120b3f` | [326933][b326933] |
| A replay file stored on the chain (Transaction Storage) | Transaction Storage | `0x10e3e225…d1eaba` | [326969][b326969] |
| Identity name "Portalsweeper" set | Identity | `0x30c1b98f…7439f4` | [332052][b332052] |
| Portal collection 25 created (block hash) | Nfts | `0x9d64e6e9…a452ba` | [332042][b332042] |
| SHARD token (asset 5555) created (block hash) | Assets | `0xeeda778f…ff9e7c` | [332048][b332048] |
| Portal #102 minted to a player with its name, image and traits | Nfts | `0xca1af6cb…374ad9` | [332827][b332827] |
| SHARD trading pool opened (5 tPOT and 90 SHARD) | Assets pool | `0xabe2dbb4…dab405` | [332885][b332885] |
| One action: mint Portal #103, write 3 traits, issue SHARD, leave a note (rehearsal to a team wallet) | Utility batch | `0xebf6729c…bef94f` | [332941][b332941] |
| Portal swap offered from a normal 0x wallet | Nfts from EVM | `0x04f14ae2…4a9b21` | [332984][b332984] |
| Portal swap accepted by the other wallet | Nfts from EVM | `0x6a7642db…524b8f` | [332995][b332995] |
| Portal #104 minted from a pre-signed order | Nfts from EVM | `0x1506a9b4…adaf84` | [333041][b333041] |
| Player A sets a chain name from a normal 0x wallet | Identity from EVM | `0xe702eb82…fda116` | [334681][b334681] |
| Player B sets a chain name from a normal 0x wallet | Identity from EVM | `0x60da17df…765b48` | [334682][b334682] |
| Portal stake: player locks a Portal in escrow | Nfts from EVM | `0xbaf0b075…0b36d3` | [333468][b333468] |
| Portal stake: second player locks a Portal | Nfts from EVM | `0x776b2b31…6e39b2` | [333470][b333470] |
| Portal stake: winner receives both Portals in one action | Utility batch, Nfts | `0xed5b9b77…02c34b` | [333472][b333472] |
| Daily SHARD prizes for 1st, 2nd and 3rd paid in one action (test day) | Utility batch, Assets | `0x6fdfdfa7…9ce6f8` | [333404][b333404] |
| Redeem: 100 SHARD burned and Portal #477 minted in one action | Utility batch, Assets, Nfts | `0xf3460a82…4ecbc7` | [333419][b333419] |
| Backing pool: winners' backers paid in one action (test coins) | Utility batch | `0x66e0f1b1…7ab4aa` | [333620][b333620] |
| Backing pool with a 5% treasury cut: winner paid, cut sent to the treasury and a note listing pot, cut and share, all in one action (test coins) | Utility batch | `0x40a46343…297422` | [335236][b335236] |
| Backing pool: cancelled event refunded in one action (test coins) | Utility batch | `0x333d40ac…95914f` | [333623][b333623] |
| Portal sale: Player B bought Portal #398 from the treasury through the chain's built-in shop for 6.52 tPOT, new owner read back from the chain | Nfts | `0xd2878f0c…2f7c7f` | [339731][b339731] |

Full hashes are in `lib/chainProof.ts`, and raw records of the runs are in `proof/`. All of these were run by our own test wallets. The node console shows blocks, so open the block and find the hash in it.

## How a board works

You open a Portal's board for today. It changes at midnight UTC. Every board can be cleared by thinking alone. One tile is marked, your first tap opens it, and from there you never have to guess.

For the Challenge of the Day everyone gets the same board. Yours may be flipped left to right or top to bottom, so a picture of someone else's board won't line up with it. If you hit a mine, the rest of the mines stay hidden until the day is over.

Under the tiles sits the Portal's own artwork. Each tile you clear opens a little window onto it. Clear them all and you see the whole Portal.

During a ranked try the mines stay on the server. Each tap is sent there, checked against the real board, and only the cells it opens come back. The server's clock times you, from your first tap to your last, so nobody can send in a made-up time.

## Traits change the rules

Every Portal has eight traits (Tier, Gate, Rift, Core, Frame, Sigil, Pattern, Realm). Every Portal gets at least one power from them, and every rule that fires shows up on screen with the reason.

| Trait | What it does | Portals it applies to |
|---|---|---|
| Tier | Sets the board size. Common 8 by 10 with 12 mines, up to Legendary 10 by 16 with 25 | All 500 |
| Core | A bright core opens one extra safe tile with your first tap. Prism, Starlight and Solar open a whole patch | 268 of 500 |
| Frame | A solid frame (stone, iron, brass, obsidian) takes one hit for you | 267 of 500 |
| Sigil | Any sigil flags one real mine for you | 56 of 500 |
| Realm | Steps in when the Core, Frame and Sigil give nothing. Dawn, Ember and Desert open one extra safe tile. Dusk, Night and Nebula flag one mine. Forest, Glacier and Ocean take one hit | 98 of 500 |

Counting the Realm, 303 Portals open extra tiles, 296 take a hit and 90 flag a mine. Some have two or three of these.

Board sizes: 307 Portals play 8 by 10, 147 play 9 by 11, 25 play 10 by 12, 15 play 10 by 14 and 6 play 10 by 16.

The seeded script rebuilds the same Portal traits and artisan assignments. Portraits are generated and layered from the source pictures in `public/artisans`, so those files are needed to reproduce the artwork. The current set has one source picture for each of ten trades. The patterns include Adire and Kente.

## Fairness you can check yourself

A daily puzzle is only fun if nobody can change the board after seeing who played. So each day works like a sealed envelope:

1. **Before play:** the site makes a secret for the day and posts only its fingerprint on Portaldot. The fingerprint matches that one secret and no other.
2. **During the day:** the secret stays hidden. On testnet a random number from the chain was also mixed in, so we could not have picked a board we liked. That step is not switched on for mainnet yet.
3. **After the day ends:** the secret is published at 00:10 UTC. A ranked try started before midnight can still be finished until then, and nobody may see the mines while it runs. After that anyone can check it against the morning's fingerprint, then rebuild any board and compare. /verify does this in your browser and asks Portaldot directly.

What this proves: the boards were fixed before anyone played and were not changed afterwards.

Which Portal is featured can be worked out by anyone: `keccak256("portal-of-the-day:DATE:FINGERPRINT") mod 500 + 1`, stepping past Portals already owned and the Portal featured the day before. It also steps past Portals 401 to 500, which are kept for redeems.

## Architecture

How the live mainnet site works.

```mermaid
flowchart LR
  P[Player's browser] -- "one tap at a time" --> API[Next.js API]
  API -- "only the cells that opened" --> P
  API <-- "move logs, results, points, races" --> DB[(Redis)]
  CRON[Daily timers] -- "fingerprint as a System remark" --> CHAIN[Portaldot mainnet]
  CRON -- "00:15 UTC: points to the fastest 30" --> DB
  API -- "mint a Portal, when redeeming is on" --> CHAIN
  V[Anyone] -- "check the secret against the fingerprint" --> CHAIN
  W[Viewers, no sign-in] -- "15 s behind" --> API
```

## How Portalsweeper could make money

Nothing earns money today. The plan is that nobody pays just to play: players pay a fee when they redeem a Portal, and projects pay to sponsor a day. Neither is built yet.

## What you have to trust

| Part | Who you trust |
|---|---|
| Fingerprint posted before play | Nobody. It is on chain with a block time |
| Secret checked against the fingerprint | Nobody. Your browser does it on /verify |
| The secret during the day | Our server |
| Who won, and the points balance | Our server, as referee and record keeper |

## Networks

| What | Mainnet (the live site) | Testnet (the hackathon build) |
|---|---|---|
| Chain | `wss://live-v3-node.portaldot.dev`, EVM chain id 780780777 | `wss://test-node-v3.portaldot.dev`, EVM chain id 420420777 |
| Portal collection | Nfts collection 0 | Nfts collection 25 |
| SHARD token | Asset 5555 was created and is not used | Asset 5555 |
| Stake escrow contract | Not deployed | `0x9cebe7c313b0c86c55d956a3d07bd191fddabf9a` |
| Daily ledger contract | Not deployed | `0xf815869398505e795566f329f0867c0e5304145c` |

## Development log

| Date | What changed |
|---|---|
| 2026-10-19 to 22 | Built Chogsweeper on Monad, the game this one grew from ([repo](https://github.com/Sireadell/chogsweeper)) |
| 2026-10-22 | Moved the game to Portaldot V3. Made the 500 Portals and their trait rules. Kept today's mines on the server. Started posting a daily fingerprint |
| 2026-10-23 | Demo video, pitch deck and architecture diagram |
| 2026-11-01 | Friend races, and tPOT stakes on them |
| 2026-11-04 | Deployed the ledger contract. First real stake runs on Portaldot. Tests, type checks and a build on every push |
| 2026-11-05 | Stake escrow contract (win paid, draw refunded). Portal collection 25 with names, images and traits on chain. SHARD as asset 5555 with a trading pool. One-action award. Portal swaps and a pre-signed mint from a normal 0x wallet. Identity name. Chain random number switched on. Daily SHARD prizes, redeem 100 SHARD for a Portal, Portal stakes on races, live watching and backing a player |
| 2026-11-05 (later) | A page to browse every game being played (Watch live), friends can back a player in a race and share the pool, Portal sale through the chain's built-in shop (three Portals, priced off the SHARD pool), a 5% cut on backing pools, a Money page with real counts, a daily note written on chain, Portal names from Identity shown on the Hall |
| 2026-11-06 | First Challenge of the Day finished, with its winner on the Hall of Portals. New demo video (2:56) |
| 2026-12 | Moved to Portaldot mainnet. NFT collection created and Portal #1 minted. Rewards changed to points. Added Portaldot Wallet connect |

## Where this came from

Portalsweeper is a remix of my own game, [Chogsweeper](https://github.com/Sireadell/chogsweeper) (October 2026), which ran on Monad for an existing NFT collection. For Portaldot I replaced the collection with 500 generated Portals, moved the fingerprints to Portaldot, and built the Portal, SHARD and race features on Portaldot's native modules.

## Where this goes next

Not built yet: the daily ledger contract on mainnet, paid redeems, sponsored days, and more ways to use your Portal. Each daily board keeps the same idea, your Portal is the board.

## Run it locally

You need [Node.js](https://nodejs.org) 22 or newer and [Git](https://git-scm.com).

```bash
git clone https://github.com/Sireadell/portalsweeper.git
cd portalsweeper
npm install
npm run dev      # a local secret is created for you the first time
```

Then open http://localhost:3000.

Run the tests:

```bash
npm test
```

Redraw the 500 Portals (same result every time):

```bash
node scripts/gen-portals.mjs
node scripts/build-wall-mosaic.mjs
```

Preview a day's fingerprint post without sending anything:

```bash
npx tsx scripts/post-commit.ts --dry-run
```

### Server settings (hosted)

| Variable | What it is |
|---|---|
| `PORTAL_SALT_SECRET` | Long random value; the daily secrets are made from it |
| `POSTER_PRIVATE_KEY` | Key of the small EVM wallet that posts the daily fingerprint |
| `ISSUER_MNEMONIC` | Key of the native account that owns the Portal collection and SHARD, and sends awards and redeems |
| `PORTAL_COLLECTION_ID`, `NEXT_PUBLIC_PORTAL_COLLECTION_ID` | The Nfts collection id (0 on mainnet) |
| `AWARD_MODE`, `REDEEM_ENABLED` | Points are the default reward. `1` in `REDEEM_ENABLED` switches redeeming on |
| `SHARD_ASSET_ID` | The SHARD asset id (5555) |
| `ESCROW_CONTRACT_ADDRESS`, `ESCROW_PRIVATE_KEY`, `NEXT_PUBLIC_STAKES` | The stake escrow contract, the referee and custody wallet's key, and `1` to switch stakes on |
| `RANDOM_FROM` | First day that mixes in the chain random number |
| `NEXT_PUBLIC_FAIR_FROM` | First day that uses the no-guess boards, the same ranked board for everyone. Pick a day that has not started |
| `CRON_SECRET` | Protects the daily timers |
| `REDIS_URL` (Vercel Redis), or `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` | Records store. One of the two is required on a hosted site |

Nothing secret is ever written in this repo.

## Built with

| Part | Role |
|---|---|
| Portaldot V3 | Nfts, System remark and Identity on mainnet. Assets, Utility batch and two EVM contracts in the testnet build |
| Next.js, viem and @polkadot/api | The site, the EVM calls and the native calls |
| Redis (Vercel Redis on the live site; Upstash also works) | Records, streaks, races, broadcasts and backing |
| Vercel | Hosting and the daily timers |

> **Can you clear today's board fastest?**

[b326760]: https://node-console.portaldot.dev/?rpc=wss%3A%2F%2Ftest-node-v3.portaldot.dev#/explorer/query/326760
[b327257]: https://node-console.portaldot.dev/?rpc=wss%3A%2F%2Ftest-node-v3.portaldot.dev#/explorer/query/327257
[b327267]: https://node-console.portaldot.dev/?rpc=wss%3A%2F%2Ftest-node-v3.portaldot.dev#/explorer/query/327267
[b327450]: https://node-console.portaldot.dev/?rpc=wss%3A%2F%2Ftest-node-v3.portaldot.dev#/explorer/query/327450
[b326771]: https://node-console.portaldot.dev/?rpc=wss%3A%2F%2Ftest-node-v3.portaldot.dev#/explorer/query/326771
[b326933]: https://node-console.portaldot.dev/?rpc=wss%3A%2F%2Ftest-node-v3.portaldot.dev#/explorer/query/326933
[b326969]: https://node-console.portaldot.dev/?rpc=wss%3A%2F%2Ftest-node-v3.portaldot.dev#/explorer/query/326969
[b332052]: https://node-console.portaldot.dev/?rpc=wss%3A%2F%2Ftest-node-v3.portaldot.dev#/explorer/query/332052
[b332042]: https://node-console.portaldot.dev/?rpc=wss%3A%2F%2Ftest-node-v3.portaldot.dev#/explorer/query/332042
[b332048]: https://node-console.portaldot.dev/?rpc=wss%3A%2F%2Ftest-node-v3.portaldot.dev#/explorer/query/332048
[b332827]: https://node-console.portaldot.dev/?rpc=wss%3A%2F%2Ftest-node-v3.portaldot.dev#/explorer/query/332827
[b332885]: https://node-console.portaldot.dev/?rpc=wss%3A%2F%2Ftest-node-v3.portaldot.dev#/explorer/query/332885
[b332941]: https://node-console.portaldot.dev/?rpc=wss%3A%2F%2Ftest-node-v3.portaldot.dev#/explorer/query/332941
[b332984]: https://node-console.portaldot.dev/?rpc=wss%3A%2F%2Ftest-node-v3.portaldot.dev#/explorer/query/332984
[b332995]: https://node-console.portaldot.dev/?rpc=wss%3A%2F%2Ftest-node-v3.portaldot.dev#/explorer/query/332995
[b333041]: https://node-console.portaldot.dev/?rpc=wss%3A%2F%2Ftest-node-v3.portaldot.dev#/explorer/query/333041
[b334681]: https://node-console.portaldot.dev/?rpc=wss%3A%2F%2Ftest-node-v3.portaldot.dev#/explorer/query/334681
[b334682]: https://node-console.portaldot.dev/?rpc=wss%3A%2F%2Ftest-node-v3.portaldot.dev#/explorer/query/334682
[b333468]: https://node-console.portaldot.dev/?rpc=wss%3A%2F%2Ftest-node-v3.portaldot.dev#/explorer/query/333468
[b333470]: https://node-console.portaldot.dev/?rpc=wss%3A%2F%2Ftest-node-v3.portaldot.dev#/explorer/query/333470
[b333472]: https://node-console.portaldot.dev/?rpc=wss%3A%2F%2Ftest-node-v3.portaldot.dev#/explorer/query/333472
[b333404]: https://node-console.portaldot.dev/?rpc=wss%3A%2F%2Ftest-node-v3.portaldot.dev#/explorer/query/333404
[b333419]: https://node-console.portaldot.dev/?rpc=wss%3A%2F%2Ftest-node-v3.portaldot.dev#/explorer/query/333419
[b333620]: https://node-console.portaldot.dev/?rpc=wss%3A%2F%2Ftest-node-v3.portaldot.dev#/explorer/query/333620
[b335236]: https://node-console.portaldot.dev/?rpc=wss%3A%2F%2Ftest-node-v3.portaldot.dev#/explorer/query/335236
[b333623]: https://node-console.portaldot.dev/?rpc=wss%3A%2F%2Ftest-node-v3.portaldot.dev#/explorer/query/333623
[b339731]: https://node-console.portaldot.dev/?rpc=wss%3A%2F%2Ftest-node-v3.portaldot.dev#/explorer/query/339731
