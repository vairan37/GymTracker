"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

/** Drops what follows the "#": a confirmation link holds its token there. */
const withoutHash = <T extends { url: string }>(event: T): T => ({ ...event, url: event.url.split("#")[0] });

export function UsageAnalytics() {
  return (
    <>
      <SpeedInsights beforeSend={withoutHash} />
      <Analytics beforeSend={withoutHash} />
    </>
  );
}
