"use client";

import { useEffect, useState } from "react";

export function useOnlineStatus() {
  // Lazy initializer instead of a post-mount effect: avoids a spurious
  // "online" render on mount. Guarded for SSR, where `navigator` is undefined.
  const [online, setOnline] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine
  );

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  return online;
}
