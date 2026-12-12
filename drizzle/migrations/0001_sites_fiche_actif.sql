ALTER TABLE public.sites
  ADD COLUMN adresse text,
  ADD COLUMN code_postal text,
  ADD COLUMN email_accueil text,
  ADD COLUMN logo_url text,
  ADD COLUMN actif boolean NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION public.can_read_site(_user_id uuid, _site_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  select public.has_role(_user_id, 'super_admin')
      or exists (
        select 1 from public.site_members m join public.sites s on s.id = m.site_id
        where m.user_id = _user_id and m.site_id = _site_id and s.actif
      )
$$;