"""
Mixes the light of the rendered frames into the hour of each prayer, and adds the sky and the
rings of light. The colours are in LOOKS; the darkest one of each sky is also GROUND in
apps/web/src/lib/adhan-scene.ts.

    python grade.py FRAMES stills OUT [--frame 0] [--looks isha]   single pictures, to judge colours
    python grade.py FRAMES films OUT [--looks isha]                a film and a still for each prayer

FRAMES is the folder that minaret.py filled. The first run also takes the noise out of every frame
and keeps the results there, so that folder grows to 17 GB. OUT needs 5 GB while films are made.

Use the Python that comes with Blender, because it has numpy and OpenImageIO, and have FFmpeg on
the path. The noise is taken out by Blender's own library, which this script finds on Windows only.
"""
import argparse, ctypes, json, math, os, shutil, subprocess, sys
from multiprocessing import Pool
import numpy as np
import OpenImageIO as oiio

LIGHTS = ("sky", "key", "rim", "lamp", "wash")
BLENDER = os.path.abspath(os.path.join(os.path.dirname(sys.executable), "..", "..", ".."))


# ── Reading a frame and taking the noise out ───────────────────────────────────

def read(path):
    f = oiio.ImageInput.open(path)
    out = {}
    while True:
        s = f.spec()
        px = np.asarray(f.read_image(oiio.FLOAT), np.float32).reshape(s.height, s.width, s.nchannels)
        for i, n in enumerate(s.channelnames):
            out[n.split(".", 1)[1]] = px[..., i]
        if not f.seek_subimage(f.current_subimage() + 1, 0):
            break
    f.close()
    return out


class Denoiser:
    """Open Image Denoise, straight from Blender's own copy."""

    def __init__(self, w, h):
        shared = os.path.join(BLENDER, "blender.shared")
        os.add_dll_directory(shared)
        lib = self.lib = ctypes.CDLL(os.path.join(shared, "OpenImageDenoise.dll"))
        P, S = ctypes.c_void_p, ctypes.c_size_t
        for name, res, a in (
            ("oidnNewDevice", P, [ctypes.c_int]), ("oidnCommitDevice", None, [P]),
            ("oidnNewBuffer", P, [P, S]), ("oidnWriteBuffer", None, [P, S, S, P]), ("oidnReadBuffer", None, [P, S, S, P]),
            ("oidnNewFilter", P, [P, ctypes.c_char_p]),
            ("oidnSetFilterImage", None, [P, ctypes.c_char_p, P, ctypes.c_int, S, S, S, S, S]),
            ("oidnSetFilterBool", None, [P, ctypes.c_char_p, ctypes.c_bool]),
            ("oidnCommitFilter", None, [P]), ("oidnExecuteFilter", None, [P]),
            ("oidnGetDeviceError", ctypes.c_int, [P, ctypes.POINTER(ctypes.c_char_p)]),
        ):
            fn = getattr(lib, name); fn.restype, fn.argtypes = res, a
        self.dev = lib.oidnNewDevice(3)  # NVIDIA card
        lib.oidnCommitDevice(self.dev)
        if self.error():
            self.dev = lib.oidnNewDevice(1)  # processor
            lib.oidnCommitDevice(self.dev)
        self.size = w * h * 12
        self.buf = {n: lib.oidnNewBuffer(self.dev, self.size) for n in (b"color", b"albedo", b"normal", b"output")}
        self.filter = lib.oidnNewFilter(self.dev, b"RT")
        for n, b in self.buf.items():
            lib.oidnSetFilterImage(self.filter, n, b, 3, w, h, 0, 0, 0)
        lib.oidnSetFilterBool(self.filter, b"hdr", True)
        lib.oidnCommitFilter(self.filter)
        if e := self.error():
            raise RuntimeError(e)

    def error(self):
        msg = ctypes.c_char_p()
        return msg.value if self.lib.oidnGetDeviceError(self.dev, ctypes.byref(msg)) else None

    def put(self, name, img):
        img = np.ascontiguousarray(img, np.float32)
        self.lib.oidnWriteBuffer(self.buf[name], 0, self.size, img.ctypes.data)

    def __call__(self, img):
        self.put(b"color", img)
        self.lib.oidnExecuteFilter(self.filter)
        if e := self.error():
            raise RuntimeError(e)
        out = np.empty(img.shape, np.float32)
        self.lib.oidnReadBuffer(self.buf[b"output"], 0, self.size, out.ctypes.data)
        return out


rgb = lambda ch, p: np.stack([ch[f"{p}.{c}"] for c in "RGB"], -1)


def clean(src, i, cache=[]):
    """Takes the noise out of frame `i` and keeps the result beside it, for every later mix."""
    kept = os.path.join(src, f"{i:04d}.npz")
    if os.path.exists(kept):
        return kept
    ch = read(os.path.join(src, f"{i:04d}.exr"))
    alpha = np.clip(ch["Combined.A"], 0, 1)
    if not cache:
        cache.append(Denoiser(alpha.shape[1], alpha.shape[0]))
    d = cache[0]
    d.put(b"albedo", np.clip(rgb(ch, "Denoising Albedo"), 0, 1))
    d.put(b"normal", np.stack([ch["Denoising Normal." + c] for c in "XYZ"], -1))
    depth = next(ch[n] for n in ("Depth.Z", "Depth.V") if n in ch)
    lights = {g: np.maximum(d(rgb(ch, "Combined_" + g)), 0) for g in LIGHTS}
    depth = np.minimum(depth, 2e4)
    np.savez(kept, alpha=np.float16(alpha), depth=np.float16(depth), **{g: np.float16(x) for g, x in lights.items()})
    return kept


def load(src, i):
    """A clean frame: a picture for each light, how solid it is, and its distance."""
    with np.load(clean(src, i)) as z:
        return {g: z[g].astype(np.float32) for g in LIGHTS}, z["alpha"].astype(np.float32), z["depth"].astype(np.float32)


# ── Colour ─────────────────────────────────────────────────────────────────────

def linear(hex_):
    c = np.array([int(hex_[i : i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)


def screen(x):
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - 0.055)


bend = lambda x: 1 - np.exp(-x)          # soft highlights, like film
unbend = lambda y: -np.log(1 - np.minimum(y, 0.995))
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


# The hours. `sky` runs from the top (0) to the bottom (1). `glow` is a colour, how strong, where,
# and how wide; `sun` is where a sun stands. `tint` is the colour of each light on the minaret.
LOOKS = {
    "fajr": dict(
        sky=[(0, "#050e24"), (0.34, "#0f2145"), (0.60, "#364270"), (0.80, "#a5757f"), (1, "#e0ab86")],
        glow=("#ffc79b", 0.55, 0.22, 0.98, 0.34, 0.16),
        tint=dict(sky=(0.17, 0.22, 0.36), key=(0.11, 0.16, 0.31), rim=(0.62, 0.40, 0.36), lamp=(1.5,) * 3, wash=(1.15, 1.10, 1.02)),
        haze="#8f6a76", stars=0.35),
    "dhuhr": dict(
        sky=[(0, "#031d19"), (0.34, "#06423a"), (0.62, "#1a7565"), (0.86, "#70b99d"), (1, "#a9d8b9")],
        glow=("#d8f0d4", 0.30, 0.62, 1.0, 0.44, 0.16),
        tint=dict(sky=(0.30, 0.37, 0.35), key=(0.86, 0.83, 0.74), rim=(0.42, 0.43, 0.36), lamp=(0.9,) * 3, wash=(0.0,) * 3),
        haze="#6fb79c"),
    "asr": dict(
        sky=[(0, "#0b1b18"), (0.34, "#1f3227"), (0.60, "#5d5c33"), (0.82, "#bb8a42"), (1, "#e2b468")],
        glow=("#ffcf7c", 0.62, 0.78, 0.65, 0.17, 0.17), sun=(0.775, 0.61, 0.034, "#fff0c4"),
        tint=dict(sky=(0.26, 0.26, 0.21), key=(0.30, 0.24, 0.15), rim=(1.05, 0.72, 0.36), lamp=(1.0,) * 3, wash=(0.12,) * 3),
        haze="#b0854a"),
    "maghrib": dict(
        sky=[(0, "#0f0a1e"), (0.34, "#2a1433"), (0.60, "#6b2440"), (0.80, "#c0533a"), (1, "#ee9850")],
        glow=("#ffa04e", 0.72, 0.74, 0.85, 0.19, 0.14), sun=(0.705, 0.852, 0.044, "#ffe0a0"),
        tint=dict(sky=(0.21, 0.15, 0.21), key=(0.17, 0.10, 0.16), rim=(1.15, 0.47, 0.21), lamp=(1.5,) * 3, wash=(0.80, 0.72, 0.66)),
        haze="#a14f3c", stars=0.08),
    "isha": dict(
        sky=[(0, "#030811"), (0.40, "#061424"), (0.72, "#0b2c37"), (1, "#184c4a")],
        glow=("#2c7a6c", 0.55, 0.50, 1.04, 0.50, 0.17),
        tint=dict(sky=(0.055, 0.085, 0.13), key=(0.07, 0.11, 0.19), rim=(0.12, 0.23, 0.29), lamp=(1.7,) * 3, wash=(1.75, 1.62, 1.45)),
        haze="#10383d", stars=1.0),
}
RING_COLOR = np.array([1.0, 0.70, 0.33], np.float32)
RING_HEIGHT, RING_START, RING_END, RINGS = 12.9, 1.5, 11.5, 4


class Stage:
    """Everything about the view that stays the same from frame to frame."""

    def __init__(self, src):
        cam = json.load(open(os.path.join(src, "camera.json")))
        n = self.n = cam["res"]
        self.frames = cam["frames"]
        m = np.array(cam["matrix"], np.float32)
        t = math.tan(cam["angle"] / 2)
        ax = (2 * (np.arange(n, dtype=np.float32) + 0.5) / n - 1) * t
        x, y = np.meshgrid(ax, -ax)
        self.way = np.stack([x, y, -np.ones_like(x)], -1) @ m[:3, :3].T  # one unit deep per step
        self.eye = m[:3, 3]
        self.u, self.v = np.meshgrid((np.arange(n) + 0.5) / n, (np.arange(n) + 0.5) / n)
        far = np.where(self.way[..., 2] > 1e-3, (RING_HEIGHT - self.eye[2]) / np.maximum(self.way[..., 2], 1e-3), 1e6)
        px, py = self.eye[0] + self.way[..., 0] * far, self.eye[1] + self.way[..., 1] * far
        self.rho = np.minimum(np.hypot(px, py), 400)
        self.behind = py > 0
        gy, gx = np.gradient(self.rho)
        self.step = np.hypot(gx, gy)  # how much of the plane one pixel covers
        rnd = np.random.default_rng(11)
        self.grain = (rnd.random((n, n, 1)) + rnd.random((n, n, 1)) - 1).astype(np.float32)
        self.star = [s for s in ((rnd.random() * n, rnd.random() ** 1.25 * n * 0.78, rnd.random() ** 4, rnd.random() * math.tau, rnd.integers(1, 4)) for _ in range(260)) if abs(s[0] / n - 0.5) > 0.105]

    def gradient(self, stops):
        """Colours from top to bottom, with the corners between them rounded off."""
        n = self.n
        at = (np.arange(-n // 4, n + n // 4) + 0.5) / n
        line = np.stack([np.interp(at, [s[0] for s in stops], [s[1][c] for s in stops]) for c in range(3)], -1)
        k = np.exp(-0.5 * (np.arange(-n // 4, n // 4 + 1) / (0.085 * n)) ** 2); k /= k.sum()
        line = np.stack([np.convolve(line[:, c], k, "valid") for c in range(3)], -1)
        return np.repeat(line[:n, None], n, 1).astype(np.float32)

    def rings(self, when):
        """Brightness of the rings at a moment from 0 to 1."""
        out = np.zeros_like(self.rho)
        for k in range(RINGS):
            age = (when + k / RINGS) % 1
            r = RING_START + (RING_END - RING_START) * age
            strength = smooth(0, 0.07, age) * (1 - age) ** 1.35
            d = self.rho - r
            w = 0.030 + 0.0035 * r
            wide = np.sqrt(w * w + (0.75 * self.step) ** 2)
            core = np.exp(-0.5 * (d / wide) ** 2) * (w / wide) ** 0.55
            halo = np.exp(-np.abs(d) / (0.16 + self.step)) * 0.16
            wake = np.where(d < 0, np.exp(np.minimum(d, 0) / 1.15), 0) * 0.055
            out += strength * (core + halo + wake)
        return out

    def stars(self, amount, when):
        n = self.n
        out = np.zeros((n, n), np.float32)
        for x, y, b, ph, turns in self.star[: int(len(self.star) * min(1, amount * 1.2))]:
            s = 0.55 + 0.75 * b
            tw = 0.78 + 0.22 * math.sin(math.tau * when * turns + ph)
            x0, y0 = int(x), int(y)
            xs, ys = slice(max(0, x0 - 4), x0 + 5), slice(max(0, y0 - 4), y0 + 5)
            gx, gy = np.arange(n)[xs] - x, np.arange(n)[ys] - y
            out[ys, xs] += (0.10 + 0.9 * b) * tw * np.exp(-0.5 * (gx[None] ** 2 + gy[:, None] ** 2) / (s * s))
        return out * amount


def shrink(x, k):
    n = x.shape[0] // k
    return x[: n * k, : n * k].reshape(n, k, n, k, -1).mean((1, 3))


def blur(x, sigma):
    r = int(sigma * 3) + 1
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2); k /= k.sum()
    x = np.pad(x, ((r, r), (r, r), (0, 0)), "edge")
    x = np.stack([np.apply_along_axis(lambda a: np.convolve(a, k, "valid"), 0, x[..., c]) for c in range(x.shape[2])], -1)
    return np.stack([np.apply_along_axis(lambda a: np.convolve(a, k, "valid"), 1, x[..., c]) for c in range(x.shape[2])], -1).astype(np.float32)


def grow(x, n):
    k = n / x.shape[0]
    at = np.clip((np.arange(n) + 0.5) / k - 0.5, 0, x.shape[0] - 1.001)
    i = at.astype(int); f = (at - i).astype(np.float32)
    x = x[i] * (1 - f)[:, None, None] + x[i + 1] * f[:, None, None]
    return x[:, i] * (1 - f)[None, :, None] + x[:, i + 1] * f[None, :, None]


def picture(stage, look, frame, when):
    """One finished picture, 8 bits a colour."""
    lights, alpha, depth = frame
    L = LOOKS[look]
    a = alpha[..., None]
    v = stage.v
    stops = L["sky"]
    sky = stage.gradient([(at, unbend(linear(color))) for at, color in stops])
    color, power, gu, gv, su, sv = L["glow"]
    sky = sky + unbend(linear(color) * power) * np.exp(-0.5 * (((stage.u - gu) / su) ** 2 + ((v - gv) / sv) ** 2))[..., None]
    if "sun" in L:
        su, sv, size, color = L["sun"]
        away = np.hypot(stage.u - su, v - sv)
        disc = 1 - smooth(size - 0.0012, size + 0.0012, away)
        sky = sky * (1 - disc[..., None]) + unbend(linear(color) * 0.97) * disc[..., None]
        sky = sky + unbend(linear(color) * 0.5) * (np.exp(-np.maximum(away - size, 0) / 0.045) * (1 - disc))[..., None]
    if L.get("stars"):
        sky = sky + (stage.stars(L["stars"], when) * (1 - smooth(0.45, 0.8, v)))[..., None] * np.array([0.85, 0.93, 1.0]) * 1.5

    # The lamp answers each ring as it leaves
    beat = (when * RINGS) % 1
    pulse = 1 + 0.30 * smooth(0, 0.16, beat) * (1 - smooth(0.16, 0.9, beat))
    solid = sum(lights[g] * np.array(L["tint"][g], np.float32) * (pulse if g == "lamp" else 1) for g in LIGHTS)

    # The roof sinks into the haze of the horizon; what is further away sinks deeper
    far = np.where(depth > 1e4, 60, depth)
    height = stage.eye[2] + stage.way[..., 2] * far
    fog = (1 - smooth(-0.5, 6.4, height)) * 0.72 + smooth(30, 38, far) * 0.30 * (1 - smooth(5, 9, height))
    fog = np.clip(fog, 0, 0.94)[..., None]
    solid = solid * (1 - fog) + unbend(linear(L["haze"])) * 0.62 * a * fog
    img = solid + sky * (1 - a)

    ring = stage.rings(when) * np.where(stage.behind, 1 - alpha, 1)
    ring = ring[..., None] * RING_COLOR * 1.15
    img = img + ring

    # A soft glow around lamps and rings, in their own colour however bright they are
    lamp = np.maximum(lights["lamp"] * L["tint"]["lamp"][0] * pulse * 0.45 - 0.22, 0)
    lamp = lamp * np.minimum(1, 1.7 / np.maximum(lamp.max(-1, keepdims=True), 1e-6)) * np.array([1.0, 0.74, 0.40], np.float32)
    bright = shrink(lamp + ring * 0.9, 4)
    q = stage.n / 1080
    img = img + grow(blur(bright, 3.2 * q), stage.n) * 0.30 + grow(blur(bright, 14 * q), stage.n) * 0.34
    out = screen(bend(np.maximum(img, 0)))
    return (np.clip(out + stage.grain * (1.1 / 255), 0, 1) * 255 + 0.5).astype(np.uint8)


def save(path, img, quality="webp:90"):
    spec = oiio.ImageSpec(img.shape[1], img.shape[0], 3, "uint8")
    if path.endswith("webp"):
        spec["Compression"] = quality
    o = oiio.ImageOutput.create(path)
    o.open(path, spec); o.write_image(np.ascontiguousarray(img)); o.close()


def mix(job, stages={}):
    """One frame in the colours of several prayers, as plain pixels. Runs in a helper process."""
    src, out, looks, i = job
    stage = stages.get(src) or stages.setdefault(src, Stage(src))
    frame = load(src, i)
    for look in looks:
        picture(stage, look, frame, i / stage.frames).tofile(os.path.join(out, look, f"{i:04d}.rgb"))
    return i


def encode(stage, out, look, fps, crf):
    """
    H.264 that a simple TV box can play: no larger than 1088 lines, level 4.0, 8 bits, without
    sound, and with its index at the front so that it starts at once. Dark skies get more of the
    space (aq-mode 3), or they show stripes. Only the first picture stands on its own, because
    another one in the middle can be seen as a flicker.
    """
    n, path = stage.n, os.path.join(out, f"adhan-{look}.mp4")
    run = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{n}x{n}", "-r", str(fps), "-i", "-",
         "-vf", "scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p,"
                "setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709",
         "-c:v", "libx264", "-profile:v", "high", "-level", "4.0", "-preset", "veryslow", "-crf", str(crf),
         "-x264-params", f"aq-mode=3:keyint={stage.frames}:min-keyint={stage.frames}:scenecut=0:ref=4",
         "-an", "-movflags", "+faststart", path],
        stdin=subprocess.PIPE)
    for i in range(stage.frames):
        with open(os.path.join(out, look, f"{i:04d}.rgb"), "rb") as f:
            run.stdin.write(f.read())
    run.stdin.close()
    if run.wait():
        raise SystemExit(f"FFmpeg could not make {path}")
    first = np.fromfile(os.path.join(out, look, "0000.rgb"), np.uint8).reshape(n, n, 3)
    save(os.path.join(out, f"adhan-{look}.webp"), first, "webp:88")
    shutil.rmtree(os.path.join(out, look))
    print(look, os.path.getsize(path) // 1024, "KB", flush=True)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("frames")
    ap.add_argument("what", choices=("stills", "films"))
    ap.add_argument("out")
    ap.add_argument("--frame", type=int, default=0)
    ap.add_argument("--looks", default=",".join(LOOKS))
    ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--crf", type=float, default=18)
    ap.add_argument("--helpers", type=int, default=3)
    args = ap.parse_args()
    stage = Stage(args.frames)
    looks = args.looks.split(",")
    if args.what == "stills":
        os.makedirs(args.out, exist_ok=True)
        frame = load(args.frames, args.frame)
        for look in looks:
            save(os.path.join(args.out, f"{look}.png"), picture(stage, look, frame, args.frame / stage.frames))
    else:
        for look in looks:
            os.makedirs(os.path.join(args.out, look), exist_ok=True)
        for i in range(stage.frames):  # not in the helpers, which would fight over the graphics card
            clean(args.frames, i)
            print("clean", i, flush=True)
        with Pool(args.helpers) as pool:
            for i in pool.imap_unordered(mix, [(args.frames, args.out, looks, i) for i in range(stage.frames)]):
                print("mixed", i, flush=True)
        for look in looks:
            encode(stage, args.out, look, args.fps, args.crf)
