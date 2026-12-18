import crypto from "node:crypto";

/** Stateless signed token: base64url(userId).HMAC. Swap for JWT/OAuth later without touching routes. */
export function signToken(userId: string, secret: string): string {
  const payload = Buffer.from(userId).toString("base64url");
  return `${payload}.${mac(payload, secret)}`;
}

export function verifyToken(token: string, secret: string): string | null {
  const [payload, sig, extra] = token.split(".");
  if (!payload || !sig || extra !== undefined) return null;
  const expected = Buffer.from(mac(payload, secret));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null;
  return Buffer.from(payload, "base64url").toString();
}

const mac = (payload: string, secret: string) =>
  crypto.createHmac("sha256", secret).update(payload).digest("base64url");
