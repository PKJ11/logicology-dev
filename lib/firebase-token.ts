import jwt from "jsonwebtoken";

/**
 * Verifies a Firebase Auth ID token (from user.getIdToken()) without firebase-admin,
 * using Google's public signing certificates. Returns the verified phone number or null.
 * https://firebase.google.com/docs/auth/admin/verify-id-tokens#verify_id_tokens_using_a_third-party_jwt_library
 */
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "logicology-1f4e9";
const CERTS_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";

let certCache: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getCerts(): Promise<Record<string, string>> {
  if (certCache && certCache.expiresAt > Date.now()) return certCache.certs;
  const res = await fetch(CERTS_URL, { cache: "no-store" });
  if (!res.ok) throw new Error(`Failed to fetch Firebase certs: ${res.status}`);
  const certs = (await res.json()) as Record<string, string>;
  const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get("cache-control") || "")?.[1] || 3600);
  certCache = { certs, expiresAt: Date.now() + maxAge * 1000 };
  return certs;
}

export async function verifyFirebasePhoneToken(idToken: unknown): Promise<string | null> {
  if (typeof idToken !== "string" || !idToken) return null;
  try {
    const decoded = jwt.decode(idToken, { complete: true });
    const kid = decoded?.header?.kid;
    if (!kid) return null;

    const cert = (await getCerts())[kid];
    if (!cert) return null;

    const payload = jwt.verify(idToken, cert, {
      algorithms: ["RS256"],
      audience: FIREBASE_PROJECT_ID,
      issuer: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
    }) as jwt.JwtPayload;

    if (!payload.sub) return null;
    return typeof payload.phone_number === "string" ? payload.phone_number : null;
  } catch (error) {
    console.error("Firebase token verification failed:", error);
    return null;
  }
}
