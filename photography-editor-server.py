#!/usr/bin/env python3
"""Local photography editor. Run: python3 photography-editor-server.py"""
import argparse
from datetime import datetime
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import math
import re
import subprocess
import uuid
from pathlib import Path
import tempfile
from urllib.parse import urlsplit, parse_qs

ROOT = Path(__file__).resolve().parent
LAYOUTS = ROOT / "alt/photography-layouts.json"
PROJECTS = json.loads((ROOT / "photography-data.json").read_text())


FONTS = {"inherit", "Arial", "Helvetica", "Times New Roman", "Georgia", "Courier New", "Verdana", "Trebuchet MS"}


def number(value, minimum, maximum):
    if isinstance(value, bool) or not isinstance(value, (float, int)) or not math.isfinite(value) or not minimum <= value <= maximum:
        raise ValueError("A layout value is outside the permitted range.")


def validate_text(style):
    if not isinstance(style, dict) or not isinstance(style.get("content"), str) or len(style["content"]) > 5000:
        raise ValueError("Text must contain at most 5000 characters.")
    if style.get("font") not in FONTS or style.get("align") not in {"left", "center", "right"}:
        raise ValueError("Invalid text font or alignment.")
    if style.get("color") != "inherit" and not re.fullmatch(r"#[0-9a-fA-F]{6}", str(style.get("color"))):
        raise ValueError("Invalid text color.")
    for name, low, high in [("size", 8, 160), ("lineHeight", .9, 3), ("tracking", -5, 20)]:
        if style.get(name) is not None:
            number(style[name], low, high)
    if not isinstance(style.get("bold"), bool) or not isinstance(style.get("italic"), bool):
        raise ValueError("Invalid text emphasis.")


def validate(data):
    if not isinstance(data, dict) or data.get("version") != 1 or not isinstance(data.get("projects"), dict):
        raise ValueError("Invalid photography layout settings.")
    known = {project["id"]: project for project in PROJECTS}
    for project_id, config in data["projects"].items():
        if project_id not in known or not isinstance(config, dict):
            raise ValueError("Unknown photography project.")
        project = known[project_id]
        if config.get("transitionColor") is not None and not re.fullmatch(r"#[0-9a-fA-F]{6}", str(config["transitionColor"])):
            raise ValueError("Choose a valid transition line color.")
        section_sources = [set(section["images"]) for section in project["sections"]]
        uploads = config.get("uploads", [])
        if not isinstance(uploads, list) or len(uploads) > 1000:
            raise ValueError("Invalid uploaded photographs.")
        for photo in uploads:
            src, index = photo.get("src", ""), photo.get("section")
            if not re.fullmatch(r"assets/photography/uploads/" + re.escape(project_id) + r"/[a-f0-9]{32}\.jpg", src) or not (ROOT / src).is_file():
                raise ValueError("An uploaded photograph is missing from the portfolio folder.")
            if not isinstance(index, int) or not 0 <= index < len(section_sources):
                raise ValueError("Invalid upload section.")
            number(photo.get("width"), 1, 50000); number(photo.get("height"), 1, 50000)
            section_sources[index].add(src)
        if config.get("layout", "natural") not in {"natural", "square", "scattered"}:
            raise ValueError("Invalid layout style.")
        for name, low, high in [("focalX", 0, 100), ("focalY", 0, 100), ("gap", 0, 60), ("galleryWidth", 40, 76), ("columns", 2, 4)]:
            number(config.get(name), low, high)
        sections = config.get("sections")
        if not isinstance(sections, list) or len(sections) != len(project["sections"]):
            raise ValueError("All project sections must be present.")
        visible_sources = set()
        for section, available in zip(sections, section_sources):
            hidden = section.get("hidden", [])
            if not isinstance(hidden, list) or not set(hidden) <= available or len(set(hidden)) != len(hidden):
                raise ValueError("Invalid removed photographs.")
            expected = available - set(hidden)
            visible_sources.update(expected)
            order = section.get("order", [])
            if not isinstance(order, list) or len(order) != len(expected) or set(order) != expected:
                raise ValueError("Each visible photograph must appear exactly once.")
            rows = section.get("rows")
            if not isinstance(rows, list) or any(not isinstance(row, list) or not row for row in rows):
                raise ValueError("Invalid photo rows.")
            flattened = [src for row in rows for src in row]
            if len(flattened) != len(expected) or set(flattened) != expected:
                raise ValueError("The photo rows must contain every visible photograph exactly once.")
            frames = section.get("frames")
            if not isinstance(frames, dict) or set(frames) != available:
                raise ValueError("Missing photo frame settings.")
            for frame in frames.values():
                for name, low, high in [("span", 1, 4), ("x", 0, 95), ("y", 0, 2000), ("width", 5, 100), ("rotation", -45, 45)]:
                    number(frame.get(name), low, high)
        if not visible_sources or config.get("background") not in visible_sources:
            raise ValueError("Keep at least one visible photograph and choose a visible background.")
        if "texts" in config:
            texts = config["texts"]
            validate_text(texts["title"]); validate_text(texts["subtitle"])
            if len(texts["sections"]) != len(sections):
                raise ValueError("Missing section text.")
            for style in texts["sections"]: validate_text(style)
        boxes = config.get("textBoxes", [])
        if not isinstance(boxes, list) or len(boxes) > 50:
            raise ValueError("Use at most 50 text boxes per project.")
        ids = set()
        for box in boxes:
            validate_text(box)
            if not re.fullmatch(r"[a-zA-Z0-9_-]{1,80}", str(box.get("id"))) or box["id"] in ids or box.get("anchor") not in {"opening", "gallery"}:
                raise ValueError("Invalid text box.")
            ids.add(box["id"])
            for name, low, high in [("x", 0, 95), ("y", 0, 2000), ("width", 5, 100)]: number(box.get(name), low, high)
    return data


class EditorHTTPServer(ThreadingHTTPServer):
    # Browser page reloads can request many styles, scripts and photos together.
    request_queue_size = 128


class EditorHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def reply(self, status, value):
        content = json.dumps(value).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def allowed_host(self):
        return self.headers.get("Host") in {f"127.0.0.1:{self.server.server_port}", f"localhost:{self.server.server_port}"}

    def do_GET(self):
        if not self.allowed_host():
            return self.reply(403, {"error": "Use the local editor address."})
        if urlsplit(self.path).path == "/__portfolio_editor/status":
            return self.reply(200, {"canSave": True, "canUpload": True, "editorVersion": 2})
        # Settings backups stay on disk; they are not served by the editor.
        if "/.editor-backups" in self.path:
            return self.reply(404, {"error": "Not found"})
        super().do_GET()

    def do_POST(self):
        request = urlsplit(self.path)
        origins = {f"http://127.0.0.1:{self.server.server_port}", f"http://localhost:{self.server.server_port}"}
        if request.path != "/__portfolio_editor/upload":
            return self.reply(404, {"error": "Not found"})
        if not self.allowed_host() or self.headers.get("Origin") not in origins:
            return self.reply(403, {"error": "Upload from the local editor page."})
        output = None
        try:
            query = parse_qs(request.query)
            project_id = query.get("project", [""])[0]
            project = next((item for item in PROJECTS if item["id"] == project_id), None)
            section = int(query.get("section", ["0"])[0])
            if not project or not 0 <= section < len(project["sections"]):
                raise ValueError("Choose an upload section.")
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 32 * 1024 * 1024:
                raise ValueError("Choose a photo smaller than 32 MB.")
            if self.headers.get("Content-Type", "").split(";")[0] not in {"image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "image/gif", "application/octet-stream"}:
                raise ValueError("Choose a JPEG, PNG, WebP or HEIC photograph.")
            folder = ROOT / "assets/photography/uploads" / project_id
            folder.mkdir(parents=True, exist_ok=True)
            output = folder / (uuid.uuid4().hex + ".jpg")
            with tempfile.TemporaryDirectory(prefix="photography-upload-") as temporary:
                source = Path(temporary) / "original"
                remaining = length
                with source.open("wb") as handle:
                    while remaining:
                        chunk = self.rfile.read(min(remaining, 1024 * 1024))
                        if not chunk: raise ValueError("The upload was interrupted.")
                        handle.write(chunk); remaining -= len(chunk)
                result = subprocess.run(["/usr/bin/sips", "-Z", "2400", "-s", "format", "jpeg", "-s", "formatOptions", "85", str(source), "--out", str(output)], capture_output=True, text=True, timeout=60)
                if result.returncode or not output.is_file():
                    raise ValueError("This file could not be read as a photograph.")
            result = subprocess.run(["/usr/bin/sips", "-g", "pixelWidth", "-g", "pixelHeight", str(output)], capture_output=True, text=True, timeout=20)
            width = re.search(r"pixelWidth: (\d+)", result.stdout)
            height = re.search(r"pixelHeight: (\d+)", result.stdout)
            if not width or not height: raise ValueError("Could not read the photo dimensions.")
            photo = {"src": output.relative_to(ROOT).as_posix(), "section": section,
                     "width": int(width[1]), "height": int(height[1]), "name": Path(query.get("name", ["Uploaded photograph"])[0]).name[:160]}
            self.reply(200, {"photo": photo})
        except (ValueError, TypeError, subprocess.TimeoutExpired) as error:
            if output and output.exists(): output.unlink()
            self.reply(400, {"error": str(error)})
        except OSError:
            if output and output.exists(): output.unlink()
            self.reply(500, {"error": "The photo could not be copied into the portfolio."})

    def do_PUT(self):
        if urlsplit(self.path).path != "/__portfolio_editor/layout":
            return self.reply(404, {"error": "Not found"})
        origins = {f"http://127.0.0.1:{self.server.server_port}", f"http://localhost:{self.server.server_port}"}
        if not self.allowed_host() or self.headers.get("Origin") not in origins:
            return self.reply(403, {"error": "Save from the local editor page."})
        if self.headers.get("Content-Type", "").split(";")[0] != "application/json":
            return self.reply(415, {"error": "Expected JSON settings."})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 500000:
                raise ValueError("Invalid settings file size.")
            data = validate(json.loads(self.rfile.read(length)))
            content = json.dumps(data, indent=2, ensure_ascii=False) + "\n"
            backups = ROOT / ".editor-backups"
            backups.mkdir(exist_ok=True)
            stamp = datetime.now().strftime("%Y%m%d-%H%M%S-%f")
            if LAYOUTS.exists():
                (backups / f"photography-layouts-{stamp}.json").write_bytes(LAYOUTS.read_bytes())
            with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=LAYOUTS.parent, delete=False) as handle:
                handle.write(content)
                temporary = Path(handle.name)
            temporary.replace(LAYOUTS)
            self.reply(200, {"saved": True})
        except (ValueError, TypeError, KeyError, AttributeError) as error:
            self.reply(400, {"error": str(error)})
        except OSError:
            self.reply(500, {"error": "Could not write settings. The previous file is preserved."})


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Local photography layout editor")
    parser.add_argument("--port", type=int, default=4174)
    args = parser.parse_args()
    server = EditorHTTPServer(("127.0.0.1", args.port), partial(EditorHandler, directory=str(ROOT)))
    print(f"Photography editor: http://127.0.0.1:{args.port}/alt/photography-editor.html", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.server_close()
