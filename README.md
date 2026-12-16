# RCD solver

Installable, offline web app that gives step-by-step reinforced concrete design solutions following the procedures and notation of M.J.B. Castro, *Simplified Reinforced Concrete Design* (2nd ed.), with NSCP 2015 provisions.

- **Calculators (offline, free):** rectangular beams (required As, capacity, balanced/maximum), T-beams, doubly reinforced beams, stirrups, torsion, axial and eccentric columns, slender columns, development length and splices, one-way slabs, two-way slabs (DDM), working stress design.
- **Scan (offline, free):** take a photo of a printed problem; the app reads it on the phone, picks the matching calculator, fills in the values, and solves. Review highlighted values before solving.
- **AI solving (optional, online):** Settings → Advanced. Uses your own Anthropic API key (pay-per-use, separate from any Claude subscription).

## Install
Open the GitHub Pages link on your phone.
- Android / Chrome: menu → *Install app* (or the Install button in Settings).
- iPhone / iPad: Safari → Share → *Add to Home Screen*.

Open it once while online; after that it works offline.

## Update
Edit the files and push to `main`. No reinstall is needed: the installed app fetches fresh files whenever it's opened online and shows a "new version is ready — Reload" notice. Offline, it keeps using the last saved copy. If you add a new file (e.g. a new icon), also add it to `FILES` in `sw.js` and bump `VERSION` there.

Check every answer before using it.
