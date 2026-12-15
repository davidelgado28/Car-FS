export function hideLoadingWhenTilesReady(globe, loadingElement) {
  const finish = () => {
    loadingElement.classList.add("done");
    loadingElement.setAttribute("aria-busy", "false");
  };

  if (globe.tilesLoaded) {
    finish();
    return () => {};
  }

  let removeListener;
  removeListener = globe.tileLoadProgressEvent.addEventListener((pendingTiles) => {
    if (pendingTiles === 0 && globe.tilesLoaded) {
      finish();
      removeListener();
    }
  });
  return removeListener;
}
