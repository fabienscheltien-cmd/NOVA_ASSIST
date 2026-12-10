import { describe, expect, it } from "vitest";
import { moisAcceptes, peutSupprimer, signerComptes, verifierComptes } from "./sync-comptes";

const S = "x".repeat(40);
const T = Date.UTC(2026, 0, 10);
const corps = '{"comptes":[]}';

describe("suppression de comptes signée", () => {
  it("accepte la clé du mois courant et du précédent", async () => {
    const [cur, prec] = moisAcceptes(T);
    expect([cur, prec]).toEqual(["2026-01", "2025-12"]);
    for (const m of [cur!, prec!]) {
      expect(await verifierComptes(S, String(T), await signerComptes(S, m, String(T), corps), corps, T)).toBe(true);
    }
  });
  it("refuse une clé plus ancienne", async () => {
    expect(await verifierComptes(S, String(T), await signerComptes(S, "2025-11", String(T), corps), corps, T)).toBe(false);
  });
  it("refuse un horodatage hors ±5 min", async () => {
    const h = String(T - 6 * 60_000);
    expect(await verifierComptes(S, h, await signerComptes(S, "2026-01", h, corps), corps, T)).toBe(false);
  });
  it("ne supprime jamais un super admin, seulement l'accueil", () => {
    expect(peutSupprimer(["hotesse"])).toBe(true);
    expect(peutSupprimer(["super_admin"])).toBe(false);
    expect(peutSupprimer(["hotesse", "super_admin"])).toBe(false);
    expect(peutSupprimer([])).toBe(false);
  });
});
