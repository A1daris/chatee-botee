import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** False on the server and until React handles the events of the page. */
export function useIsHydrated() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
