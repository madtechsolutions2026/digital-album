"""
Import couples from the Shoot @ Sight website into DG Album as events.

Reads the website's shoots-db.json and Cloudflare R2 credentials from the
shoot-sight project, lists every photo in each couple's R2 folder, and
creates an event + photo records here. Photos stay on R2 (stored as their
public URLs) - nothing is downloaded or re-uploaded.

Sub-folders inside a couple's R2 folder (e.g. "haldi/", "02 Wedding/")
become chapters/categories. Photos directly in the folder go into
"Wedding". Camera folders like "Cam1" are ignored for naming.

Safe to re-run: an existing event with the same name is reused and photos
already imported are skipped.

Usage (from the backend folder):
    py import_shoot_sight.py --dry-run          # list what would be imported
    py import_shoot_sight.py                    # import both couples
    py import_shoot_sight.py --faces            # import, then index faces for Find me
    py import_shoot_sight.py --website-only     # only the photos shown on the website
    py import_shoot_sight.py --site "D:\\Projects\\shoot-sight" --slug aishwarya-and-akshay

Any other R2 folder (e.g. a client album copied from Google Drive):
    py import_shoot_sight.py --folder "ramya and lathendra" --title "Ramya & Lathendra" --date 2026-11-20 --dry-run
"""

import argparse
import asyncio
import io
import json
import os
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from urllib.parse import quote, unquote, urlparse
from sqlalchemy.orm import noload

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

DEFAULT_SITE = os.path.normpath(os.path.join(HERE, "..", "..", "shoot-sight"))
DEFAULT_SLUGS = ["aishwarya-and-akshay", "srinidhi-and-ramya"]
IMAGE_EXT = (".webp", ".jpg", ".jpeg", ".png")
CAMERA_FOLDER = re.compile(r"^cam(era)?[\s_-]?\d+$", re.I)
DEFAULT_CHAPTER = "Wedding"


# ---------------------------------------------------------------- helpers

def read_env(path):
    env = {}
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            env[k.strip()] = v.strip().strip('"').strip("'")
    return env


def folder_prefix(hero_url):
    """'https://pub.../aishwarya%20and%20akshay/KRP_8213.webp' -> 'aishwarya and akshay/'"""
    path = unquote(urlparse(hero_url).path).lstrip("/")
    return path.rsplit("/", 1)[0] + "/"


def clean_chapter(name):
    """'02 - Haldi' -> 'Haldi', 'bride_getting_ready' -> 'Bride Getting Ready'"""
    n = re.sub(r"^\s*\d+\s*[\.\-_)]*\s*", "", name).replace("_", " ").strip()
    n = re.sub(r"\s+", " ", n)
    # 'haldi' / 'DAY 2 HALDI' -> 'Haldi' / 'Day 2 Haldi'; mixed case is kept as typed
    return n.title() if (n.islower() or n.isupper()) else (n or name)


def chapter_for(rel_path):
    """Chapter from the folder path below the couple folder, skipping camera folders."""
    folders = rel_path.split("/")[:-1]
    for f in folders:
        if f.strip() and not CAMERA_FOLDER.match(f.strip()):
            return f.strip()
    return None


def chapter_sort_key(raw):
    m = re.match(r"^\s*(\d+)", raw)
    return (0, int(m.group(1)), raw.lower()) if m else (1, 0, raw.lower())


def dedupe_by_stem(keys):
    """Same photo uploaded as .jpg and .webp -> keep the .webp."""
    best = {}
    for k in keys:
        stem = k.rsplit(".", 1)[0].lower()
        if stem not in best or k.lower().endswith(".webp"):
            best[stem] = k
    return sorted(best.values(), key=lambda k: k.lower())


def image_size(read_head):
    """Width/height from the first bytes of an image, or None."""
    try:
        from PIL import ImageFile
        data = read_head()
        p = ImageFile.Parser()
        p.feed(data)
        if p.image:
            return p.image.size
    except Exception:
        pass
    return None


# ---------------------------------------------------------------- sources

def r2_client(env):
    import boto3
    from botocore.config import Config
    return boto3.client(
        "s3",
        endpoint_url=f"https://{env['R2_ACCOUNT_ID']}.r2.cloudflarestorage.com",
        aws_access_key_id=env["R2_ACCESS_KEY_ID"],
        aws_secret_access_key=env["R2_SECRET_ACCESS_KEY"],
        region_name="auto",
        config=Config(signature_version="s3v4", retries={"max_attempts": 3}),
    )


def list_r2_keys(client, bucket, prefix):
    keys = []
    paginator = client.get_paginator("list_objects_v2")
    for page in paginator.paginate(Bucket=bucket, Prefix=prefix):
        for obj in page.get("Contents", []):
            k = obj["Key"]
            if k.lower().endswith(IMAGE_EXT):
                keys.append(k)
    return keys


def collect_photos_r2(client, env, shoot):
    prefix = shoot.get("prefix") or folder_prefix(shoot["heroImage"])
    keys = dedupe_by_stem(list_r2_keys(client, env["R2_BUCKET_NAME"], prefix))
    public = env["R2_PUBLIC_URL"].rstrip("/")

    def head(key):
        return lambda: client.get_object(
            Bucket=env["R2_BUCKET_NAME"], Key=key, Range="bytes=0-131071"
        )["Body"].read()

    with ThreadPoolExecutor(max_workers=16) as pool:
        sizes = list(pool.map(lambda k: image_size(head(k)), keys))

    photos = []
    for key, size in zip(keys, sizes):
        rel = key[len(prefix):]
        photos.append({
            "url": f"{public}/{quote(key)}",
            "filename": rel.rsplit("/", 1)[-1],
            "raw_chapter": chapter_for(rel),
            "size": size,
        })
    return prefix, photos


def collect_photos_website(shoot):
    """Fallback: just the gallery photos listed on the website."""
    prefix = folder_prefix(shoot["heroImage"])
    urls = list(dict.fromkeys([shoot["heroImage"], *shoot.get("gallery", [])]))

    def fetch_head(url):
        def _read():
            import urllib.request
            req = urllib.request.Request(url, headers={"Range": "bytes=0-131071"})
            with urllib.request.urlopen(req, timeout=20) as r:
                return r.read()
        return _read

    with ThreadPoolExecutor(max_workers=8) as pool:
        sizes = list(pool.map(lambda u: image_size(fetch_head(u)), urls))

    return prefix, [
        {"url": u, "filename": unquote(u.rsplit("/", 1)[-1]), "raw_chapter": None, "size": s}
        for u, s in zip(urls, sizes)
    ]


def assign_chapters(photos):
    raws = sorted({p["raw_chapter"] for p in photos if p["raw_chapter"]}, key=chapter_sort_key)
    names = {raw: clean_chapter(raw) for raw in raws}
    for p in photos:
        p["chapter"] = names.get(p["raw_chapter"], DEFAULT_CHAPTER)
    ordered = list(dict.fromkeys(names[r] for r in raws))
    if any(p["chapter"] == DEFAULT_CHAPTER for p in photos) and DEFAULT_CHAPTER not in ordered:
        ordered.append(DEFAULT_CHAPTER)
    return ordered


def event_date(shoot):
    for key in ("eventDate", "createdAt"):
        v = shoot.get(key)
        if v:
            try:
                return datetime.fromisoformat(v.replace("Z", "+00:00"))
            except ValueError:
                pass
    return datetime.now(timezone.utc)


# ---------------------------------------------------------------- database

async def save_event(shoot, chapters, photos):
    from sqlalchemy import select
    from app.database import async_session_maker
    from app.models.event import Event
    from app.models.photo import Photo
    from app.services.auth import (
        generate_access_code, generate_password, hash_password, generate_share_slug,
    )

    async with async_session_maker() as db:
        event = (await db.execute(select(Event).options(noload(Event.photos)).where(Event.name == shoot["title"]))).scalars().first()
        password = None
        if event is None:
            code = generate_access_code()
            while (await db.execute(select(Event).options(noload(Event.photos)).where(Event.access_code == code))).scalar_one_or_none():
                code = generate_access_code()
            password = generate_password()
            event = Event(
                name=shoot["title"],
                event_date=event_date(shoot),
                access_code=code,
                password_hash=hash_password(password),
                share_slug=generate_share_slug(),
                venue=shoot.get("location") or None,
                cover_url=shoot.get("heroImage"),
                categories=chapters,
            )
            db.add(event)
            await db.flush()
            created = True
        else:
            created = False
            merged = list(event.categories or [])
            for c in chapters:
                if c not in merged:
                    merged.append(c)
            event.categories = merged
            # Earlier --folder imports saved a placeholder address as the cover
            if event.cover_url and event.cover_url.startswith("https://r2.local/"):
                event.cover_url = None
            if not event.cover_url:
                event.cover_url = shoot.get("heroImage")
            if not event.venue:
                event.venue = shoot.get("location") or None

        existing = set((await db.execute(
            select(Photo.file_path).where(Photo.event_id == event.event_id)
        )).scalars().all())
        # file_path is unique across events, so skip URLs another event already owns
        taken = set((await db.execute(
            select(Photo.file_path).where(Photo.file_path.in_([p["url"] for p in photos]))
        )).scalars().all())

        added = 0
        for p in photos:
            if p["url"] in existing or p["url"] in taken:
                continue
            meta = {
                "original_filename": p["filename"],
                "category": p["chapter"],
                "source": "shoot-sight-r2",
            }
            if p["size"]:
                meta["stored_size"] = {"width": p["size"][0], "height": p["size"][1]}
            db.add(Photo(event_id=event.event_id, file_path=p["url"], photo_metadata=meta))
            added += 1

        await db.commit()
        # Refresh only plain columns - loading event.photos would also pull face
        # data, which needs the pgvector extension.
        await db.refresh(event, attribute_names=["event_id", "name", "share_slug", "access_code"])
        return event, created, password, added


async def index_faces(event_id):
    from uuid import uuid4
    from app.services.job_store import job_store
    from app.tasks.face_processing import process_faces_background

    job_id = str(uuid4())
    job_store.create(job_id)
    await process_faces_background(job_id, event_id)
    status = job_store.get(job_id) or {}
    return status.get("status"), status


# ---------------------------------------------------------------- main

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--site", default=DEFAULT_SITE, help="Path to the shoot-sight project")
    ap.add_argument("--slug", action="append", help="Website shoot slug (repeatable)")
    ap.add_argument("--dry-run", action="store_true", help="Show what would be imported, change nothing")
    ap.add_argument("--website-only", action="store_true", help="Only the photos listed on the website (no R2 listing)")
    ap.add_argument("--faces", action="store_true", help="Index faces afterwards so Find me works")
    ap.add_argument("--folder", help="Import this R2 folder instead of website couples")
    ap.add_argument("--title", help="Event name for --folder (default: the folder name)")
    ap.add_argument("--date", help="Event date for --folder, YYYY-MM-DD")
    ap.add_argument("--venue", default="", help="Venue for --folder")
    ap.add_argument("--album-url", default="http://localhost:3000", help="Base URL for printed album links")
    args = ap.parse_args()

    db_path = os.path.join(args.site, "backend", "shoots-db.json")
    env_path = os.path.join(args.site, "backend", ".env")
    if args.folder:
        if args.website_only:
            sys.exit("--folder needs R2 access; drop --website-only.")
        folder = args.folder.strip().strip("/")
        shoots = {folder: {
            "slug": folder,
            "title": args.title or folder.title(),
            # Only the folder part of this URL is used, to find the R2 prefix
            "prefix": folder + "/",
            "heroImage": None,  # no website cover: the album picks one from the photos
            "eventDate": args.date,
            "location": args.venue,
        }}
        slugs = [folder]
    else:
        slugs = args.slug or DEFAULT_SLUGS
        if not os.path.exists(db_path):
            sys.exit(f"Could not find {db_path}. Pass --site with the shoot-sight project folder.")
        with open(db_path, encoding="utf-8") as f:
            shoots = {s["slug"]: s for s in json.load(f)}
        missing = [s for s in slugs if s not in shoots]
        if missing:
            sys.exit(f"Not found in shoots-db.json: {', '.join(missing)}. Available: {', '.join(shoots)}")

    client = env = None
    if not args.website_only:
        if not os.path.exists(env_path):
            sys.exit(f"Could not find {env_path} (needed for R2 keys). Use --website-only to skip R2.")
        env = read_env(env_path)
        need = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME", "R2_PUBLIC_URL"]
        absent = [k for k in need if not env.get(k)]
        if absent:
            sys.exit(f"{env_path} is missing {', '.join(absent)}. Use --website-only to skip R2.")
        client = r2_client(env)

    plans = []
    for slug in slugs:
        shoot = shoots[slug]
        print(f"\n== {shoot['title']} ({shoot.get('location', '')})")
        try:
            if args.website_only:
                prefix, photos = collect_photos_website(shoot)
            else:
                prefix, photos = collect_photos_r2(client, env, shoot)
        except Exception as e:
            sys.exit(f"   Could not list photos from R2: {e}\n   Check the R2 keys in {env_path}, or rerun with --website-only.")

        if not photos:
            print(f"   No photos found under R2 folder '{prefix}'. Skipping.")
            continue

        chapters = assign_chapters(photos)
        sized = sum(1 for p in photos if p["size"])
        print(f"   R2 folder : {prefix}")
        print(f"   Photos    : {len(photos)} ({sized} with dimensions)")
        for c in chapters:
            print(f"   - {c}: {sum(1 for p in photos if p['chapter'] == c)}")
        plans.append((shoot, chapters, photos))

    if args.dry_run:
        print("\nDry run: nothing was written. Run again without --dry-run to import.")
        return

    async def run():
        for shoot, chapters, photos in plans:
            event, created, password, added = await save_event(shoot, chapters, photos)
            print(f"\n{'Created' if created else 'Updated'} event: {event.name} (id {event.event_id})")
            print(f"   Photos added : {added}")
            print(f"   Client link  : {args.album_url.rstrip('/')}/e/{event.share_slug}")
            print(f"   Event code   : {event.access_code}")
            if password:
                print(f"   Password     : {password}   (shown only now)")
            if args.faces:
                print("   Indexing faces for Find me (this can take a while)...")
                status, info = await index_faces(event.event_id)
                print(f"   Face indexing: {status} {info.get('progress', '')}")
        if not args.faces:
            print("\nTip: run again with --faces (or use the console's face processing) so Find me can match selfies.")

    asyncio.run(run())


if __name__ == "__main__":
    main()
