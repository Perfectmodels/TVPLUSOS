import { createHmac, timingSafeEqual } from "node:crypto";

type GuestQrClaims = {
  sub: string;
  jti: string;
  iss: "tvplusos";
  aud: "production-guest";
  iat: number;
  exp: number;
};

function getSecret() {
  const secret = process.env.GUEST_QR_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("GUEST_QR_SECRET doit contenir au moins 32 caractères.");
  }
  return secret;
}

function signature(value: string, key:string) {
  return createHmac("sha256", key).update(value).digest();
}

export function createGuestQrToken(guestId: string, version: string, expiresAt?:number,key=getSecret()) {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString(
    "base64url",
  );
  const payload = Buffer.from(
    JSON.stringify({
      sub: guestId,
      jti: version,
      iss: "tvplusos",
      aud: "production-guest",
      iat: now,
      exp: Math.min(now + 60 * 60 * 24,expiresAt??Infinity),
    } satisfies GuestQrClaims),
  ).toString("base64url");
  const unsigned = `${header}.${payload}`;
  return `${unsigned}.${signature(unsigned,key).toString("base64url")}`;
}

export function verifyGuestQrToken(token: unknown,key=getSecret()): GuestQrClaims | null {
  if (typeof token !== "string" || token.length > 4096) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [headerPart, payloadPart, signaturePart] = parts;
  let header: unknown;
  let claims: unknown;
  let providedSignature: Buffer;
  try {
    header = JSON.parse(Buffer.from(headerPart, "base64url").toString("utf8"));
    claims = JSON.parse(Buffer.from(payloadPart, "base64url").toString("utf8"));
    providedSignature = Buffer.from(signaturePart, "base64url");
  } catch {
    return null;
  }

  if (
    typeof header !== "object" ||
    header === null ||
    !("alg" in header) ||
    header.alg !== "HS256" ||
    !("typ" in header) ||
    header.typ !== "JWT"
  ) {
    return null;
  }

  const expectedSignature = signature(`${headerPart}.${payloadPart}`,key);
  if (
    providedSignature.length !== expectedSignature.length ||
    !timingSafeEqual(providedSignature, expectedSignature)
  ) {
    return null;
  }

  if (
    typeof claims !== "object" ||
    claims === null ||
    !("sub" in claims) ||
    typeof claims.sub !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      claims.sub,
    ) ||
    !("jti" in claims) ||
    typeof claims.jti !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      claims.jti,
    ) ||
    !("iss" in claims) ||
    claims.iss !== "tvplusos" ||
    !("aud" in claims) ||
    claims.aud !== "production-guest" ||
    !("iat" in claims) ||
    typeof claims.iat !== "number" ||
    !("exp" in claims) ||
    typeof claims.exp !== "number"
  ) {
    return null;
  }

  const now = Math.floor(Date.now() / 1000);
  if (claims.exp <= now || claims.iat > now + 60 || claims.exp - claims.iat > 60 * 60 * 24) {
    return null;
  }

  return claims as GuestQrClaims;
}
