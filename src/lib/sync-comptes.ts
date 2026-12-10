/**
 * Appels signés Nova Store → Nova Assist pour les comptes.
 * En-têtes : x-nova-horodatage (ms, ±5 min) et x-nova-signature
 * (HMAC-SHA256 base64url de `${horodatage}.${corps}` avec la clé du mois).
 * Clé du mois = HMAC-SHA256(NOVA_STORE_SSO_SECRET, "AAAA-MM") ; mois courant et précédent acceptés.
 * HYPOTHÈSE à confirmer avec le code de Nova Store (voir deriverCleMois).
 */
import { z } from "zod";

export const FENETRE_MS = 5 * 60_000;
const enc = new TextEncoder();

function b64url(o: Uint8Array): string {
  let s = "";
  for (const x of o) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function hmac(cle: Uint8Array<ArrayBuffer>, texte: string): Promise<Uint8Array<ArrayBuffer>> {
  const k = await crypto.subtle.importKey("raw", cle, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(texte)));
}
export function mois(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}
export function moisAcceptes(maintenant: number): string[] {
  const d = new Date(maintenant);
  const prec = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1));
  return [mois(d), mois(prec)];
}
export async function deriverCleMois(secret: string, m: string): Promise<Uint8Array<ArrayBuffer>> {
  return hmac(enc.encode(secret), m);
}
export async function signerComptes(secret: string, m: string, horodatage: string, corps: string) {
  return b64url(await hmac(await deriverCleMois(secret, m), `${horodatage}.${corps}`));
}
function egal(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
export async function verifierComptes(
  secret: string,
  horodatage: string | null,
  signature: string | null,
  corps: string,
  maintenant = Date.now(),
): Promise<boolean> {
  if (secret.length < 32 || !horodatage || !signature) return false;
  const t = Number(horodatage);
  if (!Number.isFinite(t) || Math.abs(maintenant - t) > FENETRE_MS) return false;
  for (const m of moisAcceptes(maintenant)) {
    if (egal(await signerComptes(secret, m, horodatage, corps), signature)) return true;
  }
  return false;
}

export const schemaSuppression = z.object({
  comptes: z
    .array(z.object({ email: z.string().trim().email().max(255), site_id: z.string().optional() }))
    .max(500),
});

/** Seul un compte d'accueil (rôle « hotesse » ici) sans rôle super_admin peut être supprimé. */
export function peutSupprimer(roles: string[]): boolean {
  return roles.includes("hotesse") && !roles.includes("super_admin");
}
