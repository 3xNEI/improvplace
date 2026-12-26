# ImprovPlace

**Streets grown from hand-drawn walls, doors and windows, in true perspective. No diffusion.**

ImprovPlace is a module of [ImprovSeed](https://github.com/3xNEI/improvseed). It builds streets from the artist's drawn atoms: facades, walls, doors, windows and floors. Walls are drawn as thin vertical strips in true perspective, so the camera can turn and streets can bend (more than one vanishing point). Each seed grows a different street; light, street shape, props and crowd change from experiment to experiment.

It's the newest module, and the least finished: it grows streets, and its autoQC is still to come. The streets of The Orchard at [3xnei.games](https://3xnei.games) are its pilot. Their art isn't included here; bring your own.

## Draw your atoms

Put transparent `.png` files in `assets/` (git ignores it):

```
assets/facades/<name>.png   whole facades
assets/walls/<name>.png     wall textures
assets/doors/<name>.png
assets/windows/<name>.png
assets/floors/<name>.png    pavements and floors
assets/index.json           {"facades": ["<name>", …], "walls": […], "doors": […], "windows": […], "floors": […]}
```

`side.html` reads `assets/index.json`. `index.html` (`place.js`) still lists its atom names at the top of the file, in `A`; edit them to match yours.

Characters are optional: ImprovPose walk strips in `assets/cast/` with a `manifest.json` walk the street.

## Run it

```sh
python3 -m http.server 8813
```

from this folder, then open `index.html` (the street, in perspective) or `side.html` (a side view). Keys: Space pause, N next experiment, H hide the HUD, F fullscreen, arrows change speed. URL: `?seed=7`, `&exp=3` (preset), `&cycle=40` (new experiment every 40 s), `&still=1`, `&clean=1`.

## Licence

Code: [Apache License 2.0](LICENSE), keep [NOTICE](NOTICE). Art and what you grow from it: [ARTISTS.md](ARTISTS.md).
