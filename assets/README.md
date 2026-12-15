# Aircraft models

## Existing files

The previous note attributed all current models to MIT-licensed GitHub projects. That permission could not be independently confirmed: the cited [FlightAirMap-3dmodels repository](https://github.com/Ysurac/FlightAirMap-3dmodels) has no repository license reported by GitHub, and its README attributes models to other repositories. Treat the rights for the existing GLB files as unverified until their individual sources and licenses are checked.

## Additional models reviewed

No external model files were downloaded or added. The simulator loads local glTF/GLB assets with `Cesium.Model.fromGltfAsync`; before adding one, verify the exact file and its orientation/scale, then add a selector option and a matching `modelOffsets` entry in `js/config.js`. CC0 covers the contributor's copyright and related rights but does not grant trademark or patent rights.
