# Mad Album on AWS (free tier)

Mad Album is MadTech's album service for photo studios: each studio signs in
with its own account and its albums show its own name, logo and colours.
One EC2 **t3.micro** (free-tier eligible, 1 GB RAM) runs the app, its
PostgreSQL + pgvector database and HTTPS, all in Docker. Photos are kept on
the server's disk.

## Install (on a fresh Ubuntu 24.04 server)

Connect with **EC2 Instance Connect** (browser terminal) and paste:

```bash
curl -fsSL https://raw.githubusercontent.com/madtechsolutions2026/digital-album/main/deploy/aws/setup.sh | sudo bash
```

It prints the address (`https://album.<ip>.sslip.io` until a real domain is
set) and the two logins. Everyone signs in at `/login`:

| Who | Email | Password |
| --- | --- | --- |
| MadTech owner (adds studios at `/platform`) | `PLATFORM_OWNER_EMAIL` | `sudo grep PLATFORM_OWNER_PASSWORD /opt/digital-album/deploy/aws/.env.aws` |
| Shoot @ Sight studio (`/admin`) | connect@shootatsightweddings.com | `sudo grep ADMIN_PASSWORD /opt/digital-album/deploy/aws/.env.aws` |

## Adding a studio

Sign in as the owner, open **Add studio**, and send the studio the welcome
message it shows (the password is shown once; **Reset password** makes a new
one). Pause a studio that hasn't paid: its console locks, its albums stay
open for its clients. Album links look like
`https://<domain>/<studio>/<album>`; older `/e/<album>` links still work.

## Own domain (madalbum.madtechsolutions.tech)

Add an **A record** for `madalbum` at the domain's DNS, pointing to the
server's IP, wait until it resolves, then on the server:

```bash
curl -fsSL https://raw.githubusercontent.com/madtechsolutions2026/digital-album/main/deploy/aws/setup.sh | sudo DOMAIN=madalbum.madtechsolutions.tech bash
```

## Everyday commands (in /opt/digital-album/deploy/aws, with sudo)

| What | Command |
| --- | --- |
| Update to latest code | `sudo bash setup.sh` |
| Status | `docker compose --env-file .env.aws ps` |
| Logs | `docker compose --env-file .env.aws logs app --tail 100 -f` |
| Backup now | `sudo dg-backup` (nightly 02:15, kept 14 days) |
| Disk space | `df -h /` |

## Limits of the free-tier server

- 1 GB memory: face scanning of a big event is slow and runs one at a time.
  Upload an event, let the scan finish, then the next. If it struggles,
  move to t3.small (2 GB) from the EC2 console (Stop → Change instance type).
- Disk: the free tier covers about 30 GB of disk in total; with WebP photos
  that is roughly 15–25 events. Delete old events or grow the disk later.
- Backups of the database are on the same disk; take an EBS snapshot of the
  disk now and then to protect photos too.
