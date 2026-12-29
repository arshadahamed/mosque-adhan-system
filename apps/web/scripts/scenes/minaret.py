"""
The minaret on the adhan screen, built and rendered with Blender 5.3.

Everything stands in rings of eight, so an eighth of a turn looks the same as no turn. The
film turns it by exactly that much, and can then repeat for ever without a visible join.

To change the scene:

1. Render the frames into a folder outside the repository. With an NVIDIA card this takes about
   20 minutes. `--only 0` renders a single frame to try things.

       blender -b --factory-startup -P minaret.py -- --out FRAMES [--only 0,60,120]

2. Mix them into a film and a still for each prayer with grade.py.
3. Put these into apps/web/public/scenes and raise VERSION in apps/web/src/lib/adhan-scene.ts.
"""
import argparse
import json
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
ap.add_argument("--res", type=int, default=1080)
ap.add_argument("--samples", type=int, default=64)
ap.add_argument("--frames", type=int, default=300)
ap.add_argument("--only", default="")
ap.add_argument("--start", type=int, default=0)
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1 :])
args.out = os.path.abspath(args.out)

STONE = material("stone", (0.80, 0.73, 0.61), 0.62, bump=0.35, vary=0.10)
CARVED = material("carved stone", (0.86, 0.80, 0.69), 0.55, bump=0.2, bump_scale=14)
TILE = material("emerald tile", (0.010, 0.150, 0.098), 0.22, coat=0.7, bump=0.15, bump_scale=22, vary=0.35)
LAMP = glow("lamp", (1.0, 0.62, 0.26), 5)
WINDOW = glow("window", (1.0, 0.56, 0.20), 5.5)


def octagon(theta):
    """Distance to the edge of an octagon whose corners are at 1."""
    return FLAT / math.cos(((theta + HALF) % STEP) - HALF)


def muqarnas(name, r0, r1, z0, z1, tiers, cells, mat, fine=16):
    """Tiers of small pointed niches that carry a wider floor on a narrower shaft."""
    rise = 1.35
    rad = (1 + rise * rise) / 2
    n = SIDES * cells * fine
    rows = []
    for t in range(tiers):
        a, b = r0 + (r1 - r0) * t / tiers, r0 + (r1 - r0) * (t + 1) / tiers
        za, zb = z0 + (z1 - z0) * t / tiers, z0 + (z1 - z0) * (t + 1) / tiers
        for j in range(fine + 1):
            v = j / fine
            row = []
            for i in range(n):
                th = TAU * i / n + HALF
                s = ((i / fine + (0.5 if t % 2 else 0)) % 1) * 2 - 1
                edge = math.sqrt(max(0, rad * rad - (abs(s) + rad - 1) ** 2)) / rise
                edge = 0.05 + 0.87 * edge
                r = a + (b - a) * min(1, v / edge) ** 2.4
                r *= octagon(th)
                row.append((r * math.cos(th), r * math.sin(th), za + (zb - za) * v))
            rows.append(row)
    return place(grid_mesh(name, rows, caps=False), mat, name)


# ── The minaret ────────────────────────────────────────────────────────────────

def shaft_section(name, r, z0, z1, opening, spring_from_top, lit=False):
    """Eight sides, each with a tall pointed niche between two corner posts."""
    side = 2 * r * math.sin(HALF)
    out = r * FLAT
    h = z1 - z0
    half = side * opening / 2
    rise = half * 1.45
    spring = h - spring_from_top - rise
    line = arch(half, spring, rise, base=0.34)
    front = flat(f"{name} side", [rect(side, h), line], 0.16)
    around(front, STONE, f"{name} side", out - 0.08, z0)
    lathe(f"{name} core", [(r - 0.24, z0), (r - 0.24, z1)], TILE)
    trim = wire(f"{name} trim", [(x * 1.13, 0.34 + (y - 0.34) * 1.012 + (0.02 if y > 0.35 else 0)) for x, y in line], 0.022)
    around(trim, GOLD, f"{name} trim", out + 0.012, z0)
    net = lattice(f"{name} net", side * 0.8, h - 0.4, 0.27, 0.03)
    around(net, GOLD, f"{name} net", out - 0.19, z0 + 0.2)
    corners(f"{name} post", r + 0.005, [(0.085, z0), (0.085, z0 + 0.16), (0.055, z0 + 0.22), (0.055, z1 - 0.22), (0.085, z1 - 0.16), (0.085, z1)], CARVED)


def band(z, r, h=0.34, gold=True):
    lathe(f"band {z}", [(r, z), (r + 0.10, z + h * 0.18), (r + 0.10, z + h * 0.42), (r + 0.05, z + h * 0.5), (r + 0.05, z + h * 0.62), (r + 0.13, z + h * 0.72), (r + 0.13, z + h), (r, z + h)], CARVED, bevel=0.012)
    if gold:
        lathe(f"line {z}", [(r + 0.062, z + h * 0.49), (r + 0.085, z + h * 0.52), (r + 0.085, z + h * 0.60), (r + 0.062, z + h * 0.63)], GOLD)


shaft_section("lower", 1.52, -2.4, 4.3, 0.66, 0.5)
band(4.3, 1.46, 0.42)
shaft_section("upper", 1.40, 4.72, 8.5, 0.66, 0.42)
band(8.5, 1.36, 0.36)

muqarnas("corbel", 1.40, 2.30, 8.86, 10.42, 3, 3, CARVED)
lathe("floor", [(2.28, 10.40), (2.46, 10.46), (2.46, 10.62), (2.40, 10.68), (0.3, 10.68)], CARVED, bevel=0.015)
lathe("floor line", [(2.468, 10.50), (2.485, 10.51), (2.485, 10.57), (2.468, 10.58)], GOLD)

# The balcony rail
RAIL = 2.30
side = 2 * RAIL * math.sin(HALF)
gap = side * 0.92 / 6
holes = [arch(gap * 0.32, 0.40, gap * 0.45, n=6, x0=(i - 2.5) * gap, base=0.13) for i in range(6)]
around(flat("rail side", [rect(side, 0.74), *holes], 0.07, 0.008), CARVED, "rail side", RAIL * FLAT, 10.68)
lathe("rail top", [(RAIL - 0.07, 11.42), (RAIL + 0.05, 11.42), (RAIL + 0.07, 11.46), (RAIL + 0.05, 11.52), (RAIL - 0.07, 11.52)], CARVED, bevel=0.01)
lathe("rail line", [(RAIL + 0.055, 11.44), (RAIL + 0.08, 11.45), (RAIL + 0.08, 11.49), (RAIL + 0.055, 11.50)], GOLD)
corners("rail post", RAIL, [(0.085, 10.68), (0.085, 11.60), (0.05, 11.63), (0.05, 11.66)], CARVED)
corners("rail ball", RAIL, [(0.03, 11.64), (0.075, 11.69), (0.095, 11.76), (0.075, 11.83), (0.03, 11.89), (0.012, 11.99)], GOLD)

# The open room from which the call goes out
ROOM = 1.34
side = 2 * ROOM * math.sin(HALF)
half = side * 0.345
room_arch = arch(half, 2.36, half * 1.75, base=0.12)
around(flat("room side", [rect(side, 3.62), room_arch], 0.17), STONE, "room side", ROOM * FLAT - 0.085, 10.68)
around(wire("room trim", [(x * 1.15, y * 1.012 + 0.015) for x, y in room_arch], 0.024), GOLD, "room trim", ROOM * FLAT + 0.012, 10.68)
corners("room post", ROOM + 0.02, [(0.11, 10.68), (0.11, 10.86), (0.07, 10.94), (0.066, 12.90), (0.10, 13.01), (0.115, 13.11), (0.07, 13.15), (0.066, 14.30)], CARVED)
corners("room collar", ROOM + 0.02, [(0.072, 12.87), (0.108, 12.91), (0.108, 12.95), (0.072, 12.99)], GOLD)
lathe("room line", [(ROOM + 0.004, 14.02), (ROOM + 0.03, 14.03), (ROOM + 0.03, 14.10), (ROOM + 0.004, 14.11)], GOLD)
lathe("room ceiling", [(ROOM - 0.2, 14.1), (ROOM - 0.2, 14.3)], STONE)

muqarnas("eave corbel", 1.36, 1.78, 14.30, 14.92, 2, 3, CARVED)
lathe("eave", [(1.76, 14.90), (1.90, 14.95), (1.90, 15.07), (1.84, 15.12), (0.3, 15.12)], CARVED, bevel=0.012)
lathe("eave line", [(1.905, 14.98), (1.922, 14.99), (1.922, 15.04), (1.905, 15.05)], GOLD)
EDGE = 1.80
side = 2 * EDGE * math.sin(HALF)
leaf = [(-0.10, 0), (0.10, 0), (0.12, 0.06), (0.085, 0.12), (0.045, 0.155), (0, 0.24), (-0.045, 0.155), (-0.085, 0.12), (-0.12, 0.06)]
for i in range(5):
    x = (i - 2) * side / 5
    one = flat("leaf", [[(px + x, py) for px, py in leaf]], 0.06, 0.01)
    around(one, CARVED, f"leaf {i}", EDGE * FLAT, 15.12)

# The drum and the dome
lathe("drum", [(1.12, 15.12), (1.12, 15.98), (1.20, 16.02), (1.20, 16.12), (1.14, 16.16)], CARVED, sides=64)
lathe("drum line", [(1.205, 16.04), (1.222, 16.05), (1.222, 16.09), (1.205, 16.10)], GOLD, sides=64)
lit = flat("drum window", [arch(0.085, 0.34, 0.15, n=6)], 0.02, 0.002)
around(lit, WINDOW, "drum window", 1.122, 15.36, sides=16, group="lamp")
around(wire("drum trim", arch(0.115, 0.34, 0.19, n=6), 0.014, closed=True), GOLD, "drum trim", 1.126, 15.34, sides=16)
ribbed_dome("dome", [(1.13, 16.14), (1.30, 16.50), (1.36, 16.92), (1.26, 17.45), (0.96, 18.02), (0.56, 18.52), (0.25, 18.88), (0.10, 19.10)], 16, 0.075, DOME)
lathe("finial", [(0.13, 19.02), (0.16, 19.08), (0.08, 19.15), (0.06, 19.20), (0.19, 19.32), (0.22, 19.42), (0.17, 19.53), (0.05, 19.62), (0.045, 19.66), (0.12, 19.74), (0.13, 19.80), (0.09, 19.87), (0.035, 19.93), (0.03, 20.14)], GOLD, sides=32)

# The crescent does not turn with the rest: it always faces the people
R, r, up = 0.56, 0.455, 0.185
cut = math.asin((R * R - r * r + up * up) / (2 * up * R))
outer = [(R * math.cos(a), R * math.sin(a)) for a in [math.pi - cut + (math.pi + 2 * cut) * i / 40 for i in range(41)]]
a0 = math.atan2(R * math.sin(cut) - up, R * math.cos(cut))
inner = [(r * math.cos(a), up + r * math.sin(a)) for a in [a0 - (math.pi + 2 * a0) * i / 40 for i in range(41)]]
place(flat("crescent", [outer + inner[1:-1]], 0.13, 0.03), GOLD, "crescent", loc=(0, 0, 20.66), rot=(math.pi / 2, 0, 0), parent=None)

# The lamp
BULB = [(0.05, 12.30), (0.20, 12.40), (0.27, 12.62), (0.22, 12.86), (0.12, 12.98), (0.16, 13.06), (0.05, 13.12)]
lathe("lamp", BULB, LAMP, sides=32, group="lamp")
for k in range(SIDES):
    place(wire("lamp cage", [(r + 0.012, z) for r, z in BULB], 0.011), GOLD, f"lamp cage {k}", rot=(math.pi / 2, 0, k * STEP))
lathe("lamp belt", [(0.272, 12.59), (0.292, 12.60), (0.292, 12.64), (0.272, 12.65)], GOLD, sides=32)
lathe("lamp foot", [(0.01, 12.12), (0.04, 12.18), (0.02, 12.23), (0.07, 12.29), (0.06, 12.32)], GOLD, sides=16)
lathe("lamp frame", [(0.10, 13.12), (0.13, 13.16), (0.03, 13.26), (0.012, 13.3), (0.012, 14.1)], GOLD, sides=16)


# ── The roof around it: eight small domes ──────────────────────────────────────

small_dome_parts = []


def small_dome(k):
    """The first one is built, the others are copies of it."""
    a = HALF + k * STEP
    e = bpy.data.objects.new(f"small dome {k}", None)
    e.location = (5.35 * math.cos(a), 5.35 * math.sin(a), 0)
    e.rotation_euler = (0, 0, a)
    e.parent = root
    scene.collection.objects.link(e)
    if small_dome_parts:
        for data, loc, rot, group in small_dome_parts:
            place(data, None, "part", loc=loc, rot=rot, parent=e, group=group)
        return
    before = set(scene.collection.objects)
    r = 1.12
    side = 2 * r * math.sin(HALF)
    hole = arch(side * 0.31, 1.15, side * 0.5, base=0.15)
    around(flat("small side", [rect(side, 2.3), hole], 0.12), STONE, "small side", r * FLAT - 0.06, 0.4, parent=e)
    around(wire("small trim", [(x * 1.16, y * 1.015) for x, y in hole], 0.02), GOLD, "small trim", r * FLAT + 0.01, 0.4, parent=e)
    around(lattice("small net", side * 0.8, 2.1, 0.17, 0.026), CARVED, "small net", r * FLAT - 0.12, 0.5, parent=e)
    lathe("small light", [(r - 0.24, 0.4), (r - 0.24, 2.7)], WINDOW, parent=e, group="lamp")
    lathe("small foot", [(r + 0.02, -2.4), (r + 0.10, -2.4), (r + 0.10, 0.34), (r, 0.42)], STONE, parent=e)
    lathe("small eave", [(r - 0.1, 2.68), (r + 0.16, 2.74), (r + 0.20, 2.80), (r + 0.20, 2.92), (r + 0.10, 2.98), (r - 0.05, 3.06)], CARVED, bevel=0.012, parent=e)
    lathe("small line", [(r + 0.205, 2.82), (r + 0.222, 2.83), (r + 0.222, 2.88), (r + 0.205, 2.89)], GOLD, parent=e)
    ribbed_dome("small top", [(1.02, 3.00), (1.16, 3.30), (1.19, 3.62), (1.08, 4.06), (0.80, 4.50), (0.44, 4.86), (0.18, 5.10), (0.07, 5.24)], 16, 0.07, DOME, sides=128, rows=30, parent=e)
    lathe("small finial", [(0.09, 5.18), (0.11, 5.23), (0.05, 5.29), (0.14, 5.40), (0.15, 5.47), (0.10, 5.55), (0.035, 5.62), (0.08, 5.70), (0.08, 5.75), (0.02, 5.82), (0.008, 6.12)], GOLD, sides=24, parent=e)
    for o in scene.collection.objects:
        if o not in before:
            small_dome_parts.append((o.data, tuple(o.location), tuple(o.rotation_euler), o.lightgroup))


for k in range(SIDES):
    small_dome(k)
lathe("roof", [(8.2, -2.6), (8.2, -0.4), (8.35, -0.3), (8.35, 0.0), (0.2, 0.0)], STONE, bevel=0.02)


# ── Light, in groups that are mixed later to make the hour of each prayer ──────

for g in ("sky", "key", "rim", "lamp", "wash"):
    bpy.context.view_layer.lightgroups.add(name=g)


light("SUN", "key", "key", 3.2, loc=(-9, -13, 15), aim=(0, 0, 0), size=0.05)
light("SUN", "rim", "rim", 4.2, loc=(13, 9, 5.5), aim=(0, 0, 0), size=0.09)
light("POINT", "room light", "lamp", 520, loc=(0, 0, 12.75), size=0.26, color=(1.0, 0.62, 0.28), parent=root)
for k in range(SIDES):
    a = k * STEP
    light("SPOT", f"floodlight {k}", "wash", 560, loc=(2.95 * math.cos(a), 2.95 * math.sin(a), 0.25), aim=(1.7 * math.cos(a), 1.7 * math.sin(a), 9.5), size=0.12, color=(1.0, 0.72, 0.40), parent=root, spot_size=math.radians(58), spot_blend=0.9)
    light("SPOT", f"rail light {k}", "wash", 150, loc=(1.95 * math.cos(a), 1.95 * math.sin(a), 10.8), aim=(1.35 * math.cos(a), 1.35 * math.sin(a), 15.5), size=0.06, color=(1.0, 0.70, 0.36), parent=root, spot_size=math.radians(64), spot_blend=0.9)
    light("SPOT", f"dome light {k}", "wash", 95, loc=(1.62 * math.cos(a), 1.62 * math.sin(a), 15.42), aim=(1.0 * math.cos(a), 1.0 * math.sin(a), 18.2), size=0.05, color=(1.0, 0.80, 0.50), parent=root, spot_size=math.radians(76), spot_blend=0.9)

# Gold shows only what it mirrors, so the crescent and the balls below it get a light of their own
only = bpy.data.collections.new("lit from the front")
for o in scene.collection.objects:
    if o.name in ("crescent", "finial"):
        only.objects.link(o)
front = light("AREA", "crescent light", "lamp", 95, loc=(-1.5, -10, 25.6), aim=(0, 0, 20.4), size=5.5, color=(1.0, 0.84, 0.55))
front.light_linking.receiver_collection = only

world = bpy.data.worlds.new("sky")
scene.world = world
world.use_nodes = True
nt = world.node_tree
bg = next(n for n in nt.nodes if n.type == "BACKGROUND")
where = nt.nodes.new("ShaderNodeTexCoord")
split = nt.nodes.new("ShaderNodeSeparateXYZ")
ramp = nt.nodes.new("ShaderNodeValToRGB")
nt.links.new(where.outputs["Generated"], split.inputs[0])
nt.links.new(split.outputs["Z"], ramp.inputs["Fac"])
nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
ramp.color_ramp.elements[0].color = (1.0, 1.0, 1.0, 1)
ramp.color_ramp.elements[1].position = 0.75
ramp.color_ramp.elements[1].color = (0.36, 0.36, 0.36, 1)
bg.inputs["Strength"].default_value = 0.55
world.lightgroup = "sky"

# ── Camera ─────────────────────────────────────────────────────────────────────

cam = bpy.data.cameras.new("camera")
cam_o = bpy.data.objects.new("camera", cam)
scene.collection.objects.link(cam_o)
scene.camera = cam_o
cam_o.location = (0, -31, 6.2)
target = Vector((0, 0, 12.05))
cam_o.rotation_euler = (target - Vector(cam_o.location)).to_track_quat("-Z", "Y").to_euler()
cam.sensor_fit = "HORIZONTAL"
cam.angle = math.radians(34.5)
cam.clip_end = 200

# ── Rendering ──────────────────────────────────────────────────────────────────

use_graphics_card()
scene.render.engine = "CYCLES"
c = scene.cycles
c.device = "GPU"
c.samples = args.samples
c.use_adaptive_sampling = True
c.adaptive_threshold = 0.015
c.max_bounces, c.diffuse_bounces, c.glossy_bounces = 6, 3, 3
c.transmission_bounces = c.volume_bounces = c.transparent_max_bounces = 2
c.sample_clamp_indirect = 4
c.use_denoising = False
c.seed = 7
r = scene.render
r.resolution_x = r.resolution_y = args.res
r.film_transparent = True
r.use_persistent_data = True
r.use_compositing = r.use_sequencer = False
scene.view_settings.view_transform = "Standard"
layer = bpy.context.view_layer
layer.use_pass_z = True
layer.use_pass_normal = True
layer.cycles.denoising_store_passes = True
i = r.image_settings
i.media_type = "MULTI_LAYER_IMAGE"
i.file_format = "OPEN_EXR_MULTILAYER"
i.color_depth, i.exr_codec = "16", "ZIP"

os.makedirs(args.out, exist_ok=True)
bpy.context.view_layer.update()
m = cam_o.matrix_world
json.dump({"matrix": [list(row) for row in m], "angle": cam.angle, "frames": args.frames, "res": args.res}, open(os.path.join(args.out, "camera.json"), "w"))
frames = [int(f) for f in args.only.split(",")] if args.only else range(args.start, args.frames)
print("polygons", sum(len(o.data.polygons) for o in scene.objects if o.type == "MESH"), flush=True)
for f in frames:
    path = os.path.join(args.out, f"{f:04d}.exr")
    if os.path.exists(path) and not args.only:
        continue
    root.rotation_euler = (0, 0, STEP * f / args.frames)
    r.filepath = path
    r.use_file_extension = False
    bpy.ops.render.render(write_still=True)
    print("frame", f, flush=True)
