# Supabase Free readiness
This checklist contains no production data or credentials. Do not publish database dumps or media inventories in this repository.

## Before downgrade
- Check organization Usage for uncached and cached egress separately (5 GB/month each on Free), database size, MAU and Edge Function invocations. Review a period after the R2 cutover, not only historical migration traffic.
- Download a recent database backup while still on Pro. For an ongoing off-site logical backup use the official Supabase CLI db dump procedures (roles, schema and data, including auth as documented). Store encrypted in a private location separate from production. Verify restoration in an isolated environment; never restore over production as a test.
- Back up the private R2 bucket independently; a database backup does not contain the photos or videos. Preserve object keys and verify counts/checksums. Do not publish signed URLs, object paths or credentials.
- Verify actual gallery upload, thumbnails, cover, original download, ZIP/PIN, opening video, logo and client avatar on desktop and mobile. Do not use existing client files as destructive test fixtures.
- Check all CI gates; preserve legacy read/delete adapters until their safe retirement is verified. Ensure new media uploads fail closed if R2 is unavailable.
- Downgrade only after the checks pass. Free may pause inactive projects and does not offer the same backup features as Pro. Review organization-wide effects, including inactive projects.

## Read-only database preflight
```sql
select pg_database_size(current_database()) as database_bytes,
       (select count(*) from storage.objects) as storage_objects,
       (select coalesce(sum((metadata->>'size')::bigint),0) from storage.objects) as storage_bytes,
       (select count(*) from auth.users) as registered_users;
select bucket, provider, count(*) as objects, sum(bytes) as bytes,
       count(*) filter (where verified_at is null) as unverified
from public.fotura_media_objects
group by bucket, provider order by bucket, provider;
```
These queries are not a backup or a measurement of monthly billing egress.

Official documentation:
- https://supabase.com/docs/guides/platform/backups
- https://supabase.com/docs/guides/platform/manage-your-usage/egress
- https://supabase.com/docs/guides/platform/manage-your-subscription
