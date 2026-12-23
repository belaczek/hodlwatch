// Persistence is suspended before resetting or importing state so that a
// pending throttled write, pagehide flush, or visibilitychange flush cannot
// overwrite freshly cleared or imported localStorage data with stale state.
let persistenceSuspended = false;

export const suspendPersistence = (): void => {
  persistenceSuspended = true;
};

export const resumePersistence = (): void => {
  persistenceSuspended = false;
};

export const isPersistenceSuspended = (): boolean => persistenceSuspended;
