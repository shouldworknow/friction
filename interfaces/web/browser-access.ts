import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const lifetime = 5 * 60_000;

const digest = (value: string) => createHash("sha256").update(value).digest();

/**
 * Remembers which browsers the developer let in. It keeps everything in memory, so a value sent
 * to another program listening on this port after a crash doesn't work once Friction restarts.
 */
export function browserAccess() {
  const name = `${randomBytes(16).toString("hex")}.localhost`;
  const cookie = randomBytes(32).toString("base64url");
  const expected = digest(cookie);
  const expiries = new Map<string, number>();

  const forgetExpired = () => {
    for (const [ticket, expiry] of expiries) if (expiry < Date.now()) expiries.delete(ticket);
  };

  return {
    /**
     * The host name that the pages are under. Browsers share cookies between every server at
     * 127.0.0.1, and keep what an earlier server on the same port left behind, such as a script
     * that reads later pages. No other server can have used this name.
     */
    name,

    /** Issues a ticket that lets one browser in, once and soon. */
    issueTicket: () => {
      forgetExpired();
      const ticket = randomBytes(32).toString("base64url");
      expiries.set(digest(ticket).toString("hex"), Date.now() + lifetime);
      return ticket;
    },

    /** The cookie to give the browser, if its ticket is still good. */
    redeem: (ticket: string) => {
      forgetExpired();
      return expiries.delete(digest(ticket).toString("hex")) ? cookie : undefined;
    },

    allows: (value: string | undefined) => timingSafeEqual(digest(value ?? ""), expected),
  };
}

export type BrowserAccess = ReturnType<typeof browserAccess>;
