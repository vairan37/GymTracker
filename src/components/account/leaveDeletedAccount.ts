import { signOut } from "next-auth/react";

/** Once the device is wiped: drops the session cookie and goes to the login page. */
export async function leaveDeletedAccount() {
  await signOut({ redirect: false }).catch(() => {});
  // A full load: it also drops the router's in-memory cache of the account's pages.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/login?account-deleted");
}
