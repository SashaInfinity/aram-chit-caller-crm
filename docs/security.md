# Security and privacy

## Browser demo

- Data stays in this browser. No analytics, no outside requests, strict content security policy.
- Roles change what the interface shows, but anyone using that browser can read its storage. **Use synthetic data only.**

## Self-hosted server

- Permissions and consent are enforced on the server. Each user receives only the data their role allows.
- Passwords use scrypt. Sessions are random, stored hashed, `HttpOnly`, `SameSite=Strict`, and last 10 hours.
- Five wrong passwords pause that name and address for 15 minutes.
- Cross-site posts are refused. Uploads are limited to 15 MB of known audio types.
- The audit table refuses edits and deletions, and each entry is hash-linked to the one before.
- Withdrawal, erasure and retention delete recordings from the database.

## Not covered yet

- Two-step sign-in and password reset.
- Encryption of the database file. Use an encrypted disk.
- Automatic backups. Backups also need the same retention and erasure rules.
- An independent security test and legal review. Both are needed before real customer data.
- Many simultaneous users. It suits a small office, not a call centre.
- Someone who controls the server can rewrite the whole audit chain. Export it regularly to a separate place.
