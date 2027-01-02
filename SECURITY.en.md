# Security Policy

[🇮🇩 Bahasa Indonesia](SECURITY.md) · 🇬🇧 **English**

Thanks for helping keep COY safe.

## Reporting a Vulnerability

**Please do not open a public issue** for security issues.  
Send a private report through **GitHub Security Advisories** under **Security -> Report a vulnerability** in this repository (reports in **English** or **Bahasa Indonesia** are both welcome). Please include:

1. A short description of the issue and the affected area.
2. Clear reproduction steps (or a simple PoC).
3. Estimated impact.

I aim to respond within 7 days.

## Security Principles

- **No secrets in the repo:** Passwords, tokens, and server API keys live in `.env` (outside the web root and gitignored) or in hosting environment variables.
- **BYOK for AI Tutor:** User AI API keys stay in each browser's `localStorage` and are never stored on the server. AI output is sanitized with DOMPurify before rendering.
- **Untrusted code execution:** The terminal runs code via an external sandbox; the local fallback runner applies code length limits, short execution timeouts, per-IP rate limiting, a basic blocklist, and auto-cleaned temp directories.
- **Strict content access:** JSON content reads are restricted by a path allowlist and checked with `realpath` so requests cannot escape the data folder.
- **No SQL backend database:** Accounts and configuration do not use an external SQL server, so backend SQL injection does not apply.
- **Locked & movable admin area:** The admin area requires authentication, uses strict rate limiting, checks `Origin`, and supports a custom slug via the `COY_ADMIN_PATH` environment variable.

## Self-Hosting / Deployment Notes

- Point your server document root to **`public/`**, not the project root.
- Never commit `.env` to the repository.
- Run behind **HTTPS** with CDN or reverse-proxy rate limiting enabled.
- Use a long random admin password and set `COY_ADMIN_PATH` to a private slug on public repos.
- For the local runner on a public server, run the container as non-root (see `Dockerfile`) and restrict outbound network access.
