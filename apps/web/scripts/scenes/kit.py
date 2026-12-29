"""
What the 3D scenes of the kiosk share: an empty Blender file, materials and building blocks.
Everything stands in rings of eight around the middle.
"""
import math

import bpy
from mathutils import Vector

TAU = math.tau
SIDES = 8
STEP = TAU / SIDES
HALF = STEP / 2
FLAT = math.cos(HALF)  # from the middle to a side, for a corner at 1

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
root = bpy.data.objects.new("turning", None)
scene.collection.objects.link(root)


# ── Materials ──────────────────────────────────────────────────────────────────

def same_on_every_side(nt):
    """Positions folded into half a side, so that a pattern repeats around the middle."""
    def math_node(kind, a, b=None):
        n = nt.nodes.new("ShaderNodeMath")
        n.operation = kind
        for socket, value in zip(n.inputs, (a, b)):
            if isinstance(value, (int, float)):
                socket.default_value = value
            elif value is not None:
                nt.links.new(value, socket)
        return n.outputs[0]

    split = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(nt.nodes.new("ShaderNodeTexCoord").outputs["Object"], split.inputs[0])
    x, y, z = split.outputs
    angle = math_node("PINGPONG", math_node("ARCTAN2", y, x), HALF)
    out = math_node("SQRT", math_node("ADD", math_node("MULTIPLY", x, x), math_node("MULTIPLY", y, y)))
    join = nt.nodes.new("ShaderNodeCombineXYZ")
    nt.links.new(math_node("MULTIPLY", out, math_node("COSINE", angle)), join.inputs[0])
    nt.links.new(math_node("MULTIPLY", out, math_node("SINE", angle)), join.inputs[1])
    nt.links.new(z, join.inputs[2])
    return join.outputs[0]


def material(name, color, rough, metal=0.0, coat=0.0, bump=0.0, bump_scale=9.0, vary=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if coat:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = 0.12
    if bump or vary:
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = bump_scale
        noise.inputs["Detail"].default_value = 5
        nt.links.new(same_on_every_side(nt), noise.inputs["Vector"])
        fac = noise.outputs[0]
        if bump:
            b = nt.nodes.new("ShaderNodeBump")
            b.inputs["Strength"].default_value = bump
            b.inputs["Distance"].default_value = 0.02
            nt.links.new(fac, b.inputs["Height"])
            nt.links.new(b.outputs["Normal"], bsdf.inputs["Normal"])
        if vary:
            ramp = nt.nodes.new("ShaderNodeValToRGB")
            lo = [c * (1 - vary) for c in color]
            hi = [min(1, c * (1 + vary * 0.6)) for c in color]
            ramp.color_ramp.elements[0].position = 0.3
            ramp.color_ramp.elements[1].position = 0.7
            ramp.color_ramp.elements[0].color = (*lo, 1)
            ramp.color_ramp.elements[1].color = (*hi, 1)
            nt.links.new(fac, ramp.inputs["Fac"])
            nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    return m


def glow(name, color, strength):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    e = nt.nodes.new("ShaderNodeEmission")
    e.inputs["Color"].default_value = (*color, 1)
    e.inputs["Strength"].default_value = strength
    o = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(e.outputs[0], o.inputs["Surface"])
    return m


DOME = material("emerald dome", (0.004, 0.105, 0.066), 0.28, coat=0.6, vary=0.25, bump_scale=3)
GOLD = material("gold", (1.0, 0.70, 0.27), 0.2, metal=1.0)


# ── Building blocks ────────────────────────────────────────────────────────────

def place(data, mat, name, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), parent=root, group=None):
    if mat and not data.materials:
        data.materials.append(mat)
    o = bpy.data.objects.new(name, data)
    o.location, o.rotation_euler, o.scale = loc, rot, scale
    o.parent = parent
    if group:
        o.lightgroup = group
    scene.collection.objects.link(o)
    return o


def grid_mesh(name, rows, closed=True, smooth=False, caps=True):
    """A skin over rows of points; each row is one height."""
    n = len(rows[0])
    verts = [p for row in rows for p in row]
    faces = []
    for r in range(len(rows) - 1):
        for i in range(n if closed else n - 1):
            j = (i + 1) % n
            faces.append((r * n + i, r * n + j, (r + 1) * n + j, (r + 1) * n + i))
    if caps and closed:
        faces.append(tuple(reversed(range(n))))
        faces.append(tuple((len(rows) - 1) * n + i for i in range(n)))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.validate()
    if smooth:
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.update()
    return me


def lathe(name, profile, mat, sides=SIDES, smooth=None, bevel=0.0, **kw):
    """Turns a profile of (radius, height) around the middle. Eight sides give an octagon."""
    turn = HALF if sides == SIDES else 0
    rows = [
        [(r * math.cos(turn + TAU * i / sides), r * math.sin(turn + TAU * i / sides), z) for i in range(sides)]
        for r, z in profile
    ]
    me = grid_mesh(name, rows, smooth=sides > 12 if smooth is None else smooth)
    o = place(me, mat, name, **kw)
    if bevel:
        b = o.modifiers.new("edges", "BEVEL")
        b.width, b.segments, b.limit_method = bevel, 2, "ANGLE"
        b.angle_limit = math.radians(25)
    return o


def arch(half, spring, rise, n=14, x0=0.0, base=0.0):
    """The outline of a pointed arch, from its lower left corner around to its lower right."""
    rad = (half * half + rise * rise) / (2 * half)
    top = math.asin(min(1, rise / rad))
    left = [(x0 - half + rad - rad * math.cos(top * i / n), spring + rad * math.sin(top * i / n)) for i in range(n + 1)]
    right = [(2 * x0 - x, y) for x, y in reversed(left[:-1])]
    return [(x0 - half, base), *left, *right, (x0 + half, base)]


def flat(name, outlines, thick, bevel=0.012):
    """A slab with the first outline as its edge and the others as openings."""
    c = bpy.data.curves.new(name, "CURVE")
    c.dimensions, c.fill_mode = "2D", "BOTH"
    c.extrude, c.bevel_depth, c.bevel_resolution = thick / 2 - bevel, bevel, 1
    c.offset = -bevel
    for line in outlines:
        s = c.splines.new("POLY")
        s.points.add(len(line) - 1)
        for p, (x, y) in zip(s.points, line):
            p.co = (x, y, 0, 1)
        s.use_cyclic_u = True
    return c


def wire(name, line, thick, closed=False):
    c = bpy.data.curves.new(name, "CURVE")
    c.dimensions, c.bevel_depth, c.bevel_resolution = "3D", thick, 2
    s = c.splines.new("POLY")
    s.points.add(len(line) - 1)
    for p, (x, y) in zip(s.points, line):
        p.co = (x, y, 0, 1)
    s.use_cyclic_u = closed
    return c


def around(data, mat, name, out, z, parent=root, group=None, centre=(0, 0), sides=SIDES, turn=0.0):
    """One copy on every side, standing up and facing outwards."""
    for k in range(sides):
        a = turn + TAU * k / sides
        place(
            data, mat, f"{name} {k}",
            loc=(centre[0] + out * math.cos(a), centre[1] + out * math.sin(a), z),
            rot=(math.pi / 2, 0, a + math.pi / 2), parent=parent, group=group,
        )


def rect(w, h, y=0.0):
    return [(-w / 2, y), (w / 2, y), (w / 2, y + h), (-w / 2, y + h)]


def lattice(name, w, h, step, bar):
    """Crossing bars, the plain cousin of a mashrabiya screen."""
    verts, faces = [], []

    def add(x0, y0, x1, y1):
        dx, dy = x1 - x0, y1 - y0
        ln = math.hypot(dx, dy)
        nx, ny = -dy / ln * bar / 2, dx / ln * bar / 2
        b = len(verts)
        for z in (-bar / 2, bar / 2):
            verts.extend([(x0 - nx, y0 - ny, z), (x1 - nx, y1 - ny, z), (x1 + nx, y1 + ny, z), (x0 + nx, y0 + ny, z)])
        faces.extend([(b + 4, b + 5, b + 6, b + 7), (b, b + 3, b + 2, b + 1), (b, b + 1, b + 5, b + 4), (b + 2, b + 3, b + 7, b + 6)])

    left, right = -w / 2, w / 2
    for i in range(-int((w + 2 * h) / step), int((w + 2 * h) / step)):
        x = i * step
        for sign in (1, -1):  # y = sign * (x - start), cut off at the sides of the panel
            a, b = sorted((x, x + sign * h))
            a, b = max(a, left), min(b, right)
            if b - a > bar:
                add(a, sign * (a - x), b, sign * (b - x))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    return me


def corners(name, r_out, profile, mat, sides=14):
    """One small turned post on every corner of the octagon."""
    rows = [[(r * math.cos(TAU * i / sides), r * math.sin(TAU * i / sides), z) for i in range(sides)] for r, z in profile]
    me = grid_mesh(name, rows, smooth=True)
    for k in range(SIDES):
        a = HALF + k * STEP
        place(me, mat, f"{name} {k}", loc=(r_out * math.cos(a), r_out * math.sin(a), 0))


def ribbed_dome(name, points, lobes, depth, mat, sides=None, rows=44, **kw):
    """A dome of rounded ribs. `points` give its outline from the drum to the tip."""
    sides = sides or lobes * 12
    pts = [points[0], *points, points[-1]]
    line = []
    for i in range(1, len(pts) - 2):
        p0, p1, p2, p3 = pts[i - 1 : i + 3]
        steps = rows // (len(points) - 1)
        for k in range(steps + (i == len(pts) - 3)):
            t = k / steps
            line.append(tuple(
                0.5 * (2 * p1[d] + (p2[d] - p0[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t * t
                       + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * t ** 3) for d in (0, 1)))
    skin = []
    for r, z in line:
        row = []
        for i in range(sides):
            th = TAU * i / sides
            rib = 1 - depth + depth * abs(math.sin(lobes * th / 2)) ** 0.75
            row.append((r * rib * math.cos(th), r * rib * math.sin(th), z))
        skin.append(row)
    return place(grid_mesh(name, skin, smooth=True), mat, name, **kw)


# ── Light and the graphics card ────────────────────────────────────────────────

def light(kind, name, group, energy, loc=(0, 0, 0), aim=None, size=0.2, color=(1, 1, 1), parent=None, **kw):
    d = bpy.data.lights.new(name, kind)
    d.energy, d.color = energy, color
    if kind == "SUN":
        d.angle = size
    elif kind == "AREA":
        d.size = size
    else:
        d.shadow_soft_size = size
    for key, value in kw.items():
        setattr(d, key, value)
    o = bpy.data.objects.new(name, d)
    o.location = loc
    if aim is not None:
        o.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    o.parent = parent
    o.lightgroup = group
    scene.collection.objects.link(o)
    return o


def use_graphics_card():
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.refresh_devices()
    for d in prefs.devices:
        d.use = d.type == "OPTIX"
