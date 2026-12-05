# Tim’s Diecast Garage

This GitHub branch is the deployment package for the 482-listing showroom. It keeps the compiled storefront and sample photographs in `dist/`. The original Velocity site deploys from the repository’s `master` branch.

For local review, run `npm ci` and `npm start` with Node 24 or later. The showroom uses port 56568 by default. Open `/admin` to manage the catalog. An unclaimed local installation writes a private one-time setup link to `.runtime/Private owner setup.md`. Keep this file out of Git.

On Railway, configure the domain port as 3000 and `PORT=3000`. Attach a volume at `/data` and set `DATA_DIR=/data/garage`. Set `ADMIN_SETUP_HASH` to the SHA-256 hash of a newly generated private setup code. Open the HTTPS `/admin#setup=<code>` link privately to choose the owner credentials. Save the recovery code shown after setup. The setup code stops working after the first owner is created.

Use the on-screen Owner’s Guide for listing edits, media, branding, policies, team access and backups. Save drafts before publishing. Download backups periodically, keep them private, and retain this package with the original bundled photos.

This showroom uses sample prices and availability. Cart and customer accounts are demonstrations. The sample listing photographs must be replaced with authorized inventory images before opening sales.
