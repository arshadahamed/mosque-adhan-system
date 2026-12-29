"""
The hanging lantern and the crescent on the Tharaweeh screens, in the gold and emerald of the
minaret. Both are stills on nothing; the page adds their glow and lets the lanterns sway.

    blender -b --factory-startup -P ramadan.py -- --out FOLDER [--only lantern]

Save them as WebP pictures, ramadan-lantern.webp and ramadan-crescent.webp, in
apps/web/public/scenes, and raise VERSION in apps/web/src/lib/ramadan-scene.ts.
"""
import argparse
import math
import os
import sys

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

ap = argparse.ArgumentParser()
ap.add_argument("--out", required=True)
ap.add_argument("--scale", type=float, default=1)
ap.add_argument("--samples", type=int, default=256)
ap.add_argument("--only", choices=("lantern", "crescent"))
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1 :])
args.out = os.path.abspath(args.out)


def lit_glass(name, low, high, top, bottom, strength):
    """Glass with a flame behind it: palest near the flame, deeper towards the ends."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    split = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(nt.nodes.new("ShaderNodeNewGeometry").outputs["Position"], split.inputs[0])
    height = nt.nodes.new("ShaderNodeMapRange")
    height.inputs["From Min"].default_value, height.inputs["From Max"].default_value = bottom, top
    nt.links.new(split.outputs["Z"], height.inputs["Value"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    nt.links.new(height.outputs[0], ramp.inputs["Fac"])
    stops = ramp.color_ramp.elements
    stops[0].position, stops[0].color = 0, (*low, 1)
    stops[1].position, stops[1].color = 1, (*low, 1)
    flame = stops.new(0.4)
    flame.color = (*high, 1)
    # It is round, and darker where it turns away
    facing = nt.nodes.new("ShaderNodeLayerWeight")
    facing.inputs["Blend"].default_value = 0.45
    power = nt.nodes.new("ShaderNodeMapRange")
    power.inputs["To Min"].default_value, power.inputs["To Max"].default_value = strength, strength * 0.25
    nt.links.new(facing.outputs["Facing"], power.inputs["Value"])
    e = nt.nodes.new("ShaderNodeEmission")
    nt.links.new(ramp.outputs["Color"], e.inputs["Color"])
    nt.links.new(power.outputs[0], e.inputs["Strength"])
    o = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(e.outputs[0], o.inputs["Surface"])
    return m


# ── The lantern ────────────────────────────────────────────────────────────────

def star(x, y, r):
    """The outline of two squares laid across each other."""
    inner = r * math.cos(math.pi / 4) / math.cos(math.pi / 8)
    return [
        (x + (inner if k % 2 else r) * math.cos(k * math.pi / 8), y + (inner if k % 2 else r) * math.sin(k * math.pi / 8))
        for k in range(16)
    ]


def lantern():
    glass = lit_glass("glass", (0.44, 0.125, 0.012), (1.0, 0.70, 0.27), 1.0, -1.1, 1.8)
    r, low, high = 1.0, -1.05, 0.95
    side = 2 * r * math.sin(HALF)

    # Eight windows with stars and crosses in front of the light
    half = side * 0.375
    window = arch(half, high - low - 0.24 - half * 1.5, half * 1.5, base=0.12)
    around(flat("side", [rect(side, high - low), window], 0.09, 0.012), GOLD, "side", r * FLAT - 0.045, low)
    around(wire("trim", [(x * 1.14, 0.12 + (y - 0.12) * 1.02 - (0.03 if y <= 0.12 else 0)) for x, y in window], 0.017, closed=True), GOLD, "trim", r * FLAT + 0.012, low)
    cell = half * 2
    for k in range(4):
        around(wire(f"star {k}", star(0, 0.12 + cell * (k + 0.5), cell / 2), 0.02, closed=True), GOLD, f"star {k}", r * FLAT - 0.085, low)
    lathe("glass", [(r - 0.21, low + 0.02), (r - 0.21, high - 0.02)], glass, sides=64)
    corners("post", r + 0.005, [(0.062, low), (0.062, low + 0.12), (0.036, low + 0.18), (0.036, high - 0.18), (0.062, high - 0.12), (0.062, high)], GOLD)

    # Above: an eave with a row of leaves, and a dome like those of the minaret
    lathe("eave", [(1.02, 0.93), (1.10, 0.97), (1.10, 1.03), (1.05, 1.06), (1.18, 1.16), (1.24, 1.18), (1.24, 1.25), (1.16, 1.29), (0.4, 1.29)], GOLD, bevel=0.012)
    edge = 1.17
    width = 2 * edge * math.sin(HALF)
    leaf = [(-0.09, 0), (0.09, 0), (0.105, 0.05), (0.075, 0.10), (0.04, 0.13), (0, 0.21), (-0.04, 0.13), (-0.075, 0.10), (-0.105, 0.05)]
    for i in range(4):
        around(flat("leaf", [[(x + (i - 1.5) * width / 4, y) for x, y in leaf]], 0.045, 0.01), GOLD, f"leaf {i}", edge * FLAT, 1.28)
    lathe("drum", [(0.80, 1.28), (0.80, 1.44), (0.86, 1.47), (0.86, 1.53), (0.80, 1.56)], GOLD, sides=64)
    ribbed_dome("dome", [(0.79, 1.54), (0.93, 1.78), (0.98, 2.06), (0.90, 2.40), (0.66, 2.76), (0.37, 3.06), (0.17, 3.28), (0.08, 3.42)], 16, 0.075, DOME)
    lathe("finial", [(0.10, 3.36), (0.13, 3.41), (0.06, 3.47), (0.05, 3.50), (0.14, 3.60), (0.155, 3.67), (0.12, 3.75), (0.035, 3.82), (0.03, 3.90)], GOLD, sides=32)

    # Below: a shallow bowl and a drop
    lathe("foot", [(0.4, -1.29), (1.10, -1.29), (1.17, -1.25), (1.17, -1.19), (1.05, -1.12), (1.05, -1.06), (1.0, -1.03)], GOLD, bevel=0.012)
    ribbed_dome("bowl", [(0.10, -1.98), (0.32, -1.90), (0.62, -1.70), (0.84, -1.46), (0.90, -1.28)], 16, 0.075, DOME)
    lathe("drop", [(0.012, -2.62), (0.06, -2.50), (0.085, -2.40), (0.05, -2.31), (0.035, -2.27), (0.13, -2.17), (0.15, -2.09), (0.11, -2.00), (0.13, -1.95)], GOLD, sides=32)

    # The chain, whose links stand across each other
    def link(z, turn, tall=0.21, wide=0.115, thick=0.032):
        line = []
        for i in range(32):
            a = TAU * i / 32
            line.append((wide * math.cos(a), (tall - wide) * (1 if math.sin(a) > 0 else -1) + wide * math.sin(a)))
        place(wire("link", line, thick, closed=True), GOLD, f"link {z:.2f}", loc=(0, 0, z), rot=(math.pi / 2, 0, turn))

    place(wire("ring", [(0.17 * math.cos(TAU * i / 40), 0.17 * math.sin(TAU * i / 40)) for i in range(40)], 0.036, closed=True), GOLD, "ring", loc=(0, 0, 4.04), rot=(math.pi / 2, 0, 0.35))
    for i in range(19):
        link(4.34 + i * 0.335, math.radians(35 + 90 * (i % 2)))

    # The flame lights the inside of the frame, and the eave from below
    light("POINT", "flame", "", 60, loc=(0, 0, -0.2), size=0.25, color=(1.0, 0.60, 0.26))


# ── The crescent ───────────────────────────────────────────────────────────────

def crescent():
    """Lies on its back, open to the upper left, as the young moon does in the evening."""
    R, r, up = 1.0, 0.80, 0.33
    cut = math.asin((R * R - r * r + up * up) / (2 * up * R))
    a0 = math.atan2(R * math.sin(cut) - up, R * math.cos(cut))
    rows, n, around_it = [], 160, 48
    for i in range(n + 1):
        t = i / n
        a = math.pi - cut + (math.pi + 2 * cut) * t
        b = math.pi - a0 + (math.pi + 2 * a0) * t
        out, inn = Vector((R * math.cos(a), R * math.sin(a))), Vector((r * math.cos(b), up + r * math.sin(b)))
        mid, arm = (out + inn) / 2, (out - inn) / 2
        row = []
        for k in range(around_it):
            s = TAU * k / around_it
            c, d = math.cos(s), math.sin(s)
            # Between a round and a chiselled section, with a soft ridge along the middle
            c, d = (math.copysign(abs(v) ** 1.35, v) for v in (c, d))
            row.append((mid.x + arm.x * c, mid.y + arm.y * c, arm.length * 0.62 * d))
        rows.append(row)
    place(grid_mesh("crescent", rows, smooth=True), GOLD, "crescent", rot=(math.pi / 2, 0, 0), parent=root)
    root.rotation_euler = (0, math.radians(-24), 0)


# ── Light: what gold shows is what it mirrors ──────────────────────────────────

def surroundings(top, bottom, strength):
    world = bpy.data.worlds.new("night")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    bg = next(n for n in nt.nodes if n.type == "BACKGROUND")
    split = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    nt.links.new(nt.nodes.new("ShaderNodeTexCoord").outputs["Generated"], split.inputs[0])
    nt.links.new(split.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    ramp.color_ramp.elements[0].color = (*bottom, 1)
    ramp.color_ramp.elements[1].color = (*top, 1)
    bg.inputs["Strength"].default_value = strength


def camera(centre, height, width, pixels, below=0.0, away=60):
    """`height` and `width` are what fits in the picture, in the units of the scene."""
    cam = bpy.data.cameras.new("camera")
    o = bpy.data.objects.new("camera", cam)
    scene.collection.objects.link(o)
    scene.camera = o
    o.location = (0, -away, centre - below)
    o.rotation_euler = (Vector((0, 0, centre)) - o.location).to_track_quat("-Z", "Y").to_euler()
    cam.sensor_fit = "VERTICAL"
    cam.angle = 2 * math.atan(height / 2 / math.hypot(away, below))
    scene.render.resolution_y = round(pixels * args.scale)
    scene.render.resolution_x = round(pixels * width / height * args.scale)


def render(name):
    use_graphics_card()
    scene.render.engine = "CYCLES"
    c = scene.cycles
    c.device = "GPU"
    c.samples = args.samples
    c.use_denoising = True
    c.denoiser = "OPENIMAGEDENOISE"
    c.max_bounces = 8
    c.sample_clamp_indirect = 6
    r = scene.render
    r.film_transparent = True
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGBA"
    r.image_settings.color_depth = "16"
    # Keeps gold the colour it is, however brightly it shines
    scene.view_settings.view_transform = "Khronos PBR Neutral"
    r.filepath = os.path.join(args.out, f"{name}.png")
    bpy.ops.render.render(write_still=True)


os.makedirs(args.out, exist_ok=True)
for name in ("lantern", "crescent"):
    if args.only not in (None, name):
        continue
    for o in list(scene.collection.objects):
        if o is not root:
            bpy.data.objects.remove(o)
    if name == "lantern":
        lantern()
        surroundings((0.12, 0.32, 0.27), (0.36, 0.21, 0.08), 0.75)
        light("AREA", "left", "", 1300, loc=(-9, -9, 5), aim=(0, 0, 0.6), size=5, color=(1.0, 0.88, 0.66))
        light("AREA", "right", "", 620, loc=(10, -5, 1), aim=(0, 0, 0.6), size=3.5, color=(1.0, 0.80, 0.50))
        light("AREA", "behind", "", 700, loc=(4, 9, 7), aim=(0, 0, 1.5), size=5, color=(0.55, 1.0, 0.86))
        camera(3.75, 13.0, 2.9, 1950, below=7)
    else:
        crescent()
        surroundings((0.55, 0.50, 0.36), (0.34, 0.21, 0.09), 1.1)
        light("AREA", "above", "", 700, loc=(-5, -5, 7), aim=(0, 0, 0), size=3.2, color=(1.0, 0.93, 0.78))
        light("AREA", "front", "", 260, loc=(1.5, -9, 2.5), aim=(0, 0, 0), size=2.4, color=(1.0, 0.90, 0.70))
        light("AREA", "below", "", 240, loc=(6, -4, -4), aim=(0, 0, 0), size=2.4, color=(1.0, 0.78, 0.46))
        camera(0.0, 2.2, 2.2, 560)
    render(name)
