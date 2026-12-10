import { createFileRoute } from "@tanstack/react-router";
import { peutSupprimer, schemaSuppression, verifierComptes } from "@/lib/sync-comptes";

export const Route = createFileRoute("/api/public/comptes/supprimer")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["NOVA_STORE_SSO_SECRET"] ?? "";
        const corps = await request.text();
        const ok = await verifierComptes(
          secret,
          request.headers.get("x-nova-horodatage"),
          request.headers.get("x-nova-signature"),
          corps,
        );
        if (!ok) return new Response("Signature invalide", { status: 401 });
        let json: unknown;
        try {
          json = JSON.parse(corps);
        } catch {
          return new Response("JSON invalide", { status: 400 });
        }
        const parse = schemaSuppression.safeParse(json);
        if (!parse.success) return new Response("Données invalides", { status: 400 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        // Index e-mail → id des utilisateurs
        const ids = new Map<string, string>();
        for (let page = 1; ; page++) {
          const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
          if (error) return new Response("Lecture des comptes impossible", { status: 500 });
          for (const u of data.users) if (u.email) ids.set(u.email.toLowerCase(), u.id);
          if (data.users.length < 1000) break;
        }

        let traites = 0;
        for (const c of parse.data.comptes) {
          const id = ids.get(c.email.toLowerCase());
          if (!id) { traites++; continue; }
          const { data: r, error: er } = await supabaseAdmin.from("user_roles").select("role").eq("user_id", id);
          if (er) return new Response("Lecture des rôles impossible", { status: 500 });
          if (!peutSupprimer((r ?? []).map((x) => x.role))) { traites++; continue; }
          // Rôles et rattachements de site (profil), puis le compte. Les données métier restent (liens mis à vide).
          await supabaseAdmin.from("user_roles").delete().eq("user_id", id);
          await supabaseAdmin.from("site_members").delete().eq("user_id", id);
          const { error: ed } = await supabaseAdmin.auth.admin.deleteUser(id);
          if (ed) return new Response("Suppression impossible", { status: 500 });
          ids.delete(c.email.toLowerCase());
          traites++;
        }
        return Response.json({ ok: true, traites });
      },
    },
  },
});
