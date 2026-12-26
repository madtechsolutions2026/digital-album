"""
Import a wedding's photos straight from a shared Google Drive folder.

The studio pastes a Drive folder link shared as "Anyone with the link".
Photos directly in that folder go into the chapter the studio picked; each
sub-folder becomes a chapter of its own (Haldi/, Mehendi/, ...), and anything
deeper inside a sub-folder joins that sub-folder's chapter.

One Google API key for the whole platform (GOOGLE_API_KEY) is enough: public
folders need no sign-in. Photos are shrunk to a 1920px WebP on the way in -
exactly what the browser upload sends - so they are stored as-is, and faces
are scanned afterwards in the usual background job.
"""

import asyncio
import io
import logging
import re
from dataclasses import dataclass, field
from typing import Dict, List, Optional

import httpx
from PIL import Image, ImageOps

logger = logging.getLogger(__name__)

API = "https://www.googleapis.com/drive/v3/files"
FOLDER_MIME = "application/vnd.google-apps.folder"
IMAGE_MIMES = {"image/jpeg", "image/png", "image/webp"}
MAX_PHOTOS = 50_000  # per import; the plan's storage is the real limit
MAX_DOWNLOAD_BYTES = 60 * 1024 * 1024  # a single camera original larger than this is skipped


class DriveImportError(Exception):
    """A problem the studio can fix (bad link, folder not shared, ...)."""


def parse_folder_id(link: str) -> Optional[str]:
    """Folder id from any usual Drive folder link, or a bare id."""
    link = (link or "").strip()
    for pattern in (r"/folders/([A-Za-z0-9_-]{10,})", r"[?&]id=([A-Za-z0-9_-]{10,})"):
        m = re.search(pattern, link)
        if m:
            return m.group(1)
    if re.fullmatch(r"[A-Za-z0-9_-]{10,}", link):
        return link
    return None


@dataclass
class DriveFile:
    file_id: str
    name: str
    size: int
    thumb: Optional[str] = None  # Google's own resizable preview link
    longest: int = 0             # longest side of the original, in pixels


@dataclass
class DrivePlan:
    folder_name: str
    # chapter name -> photos for it, in Drive's name order
    chapters: Dict[str, List[DriveFile]] = field(default_factory=dict)
    skipped_other: int = 0  # videos, RAW, HEIC, docs - not imported

    @property
    def total(self) -> int:
        return sum(len(v) for v in self.chapters.values())


def _explain(resp: httpx.Response) -> str:
    try:
        reason = (resp.json().get("error", {}).get("errors") or [{}])[0].get("reason", "")
    except Exception:
        reason = ""
    if resp.status_code == 404:
        return ("Mad Album can't open that folder. In Google Drive, click Share on the folder and set "
                "General access to \"Anyone with the link\", then try again.")
    if resp.status_code in (400, 403) and reason in ("keyInvalid", "badRequest", "accessNotConfigured",
                                                     "forbidden", "ipRefererBlocked"):
        return "Google Drive import isn't set up correctly on the server yet. Please contact MadTech."
    if resp.status_code == 429 or "Exceeded" in reason:
        return "Google Drive is busy right now. Please try again in a few minutes."
    return f"Google Drive answered with an error ({resp.status_code}). Please try again."


class DriveClient:
    def __init__(self, api_key: str):
        if not api_key:
            raise DriveImportError("Google Drive import isn't switched on yet. Please contact MadTech.")
        self.key = api_key
        self.http = httpx.AsyncClient(timeout=httpx.Timeout(60.0, connect=15.0), follow_redirects=True,
                                      limits=httpx.Limits(max_connections=100, max_keepalive_connections=100))

    async def close(self):
        await self.http.aclose()

    async def _get(self, url: str, params: dict) -> httpx.Response:
        params = {**params, "key": self.key}
        for attempt in range(4):
            try:
                resp = await self.http.get(url, params=params)
            except httpx.HTTPError as e:
                if attempt == 3:
                    raise DriveImportError(f"Couldn't reach Google Drive ({e.__class__.__name__}).")
                await asyncio.sleep(2 * (attempt + 1))
                continue
            if resp.status_code in (429, 500, 502, 503) and attempt < 3:
                await asyncio.sleep(2 * (attempt + 1))
                continue
            return resp
        return resp

    async def folder_name(self, folder_id: str) -> str:
        resp = await self._get(f"{API}/{folder_id}", {"fields": "id,name,mimeType", "supportsAllDrives": "true"})
        if resp.status_code != 200:
            raise DriveImportError(_explain(resp))
        data = resp.json()
        if data.get("mimeType") != FOLDER_MIME:
            raise DriveImportError("That link is a single file, not a folder. Paste the link of the folder instead.")
        return data.get("name") or "Drive folder"

    async def children(self, folder_id: str) -> List[dict]:
        items, token = [], None
        while True:
            params = {
                "q": f"'{folder_id}' in parents and trashed = false",
                "fields": "nextPageToken, files(id,name,mimeType,size,thumbnailLink,imageMediaMetadata(width,height))",
                "pageSize": "1000",
                "orderBy": "name",
                "supportsAllDrives": "true",
                "includeItemsFromAllDrives": "true",
            }
            if token:
                params["pageToken"] = token
            resp = await self._get(API, params)
            if resp.status_code != 200:
                raise DriveImportError(_explain(resp))
            data = resp.json()
            items.extend(data.get("files", []))
            token = data.get("nextPageToken")
            if not token:
                return items

    async def preview_1920(self, f: "DriveFile") -> Optional[bytes]:
        """Google's own 1920px WebP copy of a photo (about 200 KB instead of 20 MB),
        or None when Google has none or it is clearly too small."""
        bases = []
        if f.thumb:
            bases.append(re.sub(r"=s\d+(-[a-z0-9-]+)?$", "", f.thumb))
        # Public files also have a preview by id, used when the listing gave no link
        bases.append(f"https://lh3.googleusercontent.com/d/{f.file_id}")
        want = min(1920, f.longest) if f.longest else 1920
        for base in bases:
            try:
                resp = await self.http.get(base + "=s1920-rw")
            except httpx.HTTPError:
                continue
            if resp.status_code != 200 or not resp.headers.get("content-type", "").startswith("image/"):
                continue
            try:
                with Image.open(io.BytesIO(resp.content)) as im:
                    got = max(im.size)
            except Exception:
                continue
            # Google sometimes caps previews at 1600px: still sharp for an album
            if got >= min(want, 1600) - 2:
                return resp.content
        return None

    async def download(self, file_id: str) -> bytes:
        resp = await self._get(f"{API}/{file_id}", {"alt": "media", "supportsAllDrives": "true"})
        if resp.status_code != 200:
            raise DriveImportError(_explain(resp))
        return resp.content


async def build_plan(client: DriveClient, folder_id: str, root_chapter: str) -> DrivePlan:
    """Walk the shared folder and decide which photo goes into which chapter."""
    plan = DrivePlan(folder_name=await client.folder_name(folder_id))

    def add(chapter: str, item: dict) -> bool:
        if plan.total >= MAX_PHOTOS:
            return False
        if item.get("mimeType") in IMAGE_MIMES:
            meta = item.get("imageMediaMetadata") or {}
            plan.chapters.setdefault(chapter, []).append(
                DriveFile(item["id"], item.get("name") or item["id"], int(item.get("size") or 0),
                          item.get("thumbnailLink"), max(int(meta.get("width") or 0), int(meta.get("height") or 0))))
        else:
            plan.skipped_other += 1
        return True

    async def walk(fid: str, chapter: str, depth: int):
        for item in await client.children(fid):
            if item.get("mimeType") == FOLDER_MIME:
                if depth < 6:
                    await walk(item["id"], chapter, depth + 1)
            elif not add(chapter, item):
                return

    for item in await client.children(folder_id):
        if item.get("mimeType") == FOLDER_MIME:
            name = (item.get("name") or "").strip()[:100] or "Other"
            await walk(item["id"], name, 1)
        else:
            add(root_chapter, item)
    return plan


def to_webp(data: bytes) -> bytes:
    """A 1920px WebP, upright, as the browser upload makes it."""
    with Image.open(io.BytesIO(data)) as im:
        # JPEGs decode straight at 1/2, 1/4 or 1/8 size: several times faster and
        # far less memory than decoding a 24 MP original and shrinking it after.
        if im.format == "JPEG":
            im.draft("RGB", (1920, 1920))
        im = ImageOps.exif_transpose(im)
        if im.mode not in ("RGB", "L"):
            im = im.convert("RGB")
        im.thumbnail((1920, 1920), Image.LANCZOS)
        out = io.BytesIO()
        im.save(out, "WEBP", quality=80, method=3)
        return out.getvalue()


def ready_to_store(data: bytes) -> bool:
    """Already a WebP within the size the server keeps: store as-is, no CPU."""
    from app.services.image_compressor import ImageCompressor
    return data[:4] == b"RIFF" and data[8:12] == b"WEBP" and len(data) <= ImageCompressor.TARGET_SIZE_BYTES


def webp_name(name: str) -> str:
    return re.sub(r"\.[^.]+$", "", name) + ".webp"
