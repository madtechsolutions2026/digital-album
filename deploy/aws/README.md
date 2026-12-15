# Digital Album on AWS (free tier)

One EC2 **t3.micro** (free-tier eligible, 1 GB RAM) runs the album, its
PostgreSQL + pgvector database and HTTPS, all in Docker. Photos are kept on
the server's disk.

## Install (on a fresh Ubuntu 24.04 server)

Connect with **EC2 Instance Connect** (browser terminal) and paste:

```bash
curl -fsSL https://raw.githubusercontent.com/madtechsolutions2026/digital-album/main/deploy/aws/setup.sh | sudo bash
```

It prints the album address (`https://album.<ip>.sslip.io` until a real domain
is set). Studio: `/admin`, user `shootatsight`; password:
`sudo grep ADMIN_PASSWORD /opt/digital-album/deploy/aws/.env.aws`.

## Own domain (e.g. album.shootatsight.com)

Add an **A record** at the domain's DNS (BigRock) pointing to the server's
Elastic IP, then on the server:

```bash
cd /opt/digital-album/deploy/aws
sudo sed -i 's/^ALBUM_DOMAIN=.*/ALBUM_DOMAIN=album.shootatsight.com/; s#^CORS_ORIGINS=.*#CORS_ORIGINS=https://album.shootatsight.com#' .env.aws
sudo docker compose --env-file .env.aws up -d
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
