// Navigation can trigger injection while initialization is still injecting.
// Run them in order so page bindings cannot be registered concurrently.
function guardWhatsAppInjection(instance, onFailure, onPage) {
  const inject = instance.inject.bind(instance);
  let pending = Promise.resolve();
  let guardedPage = null;
  const guardSyncCallback = () => {
    const page = instance.pupPage;
    if (!page || page === guardedPage) return;
    guardedPage = page;
    onPage?.(page);
    const expose = page.exposeFunction.bind(page);
    page.exposeFunction = (name, callback) => {
      if (name !== "onAppStateHasSyncedEvent") return expose(name, callback);
      let syncInProgress = null;
      return expose(name, (...args) => {
        if (!syncInProgress) {
          syncInProgress = Promise.resolve().then(() => callback(...args))
            .catch(error => { onFailure(error); })
            .finally(() => { syncInProgress = null; });
        }
        return syncInProgress;
      });
    };
  };
  instance.inject = (...args) => {
    const current = pending.then(() => { guardSyncCallback(); return inject(...args); }).catch(error => {
      if (error?.name !== "AbortError") onFailure(error);
    });
    pending = current;
    return current;
  };
}

module.exports = { guardWhatsAppInjection };
