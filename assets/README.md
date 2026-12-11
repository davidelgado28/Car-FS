# Aircraft models

## Existing files

The previous note attributed all current models to MIT-licensed GitHub projects. That permission could not be independently confirmed: the cited [FlightAirMap-3dmodels repository](https://github.com/Ysurac/FlightAirMap-3dmodels) has no repository license reported by GitHub, and its README attributes models to other repositories. Treat the rights for the existing GLB files as unverified until their individual sources and licenses are checked.

## Additional models reviewed

The [Zuujis aircraft pack](https://github.com/zuujis-cc0/free-game-assets-aircraft) describes 24 standalone, self-contained GLB aircraft models. GitHub reports the repository license as [CC0 1.0](https://github.com/zuujis-cc0/free-game-assets-aircraft/blob/main/LICENSE.txt); the pack README also identifies CC0 and says attribution is optional. Candidate aircraft that are not in the current selector include:

| Aircraft | Model directory |
| --- | --- |
| A-10 | [a10.glb](https://github.com/zuujis-cc0/free-game-assets-aircraft/blob/main/models/a10/a10.glb) |
| Cessna 208B Caravan | [c208b.glb](https://github.com/zuujis-cc0/free-game-assets-aircraft/blob/main/models/c208b/c208b.glb) |
| Concorde | [concorde.glb](https://github.com/zuujis-cc0/free-game-assets-aircraft/blob/main/models/concorde/concorde.glb) |
| F-14 | [f14.glb](https://github.com/zuujis-cc0/free-game-assets-aircraft/blob/main/models/f14/f14.glb) |
| F-16 | [F16.glb](https://github.com/zuujis-cc0/free-game-assets-aircraft/blob/main/models/f16/F16.glb) |
| Gulfstream G650 | [g650.glb](https://github.com/zuujis-cc0/free-game-assets-aircraft/blob/main/models/g650/g650.glb) |
| Gripen | [gripen.glb](https://github.com/zuujis-cc0/free-game-assets-aircraft/blob/main/models/gripen/gripen.glb) |

No external model files were downloaded or added. The simulator loads local glTF/GLB assets with `Cesium.Model.fromGltfAsync`; before adding one, verify the exact file and its orientation/scale, then add a selector option and a matching `modelOffsets` entry in `js/config.js`. CC0 covers the contributor's copyright and related rights but does not grant trademark or patent rights.
