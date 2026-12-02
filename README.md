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
2. Pick one piece: rook, bishop, knight, queen, king, or pawn.
3. Place copies of that piece on empty squares. Each placement visits its own square and every square it attacks.
4. Visit every square. Fewer pieces is better. Your best score for each piece, size, and blocking setting is kept in `localStorage` on this device.
5. A visited empty square shows a dark dot with a light ring in its center. A piece sits on its own square instead of the dot. Hint draws a dashed orange frame. Tapping a piece tints the squares it covers gold.
6. Undo, Reset, and Hint are always available. Hint points at one square. If your pieces so far are part of a known minimum solution, the hint says so. Otherwise it names the empty square that covers the most new squares, and it does not call that square optimal.
7. Inspect shows which piece accounts for a square. While it is on, a banner says so and the button label changes to **Done**. Done or Esc returns to placing pieces. Inspect stays on until you leave it, so you can check more than one square.

### Pawns

A pawn **covers the square it stands on** and **attacks one step diagonally toward the top of the board** (the higher rank). It does not attack straight ahead, sideways, or backward. Every pawn in the puzzle attacks the same way, toward the top. Knights jump, so other pieces never block them. Kings only step one square.

### Blocking

The default is the classic domination rule: **pieces do not block lines**. Sliding attacks are the same as on an empty board.

There is a **Pieces block lines** switch. For a single piece type it does **not** change which squares end up visited. A rook, bishop, or queen that stands on a line re-covers the squares beyond it, so the union of visited squares matches the open-line rule. What does change is the credit in Inspect: the nearer piece is the one that reaches a square once the line is blocked. Kings, knights, and pawns are unaffected either way. The minimum does not change when the switch is on. Randomized tests check that the visited set is identical for both settings.

### The minimum

The number under **Minimum** is the domination number. It is shown only when this app has proved it.

| Piece | Boards with a proved minimum |
| --- | --- |
| Rook | Every size. The number is **n**. One rank of rooks is enough, and fewer than n always leaves a square where an empty rank crosses an empty file. |
| Bishop | Every size. The number is **n**. One bishop on each square of a central rank works, and a bishop covers at most one square of any single file. Those bishops do not share a diagonal, so blocking does not change the placement. |
| King | Every size. The number is **⌈n / 3⌉²** (4 for 4×4–6×6, 9 for 7×7–9×9, 16 for 10×10–12×12, 25 for 13×13–15×15, 36 for 16×16). |
| Queen | 4×4 through 13×13: **2, 3, 3, 4, 5, 5, 5, 5, 6, 7**. 14×14, 15×15, and 16×16 say **unknown**. |
| Knight | 4×4 through 11×11: **4, 5, 8, 10, 12, 14, 16, 21**. 12×12 through 16×16 say **unknown**. |
| Pawn | Every size from 4×4 through 16×16: **8, 12, 16, 23, 28, 33, 44, 49, 56, 70, 78, 85, 104**. |

Queen and knight numbers were proved by the branch-and-bound solver in `src/chess/solver.ts` (the same solver the page runs in a Web Worker when a small board is not already in the table). They match OEIS [A075458](https://oeis.org/A075458) and [A006075](https://oeis.org/A006075) for those sizes. Larger queen and knight boards are omitted rather than guessed: the search’s best placement is only an upper bound until the search finishes, and an upper bound is not the minimum. Pawn numbers come from the exact row-by-row dynamic program in `src/chess/pawn.ts`.

Regenerate the table with `npm run precompute`. It refuses to write a value that disagrees with those OEIS sequences.

The piece pictures on the board and in the piece picker are original SVG silhouettes in `src/chess/icons.ts`. They are not from a third-party set.

## Tests

```bash
npm test
```

- `tests/reachability.test.ts` — attacks for every piece, blocking, the rook/bishop/king constructions on every size through 16×16, pawn solutions, and the proof that blocking does not change the visited set.
- `tests/solver.test.ts` — the solver against an exhaustive search on 4×4 (every piece) and 5×5 (queen, knight, pawn), the closed forms, the classic 8×8 queen (5) and knight (12) results, and a check that every stored witness really dominates and that unknown sizes stay unknown.
- `tests/game.test.ts` — placing, undo, hints, and saved scores.

`npm run build` typechecks and writes the static site, including `manifest.webmanifest` and a service worker.

## Project layout

- `src/chess/icons.ts` — original piece silhouettes
- `src/chess/reachability.ts` — attack and coverage rules
- `src/chess/formulas.ts` — proved rook, bishop, and king numbers and placements
- `src/chess/solver.ts` — exact minimum dominating set
- `src/chess/pawn.ts` — exact pawn minimum
- `src/chess/table.ts` — proved queen, knight, and pawn results (`npm run precompute`)
- `src/solver.worker.ts` — looks up a proved minimum, or searches briefly for a small unknown board
- `src/main.ts` — the page
