/**
 * My collection's secret folder lock (from Vetro).
 * It hides titles on this device behind a PIN, or Face ID / Touch ID / Windows Hello where the
 * device has it. It is a lock on the screen, not encryption: the titles stay in this browser's storage.
 * The PIN itself is never kept, only a slow, salted hash of it (PBKDF2), and it never leaves the device.
 */

const PIN_HASH_KEY = "cm_vault_pin_v2";
const PASSKEY_ID_KEY = "cm_vault_passkey_v1";

const hex = (buf: ArrayBuffer | Uint8Array) =>
  Array.from(buf instanceof Uint8Array ? buf : new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
const unhex = (h: string) => new Uint8Array((h.match(/../g) || []).map((b) => parseInt(b, 16)));

async function pinHash(pin: string, salt: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations: 210000 }, key, 256);
  return hex(bits);
}

function toBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array {
  const pad = str.length % 4 === 0 ? "" : "=".repeat(4 - (str.length % 4));
  const b64 = str.replace(/-/g, "+").replace(/_/g, "/") + pad;
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function hasVaultPin(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(localStorage.getItem(PIN_HASH_KEY));
}

export async function setVaultPin(pin: string): Promise<void> {
  const clean = pin.trim();
  if (!/^\d{4,12}$/.test(clean)) {
    throw new Error("The PIN needs 4 to 12 digits.");
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  localStorage.setItem(PIN_HASH_KEY, `${hex(salt)}:${await pinHash(clean, salt)}`);
}

export async function verifyVaultPin(pin: string): Promise<boolean> {
  const [salt, stored] = (localStorage.getItem(PIN_HASH_KEY) || "").split(":");
  if (!salt || !stored) return false;
  return (await pinHash(pin.trim(), unhex(salt))) === stored;
}

export function clearVaultCredentials(): void {
  localStorage.removeItem(PIN_HASH_KEY);
  localStorage.removeItem(PASSKEY_ID_KEY);
}

export function hasRegisteredPasskey(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(localStorage.getItem(PASSKEY_ID_KEY));
}

export async function isPlatformBiometricsAvailable(): Promise<boolean> {
  if (
    typeof window === "undefined" ||
    !window.PublicKeyCredential ||
    !window.isSecureContext
  ) {
    return false;
  }
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export async function registerVaultPasskey(): Promise<void> {
  if (!(await isPlatformBiometricsAvailable())) {
    throw new Error("Platform biometrics (Face ID / Touch ID / Windows Hello) are not available on this origin.");
  }
  const challenge = new Uint8Array(32);
  crypto.getRandomValues(challenge);
  const userId = new Uint8Array(16);
  crypto.getRandomValues(userId);

  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { name: "ClassMap Library" },
      user: {
        id: userId,
        name: "my-collection-secret-folder",
        displayName: "My collection secret folder"
      },
      pubKeyCredParams: [
        { type: "public-key", alg: -7 },
        { type: "public-key", alg: -257 }
      ],
      authenticatorSelection: {
        authenticatorAttachment: "platform",
        userVerification: "required"
      },
      timeout: 60000
    }
  })) as PublicKeyCredential | null;

  if (!cred) {
    throw new Error("Biometric enrollment was cancelled.");
  }
  localStorage.setItem(PASSKEY_ID_KEY, toBase64Url(cred.rawId));
}

export async function verifyVaultPasskey(): Promise<boolean> {
  const idStr = localStorage.getItem(PASSKEY_ID_KEY);
  if (!idStr || !(await isPlatformBiometricsAvailable())) return false;

  const challenge = new Uint8Array(32);
  crypto.getRandomValues(challenge);
  const rawId = fromBase64Url(idStr);

  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge,
      allowCredentials: [
        {
          id: rawId.buffer as ArrayBuffer,
          type: "public-key"
        }
      ],
      userVerification: "required",
      timeout: 60000
    }
  });

  return Boolean(assertion);
}
