# TERIYAKI BD — Setup

## 1. Supabase
1. Create a project at supabase.com.
2. SQL Editor → run migrations in order: `001_schema.sql`, `002_seed_menu.sql`, `003_public_read_grants.sql`, `004_admin_table_grants.sql`, `005_admin_order_delete.sql`, `006_distance_delivery.sql`, and `007_customer_orders.sql`.
3. Auth → enable customer sign-ups and require email confirmation. Enable Google under Auth → Providers and configure its Google OAuth client ID/secret.
4. Add `http://localhost:3000/auth/callback` and your production `/auth/callback` URL to Supabase Auth's allowed redirect URLs. In Google Cloud, use the Supabase OAuth callback URL shown in Auth → Providers → Google (usually `https://<project-ref>.supabase.co/auth/v1/callback`).
5. Auth → Users → create your admin user, then run:
   `insert into profiles (id, full_name, role) values ('<user-uuid>', 'Owner', 'admin');`
   Customer sign-ups do not receive an admin/staff profile or privileges.

## 2. Environment variables (`.env.local` / Vercel)
| Variable | Where used |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | client + server |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | client + server (RLS-protected) |
| `SUPABASE_SERVICE_ROLE_KEY` | **server only**, never prefix with `NEXT_PUBLIC_` |
| `NEXT_PUBLIC_SITE_URL` | sitemap, Open Graph |
| `OSRM_BASE_URL` | Optional routing server override; defaults to the public OSRM demo server |

## Distance-based delivery
- Migration `006_distance_delivery.sql` creates the restaurant and delivery settings records, links existing menu items/orders to TERIYAKI BD, and stores delivery coordinates, road distance, and fee snapshots.
- In Admin → Delivery Management, save the restaurant coordinates, configure fees, and enable distance pricing. It starts disabled because the current restaurant has no coordinates; while disabled, checkout keeps using the existing flat delivery charge.
- Checkout uses the customer's browser location or manually entered coordinates. The server recalculates the OSRM route and fee when placing the order; frontend fee values are not trusted.
- The default public OSRM server is for development/testing and has no production SLA. Set `OSRM_BASE_URL` to a supported routing service for production. OSRM's `driving` profile is not motorcycle-specific.
- The current ordering flow is single-restaurant; migration `006` seeds TERIYAKI BD as the default restaurant while the tables support restaurant-specific menu and order associations.
- Customers must sign in with Google or verify an email/password account before adding items and placing orders. Google accounts must return a verified email from Google; email/password sign-up uses Supabase's confirmation email. The order API verifies the Supabase session and email confirmation server-side.
- Customer profile details are saved to the signed-in Supabase user's metadata. New orders are linked to that user, and the My Orders page reads only orders owned by the signed-in customer; older orders from before migration `007_customer_orders.sql` remain unlinked.
- The order API requires `SUPABASE_SERVICE_ROLE_KEY` on the server. Keep it private and rotate it if it has been exposed.

Run focused pricing and OSRM response tests with `npm run test:delivery`.

## 3. Deploy
Push to GitHub → import in Vercel → add the variables above → deploy.

## Design notes
- Customers place orders only through the `place_order()` RPC: prices are recomputed from the database, so a tampered cart cannot change totals. `payment_method` is constrained to `COD`.
- `order_items` stores name/price snapshots, so later price edits never alter past orders.
- Items with `image_url = null` show the "Photo Coming Soon" placeholder. Photos go in the `menu-images` bucket (5 MB, jpeg/png/webp), one path per item, e.g. `items/<item-id>.webp`.
- Menu names are kept exactly as supplied (including "Beef with Black Paper" and "Lowmen"); fix them from the admin panel if you want.
