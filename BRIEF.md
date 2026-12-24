# Build brief: Breakroom (breakroom.radii-office.com)

Hand this file and the `tlbc/` folder next to it to Claude. Everything needed to build the site is here.

---

## Prompt

You are building **Breakroom**, a hidden games zone at **breakroom.radii-office.com**. It sits alongside the other radii-office.com sites (for example `mango.radii-office.com`). Its first game, **The Last Brain Cell**, is already finished. It is in the `tlbc/` folder and should live at **breakroom.radii-office.com/tlbc**.

Your job:
1. Set Breakroom up as its own site: hosting, the subdomain, HTTPS, and the security headers.
2. Build the Breakroom landing page. The tone and copy are below.
3. Put The Last Brain Cell at `/tlbc`, keeping the game's code as it is.
4. Add **Sign in with Phosphor**, the same way Mango does it.
5. **Tie each player's game progress to their Phosphor account.** This is the main reason sign-in exists. A player who signs out, clears their browser, or switches to another device must get their progress back by signing in again.

Read this whole brief before you start. Before you choose anything listed under "Decisions for the owner", ask the owner.

---

## 1. What Breakroom is

Breakroom is the secret room at the back of radii-office.com, where the games are. Think of an office break room after hours: a humming vending machine, a corkboard covered in notes, a microwave nobody has cleaned since 2019. It is a small, playful place for a few hand-made browser games.

**Landing page copy** (edit it freely, but keep the voice):

> **Breakroom**
> You found the breakroom. Please do not tell management.
>
> Grab a snack, pick a game, take a longer break than you are allowed to.
>
> **The Last Brain Cell**
> You are the only brain cell that showed up for work today. Keep the whole brain running anyway. An idle game about thinking very hard, connecting neurons, and eventually comprehending the universe (and, briefly, your tax return).
> [Play →]
>
> *More games coming soon. Probably. The vending machine is still deciding.*

Optional small jokes to scatter on the landing page: a "Microwave in use: 4 min 12 s" sign, a sticky note saying "WHO TOOK MY YOGURT", a vending machine slot marked "Coming soon".

**Look and feel**
- Dark, cozy and rounded.
- Match the game's palette so moving from the landing page into the game feels seamless:
  - Background `#0b1316`, panels `#111d22`, cards `#15252b`.
  - Accents: pink `#ff8fab`, gold `#ffd166`, teal `#6fd6c8`, lavender `#c9a7ff`.
  - Fonts: Fredoka for headings, Nunito for body text.
- Each game gets a card on a corkboard or a vending-machine slot.
- Works on phones.
- On every page, a small "Signed in as ___ · Sign out" or "Sign in with Phosphor" link in the top corner.

---

## 2. The game: The Last Brain Cell (`tlbc/`)

The game is plain static HTML, CSS and JavaScript. It has no build step, no dependencies and no server code. It has already been tested and balanced.

**Deploy these** to `/tlbc/`:
- `tlbc/index.html`
- `tlbc/css/`
- `tlbc/js/`

**Do not deploy these** (they are developer files):
- `tlbc/README.md`
- `tlbc/serve.ps1`
- `tlbc/tools/`

**Rules for the game files**
- Keep the game's code as it is. If you need to change it, keep the change minimal and explain why. All gameplay, balance and saving are done and tested.
- Every path in the game is relative (`css/style.css`, `js/main.js`), so it works under `/tlbc/` as it is. Serve it at `/tlbc/` with a trailing slash, and redirect `/tlbc` and `/TLBC` to `/tlbc/`.
- The game saves to `localStorage` under keys starting with `lastBrainCell.save.v1`. **Never rename these keys.** Players' existing saves depend on them. Every game on breakroom.radii-office.com shares one storage space, so give future games their own key prefixes.
- **Fonts:** `index.html` loads Fredoka and Nunito from Google Fonts. Either self-host them (both use the SIL Open Font License; the better option) and change that one `<link>`, or allow `fonts.googleapis.com` in `style-src` and `fonts.gstatic.com` in `font-src` in the site's Content Security Policy. If the CSP blocks them, the game falls back to system fonts and still works, but looks worse.
- The game makes its sounds itself with Web Audio and contains inline SVGs. It needs no other outside resources.
- `index.html` has a `<meta name="claude:search">` tag. It is harmless and can stay or go.

**Hooks the game exposes** (all on the global `window.LBC`, available once `js/main.js` has loaded):

| Hook | What it does |
| --- | --- |
| `LBC.engine.state()` | The live game state object |
| `LBC.save.exportString(state)` | Turns a state into a base64 save string (about 2–5 KB) |
| `LBC.save.importString(str)` | Turns a save string back into a state, validated and repaired. Throws if the string is garbage. |
| `LBC.main.replaceState(state)` | Swaps in a whole new state and saves it locally |
| `LBC.main.save()` | Saves to `localStorage` now |

Useful fields on the state:
- `lastSave` (a timestamp in ms)
- `lifetimeTotal` (total Brainpower ever made; best measure of overall progress)
- `enlTotal` (total Enlightenment ever earned)
- `bestMilestone` (0–10)
- `prestiges`

The in-game Settings menu already has **Export** and **Import** for save strings. Players who have been playing the game somewhere else can bring their progress with them that way.

---

## 3. Sign in with Phosphor

Phosphor is radii-office.com's own sign-in service. Mango already uses it:
- Mango's sign-in page links to `https://phosphor.radii-office.com/sso.html?app=mango`.
- Mango then checks that the signed-in account is on its beta list.
- Mango never sees the Phosphor password.

**Do the same for Breakroom, with `app=breakroom`.** Look at how Mango handles what Phosphor hands back (the redirect, token or session check) and copy that pattern. Do not invent a new one. If `breakroom` has to be registered as an app in Phosphor, do that, or tell the owner it needs doing.

**Rules**
- **One sign-in covers the whole zone.** The session belongs to breakroom.radii-office.com, not to each game.
- **Signing in is how progress is kept.** Every signed-in player's save belongs to their Phosphor account (section 4).
- Signed-out play still works, with saves kept only in that browser, as the game does now. On the game page, gently suggest signing in: "Sign in with Phosphor to keep your brain safe." When a signed-out player with local progress signs in, their progress moves to their account.
- Never ask for or handle the Phosphor password anywhere on Breakroom.

---

## 4. Saves tied to the Phosphor account (required)

**Goal:** sign in anywhere and your brain is still there. The server stores each player's latest save under their Phosphor account, so they can always sign back in and get their progress back.

**On sign out:** upload the save one last time first. Then leave the local copy alone, so signing back in on the same browser is seamless; the account copy wins whenever it's further ahead.

**Server**
- A tiny API, keyed by Phosphor user and game:
  - `GET /api/save/tlbc` returns `{ save: "<string>", updatedAt }`, or 404 if there is no save yet.
  - `PUT /api/save/tlbc` with `{ save: "<string>" }` stores it.
- Reject anything that isn't base64, or that is over 64 KB.
- Store the string exactly as received. The game validates it when it loads.

**Client**
- Add one small script, for example `/tlbc/cloud.js`, loaded after `js/main.js` and only when the player is signed in. **Don't touch the game's own files for this.**
- **On load:**
  - Fetch the cloud save and decode it with `LBC.save.importString`.
  - If the cloud save has a higher `lifetimeTotal` than `LBC.engine.state().lifetimeTotal` (if equal, use whichever `lastSave` is newer), call `LBC.main.replaceState(cloudState)` and show a small note: "Loaded your cloud save."
  - Otherwise, upload the local save.
  - If the local and cloud saves are both far along and very different, it's fine to ask the player which one to keep.
- **Uploading:**
  - Every 60 seconds, upload `LBC.save.exportString(LBC.engine.state())`.
  - Also upload when the tab is hidden (`visibilitychange`) and on `pagehide`; use `fetch` with `keepalive: true`.
- If the network fails, stay silent and retry later. The local save is always the source of truth while playing.

---

## 5. Keeping it hidden

The default is **unlisted**:
- No links from radii-office.com or the other sites.
- `robots.txt` with `Disallow: /`.
- A `noindex` meta tag on every page.
- Anyone with the link can play.

Build it so the owner can switch on an **allow list** like Mango's private beta later. When that is on, the landing page and games require Phosphor sign-in plus being on the list.

---

## 6. Decisions for the owner (ask before choosing)

1. Unlisted only, or locked to a list of people from day one?
2. Should there be a secret way in from radii-office.com (for example, a hidden click on the main site)? Or is the link alone enough?
3. Self-host the fonts, or allow Google Fonts in the CSP?
4. Where Breakroom is hosted, if it's somewhere other than Mango's host.

---

## 7. Done means

- [ ] `breakroom.radii-office.com` loads the landing page over HTTPS, on desktop and on phones.
- [ ] `/tlbc/` plays the game. `/tlbc` and `/TLBC` redirect to it.
- [ ] On a page refresh, the game keeps its progress (local save), signed out and signed in.
- [ ] The browser console shows no CSP errors on the landing page or the game. Fonts are either loading or deliberately self-hosted.
- [ ] Sign in with Phosphor works using the same flow as Mango, and sign out works.
- [ ] **Sign out, sign back in: your brain is still there.** Play signed in, sign out, sign back in, and the progress is all back.
- [ ] **Different device or cleared browser:** sign in, and the progress from your account loads.
- [ ] Signed out with local progress, then signing in: that progress moves to the account and isn't lost.
- [ ] Signed in, progress on one device shows up on another after a reload.
- [ ] Signed out, the game works exactly as before, with no errors from the cloud script.
- [ ] `robots.txt` and `noindex` are in place.
- [ ] Tell the owner what was tested and anything that wasn't.

---

## Future idea (not now)

The brain cell has a running joke: at the "Remembering Your Name" milestone, it decides its name is **Kevin**. If a player is signed in, that milestone could show their Phosphor name and then decide it's Kevin anyway. Leaderboards across Breakroom (fastest to "Comprehending the Universe", most Enlightenment) would also fit later.
