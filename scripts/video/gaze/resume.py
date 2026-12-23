import json
import struct
import sys
import time
import zlib
from pathlib import Path

import bpy as b

root = Path(b.data.filepath).parent
s = b.context.scene
p = b.context.preferences.addons["cycles"].preferences
args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
mode = args[0] if args else "resume"


def valid(f):
    if not f.exists():
        return False
    data = f.read_bytes()
    if data[:8] != b"\x89PNG\r\n\x1a\n" or data[16:24] != struct.pack(
        ">II", 1920, 1080
    ):
        return False
    i = 8
    while i + 12 <= len(data):
        n = int.from_bytes(data[i : i + 4], "big")
        j = i + 8 + n
        if j + 4 > len(data) or zlib.crc32(data[i + 4 : j]) != int.from_bytes(
            data[j : j + 4], "big"
        ):
            return False
        if data[i + 4 : i + 8] == b"IEND":
            return j + 4 == len(data)
        i = j + 4
    return False


assert (root / "Silk.vdb").is_file()
assert (
    s.render.engine == "CYCLES"
    and s.render.resolution_percentage == 100
    and s.cycles.samples == 128
)
folder = root / "frames"
folder.mkdir(exist_ok=True)
pending = [f for f in range(216, 0, -1) if not valid(folder / f"{f:04d}.png")]
print(
    json.dumps(
        {
            "version": b.app.version_string,
            "remaining": len(pending),
            "next": pending[:1],
        }
    ),
    flush=True,
)
if mode == "verify":
    if pending:
        raise RuntimeError("Incomplete PNG sequence")
else:
    for backend in ["OPTIX", "CUDA", "HIP", "ONEAPI", "METAL"]:
        try:
            p.compute_device_type = backend
            ds = p.get_devices_for_type(backend)
        except (TypeError, ValueError, RuntimeError):
            continue
        for d in ds:
            d.use = d.type == backend
        if any(d.use for d in ds):
            break
    else:
        raise RuntimeError("No Cycles GPU detected. Check GPU drivers.")
    s.cycles.device = "GPU"
    s.render.use_persistent_data = True
    print(
        json.dumps({"backend": backend, "devices": [d.name for d in ds if d.use]}),
        flush=True,
    )
    if mode == "check":
        pending = []
    if mode == "test":
        pending = pending[:1]
    for f in pending:
        t = time.monotonic()
        out = folder / f"{f:04d}.png"
        tmp = folder / f"render-{f:04d}.png"
        s.frame_set(f)
        s.render.filepath = str(tmp)
        b.ops.render.render(write_still=True)
        if not valid(tmp):
            raise RuntimeError("Invalid PNG")
        if out.exists():
            out.rename(folder / (out.name + ".invalid-" + str(time.time_ns())))
        tmp.replace(out)
        print(
            json.dumps({"frame": f, "seconds": round(time.monotonic() - t, 2)}),
            flush=True,
        )
