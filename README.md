# ChessPractise

Cover every square of a chessboard with as few pieces as you can. ChessPractise is a static puzzle you can install: it works offline, on a phone, a tablet, or a laptop, with touch, mouse, and keyboard.

The puzzle is the classic **domination** problem. A square is visited when a piece stands on it or attacks it. The score to beat is the domination number: the smallest number of copies of that piece that can visit the whole board.

## Play locally on a Mac

You need Node.js 22 (Node 20 or newer also works).

```bash
git clone https://github.com/RajaSrinivasan/ChessPrac.git
cd ChessPrac
npm install
npm run dev
```

Vite prints a local URL, usually `http://localhost:5173`. Open that in **Safari** and in **Chrome**.

- Click or tap an empty square to place the selected piece. Tap a piece already on the board to highlight the squares it covers.
- Arrow keys move the cursor. Enter or Space places a piece (or selects one that is already there). `U` undoes. `H` asks for a hint. Esc leaves Inspect mode, or closes a dialog.
- The dev server is for trying the game. The installable service worker is built for production.

To try the installable build on the Mac:

```bash
npm run build
npm run preview
```

Open the preview URL (usually `http://localhost:4173`) in Chrome and in Safari.

- **Chrome:** use the install icon in the address bar, or the **Install** button in the header. After one successful load you can quit the network and open the installed app.
- **Safari:** File → Add to Dock (Safari 17 and later), or Share → Add to Dock. iPhone and iPad use Share → Add to Home Screen. Safari does not fire Chrome’s install prompt; the Install button opens these steps.

To open the dev server on a phone that is on the same Wi-Fi as the Mac:

```bash
npm run dev -- --host
```

Visit the Network URL Vite prints. For the installable copy, use the GitHub Pages site below, or run `npm run preview -- --host` and add that page to the home screen.

## Live site (GitHub Pages)

The workflow `.github/workflows/pages.yml` publishes the production build to GitHub Pages on every push to `main`.

One repo setting has to be on, or the workflow cannot deploy:

1. Open the repository on GitHub → **Settings** → **Pages**.
2. Under **Build and deployment**, set **Source** to **GitHub Actions** (not “Deploy from a branch”).
3. Push to `main` (or run the “Deploy GitHub Pages” workflow by hand). The first successful deploy creates the `github-pages` environment.

The workflow run on the merge (`46863161049`) built the site and uploaded the artifact. The deploy step then failed with `HttpError: Not Found` (`Failed to create deployment (status: 404)`). That is what `actions/deploy-pages` returns while Pages is still set to deploy from a branch, because the Actions deployment API is not enabled yet. The Vite base path is already `/ChessPrac/`, which is the project-site path. Nothing else in the workflow was wrong. After you switch **Source** to **GitHub Actions**, re-run **Deploy GitHub Pages**. The failed run does not retry by itself. Until that re-run, Pages keeps serving the repository files, including the unbuilt `index.html`.

The site is then:

**https://rajasrinivasan.github.io/ChessPrac/**

GitHub Pages has to be available for this repository (a public repo, or a plan that includes Pages). The Pages URL is HTTPS, which is what phones require before they will install a PWA.

## Rules

1. Pick a board from **4×4 through 16×16**.
2. Pick one piece: rook, bishop, knight, or queen.
3. Place copies of that piece on empty squares. Each placement visits its own square and every square it attacks.
4. Visit every square. Fewer pieces is better. Your best score for each piece and size is kept in `localStorage` on this device.
5. A visited empty square shows a dark dot with a light ring in its center. A piece sits on its own square instead of the dot. Hint draws a dashed orange frame. Tapping a piece tints the squares it covers gold.
6. Undo, Reset, and Hint are always available. Hint points at one square. If your pieces so far are part of a known minimum solution, the hint says so. Otherwise it names the empty square that covers the most new squares, and it does not call that square optimal.
7. Inspect shows which piece accounts for a square. While it is on, a banner says so and the button label changes to **Done**. Done or Esc returns to placing pieces. Inspect stays on until you leave it, so you can check more than one square.

### Lines

Pieces always block lines. A rook, bishop, or queen reaches the first piece on a line, includes that square, and stops. Knights jump. Putting a piece down can cut a line that another piece was using, so coverage is recalculated from the whole board.

### Opponent piece

Turn on **Opponent piece** and the next new game places one enemy piece of the same type on a random square. That square stays until you start another game (New game, Play again, or a new size or piece). You do not have to cover the enemy square. Squares it attacks still have to be visited, and they are marked so you cannot place on them. Its lines are blocked by your pieces, and yours are blocked by it. The proved minimum is hidden while an opponent piece is on the board.

The opponent square is chosen at random. If no legal placement can cover a square that is still open, the board is stuck: the app says `Stuck: N squares can't be covered`. That is not a win. Undo and New game stay available.

### The minimum

The number under **Minimum** is the domination number. It is shown only when this app has proved it.

| Piece | Boards with a proved minimum |
| --- | --- |
| Rook | Every size. The number is **n**. One rank of rooks is enough, and fewer than n always leaves a square where an empty rank crosses an empty file. |
| Bishop | Every size. The number is **n**. One bishop on each square of a central rank works, and those bishops share no diagonal, so they do not block one another. |
| Queen | 4×4 through 13×13: **2, 3, 3, 4, 5, 5, 5, 5, 6, 7**. 14×14, 15×15, and 16×16 say **unknown**. |
| Knight | 4×4 through 11×11: **4, 5, 8, 10, 12, 14, 16, 21**. 12×12 through 16×16 say **unknown**. |

Queen and knight numbers were proved by the branch-and-bound solver in `src/chess/solver.ts` (the same solver the page runs in a Web Worker when a small board is not already in the table). They match OEIS [A075458](https://oeis.org/A075458) and [A006075](https://oeis.org/A006075) for those sizes. Larger queen and knight boards are omitted rather than guessed: the search’s best placement is only an upper bound until the search finishes, and an upper bound is not the minimum.

Regenerate the table with `npm run precompute`. It refuses to write a value that disagrees with those OEIS sequences.

The piece pictures are the light rook, knight, bishop, and queen from Colin M.L. Burnett’s standard set (the same drawings used on Wikipedia and by Lichess as “cburnett”). They are unmodified Wikimedia Commons files in `src/chess/pieces/`, available under the GPL (version 2 or later), the BSD license, and the GFDL. Attribution and the license text are in `src/chess/pieces/LICENSE`.

## Tests

```bash
npm test
```

- `tests/reachability.test.ts` — attacks for every piece, lines that stop at the first piece, and the rook and bishop constructions on every size through 16×16.
- `tests/solver.test.ts` — the solver against an exhaustive search on 4×4 and 5×5, the closed forms, the classic 8×8 queen (5) and knight (12) results, and a check that every stored witness really dominates and that unknown sizes stay unknown.
- `tests/game.test.ts` — placing, undo, hints, and saved scores.
- `tests/update.test.ts` — the update check clears Cache Storage only when a new worker is waiting, and it has no way to touch saved games.

`npm run build` typechecks and writes the static site, including `manifest.webmanifest` and a service worker. Setup has an **Update app** button. It checks the service worker and, when a newer one is waiting, clears Cache Storage and reloads. Saved games in `localStorage` are left in place. The version label is `v6`.

## Project layout

- `src/chess/pieces/` — Cburnett piece SVGs and their license
- `src/chess/reachability.ts` — attack and coverage rules
- `src/chess/formulas.ts` — proved rook and bishop numbers and placements
- `src/chess/solver.ts` — exact minimum dominating set
- `src/chess/table.ts` — proved queen and knight results (`npm run precompute`)
- `src/solver.worker.ts` — looks up a proved minimum, or searches briefly for a small unknown board
- `src/main.ts` — the page
