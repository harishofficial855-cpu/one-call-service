# Dynamic Category Landing Pages

Category landing pages are managed from **Admin Dashboard → Category Pages**. They use the isolated `categorylandingpages`, `showcaseservices`, `showcasemedia`, and `showcaseMedia.files/chunks` storage; they do not reuse or update provider-owned `Users`, `Providers`, or `Services` records.

## Admin workflow

1. Create a category page and set its category name, URL slug, description, hero text, icon, display order, and optional banner.
2. Save the page before adding showcase services.
3. Add each service with its own image, description, INR price, service filter, display order, active state, and section (`Boys`, `Girls`, or `All / Unisex`).
4. Publish the category page when its public content is ready. Draft pages and inactive services are not shown in public API responses.

No sample prices, service images, provider profiles, ratings, or production seed writes are supplied. For example, Beauty Parlour content is created and priced by an authorized admin through this workflow.

## Public routes

- `/category/:slug` displays all published showcase services.
- `/category/:slug/boys` and `/category/:slug/girls` display the selected section (plus explicitly shared `all` services).
- `/category/:slug/service/:serviceId` displays details, related showcase services, and only matching real provider listings when the existing service API returns registered provider contact details.

Public API reads are available under `/api/category-landings`. Admin CRUD and image upload routes under `/api/category-landings/admin` require an authenticated admin role. Uploaded images use an isolated GridFS bucket and remain private until referenced by published content; admin image previews use an authenticated endpoint.

Production deployment or any production database operation that creates these collections requires prior confirmation of the production database target and a verified complete backup, including any GridFS collections.
