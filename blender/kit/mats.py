# Materials for the Blender Shorts: a vivid, near-realistic world (pbr, paint) and cel-shaded cast (toon, flat, hull).
import os
import bpy

ASSETS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets")
_cache = {}


def rgb(c):
    """'#e0453a' or (r, g, b) in sRGB 0-1 → linear RGBA."""
    if isinstance(c, str):
        c = c.lstrip("#")
        c = tuple(int(c[i:i + 2], 16) / 255 for i in (0, 2, 4))
    lin = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c[:3]]
    return (*lin, 1.0)


def _new(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    return m, nt, out


def _once(key, make):
    m = _cache.get(key)
    if m is None or m.name not in bpy.data.materials:
        m = _cache[key] = make()
    return m


def paint(color, rough=0.5, metal=0.0, grain=0.04, name=None):
    """Solid painted surface (walls, cars, furniture): Principled with a faint noise so it never looks CG-flat."""
    def make():
        m, nt, out = _new(name or f"paint{color}")
        p = nt.nodes.new("ShaderNodeBsdfPrincipled")
        p.inputs["Roughness"].default_value = rough
        p.inputs["Metallic"].default_value = metal
        base = nt.nodes.new("ShaderNodeRGB")
        base.outputs[0].default_value = rgb(color)
        if grain:
            n = nt.nodes.new("ShaderNodeTexNoise")
            n.inputs["Scale"].default_value = 18
            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.blend_type = "MULTIPLY"
            mix.inputs[0].default_value = grain * 4
            nt.links.new(base.outputs[0], mix.inputs[6])
            nt.links.new(n.outputs["Fac"], mix.inputs[7])
            nt.links.new(mix.outputs[2], p.inputs["Base Color"])
        else:
            nt.links.new(base.outputs[0], p.inputs["Base Color"])
        nt.links.new(p.outputs[0], out.inputs[0])
        return m
    return _once(("paint", color, rough, metal, grain), make)


def pbr(kind, scale=1.0, tint=None, wet=False, name=None):
    """A Poly Haven texture set from blender/assets/tex/<kind>/ (asphalt, ground, dirt, pavement, brick, plaster,
    wood_floor), box-projected in object space so any box or plane takes it. `scale`: texture repeats per metre.
    `wet`: roughness and colour follow the scene's "wet" value (the storm preset raises it)."""
    def make():
        d = os.path.join(ASSETS, "tex", kind)
        m, nt, out = _new(name or f"pbr_{kind}")
        p = nt.nodes.new("ShaderNodeBsdfPrincipled")
        tc = nt.nodes.new("ShaderNodeTexCoord")
        mp = nt.nodes.new("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = (scale, scale, scale)
        nt.links.new(tc.outputs["Object"], mp.inputs[0])

        def tex(f, color):
            t = nt.nodes.new("ShaderNodeTexImage")
            t.image = bpy.data.images.load(os.path.join(d, f), check_existing=True)
            t.image.colorspace_settings.name = "sRGB" if color else "Non-Color"
            t.projection = "BOX"
            t.projection_blend = 0.3
            nt.links.new(mp.outputs[0], t.inputs[0])
            return t

        diff, rgh, nor = tex("diff.jpg", True), tex("rough.jpg", False), tex("nor.jpg", False)
        col = diff.outputs[0]
        if tint:
            mx = nt.nodes.new("ShaderNodeMix")
            mx.data_type = "RGBA"
            mx.blend_type = "MULTIPLY"
            mx.inputs[0].default_value = 1
            mx.inputs[7].default_value = rgb(tint)
            nt.links.new(col, mx.inputs[6])
            col = mx.outputs[2]
        r = rgh.outputs[0]
        if wet:
            w = nt.nodes.new("ShaderNodeAttribute")
            w.attribute_type = "VIEW_LAYER"
            w.attribute_name = "wet"
            dark = nt.nodes.new("ShaderNodeMix")
            dark.data_type = "RGBA"
            dark.blend_type = "MULTIPLY"
            dark.inputs[7].default_value = (0.45, 0.45, 0.5, 1)
            nt.links.new(w.outputs["Fac"], dark.inputs[0])
            nt.links.new(col, dark.inputs[6])
            col = dark.outputs[2]
            rm = nt.nodes.new("ShaderNodeMix")
            rm.data_type = "FLOAT"
            rm.inputs[3].default_value = 0.06
            nt.links.new(w.outputs["Fac"], rm.inputs[0])
            nt.links.new(r, rm.inputs[2])
            r = rm.outputs[0]
        nt.links.new(col, p.inputs["Base Color"])
        nt.links.new(r, p.inputs["Roughness"])
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = 0.8
        nt.links.new(nor.outputs[0], nm.inputs["Color"])
        nt.links.new(nm.outputs[0], p.inputs["Normal"])
        nt.links.new(p.outputs[0], out.inputs[0])
        return m
    return _once(("pbr", kind, scale, tint, wet), make)


def toon(color, shade=0.62, hi=1.12, name=None, rough=0.5, sss=0.0):
    """The cast's shading: a real lit surface (it takes the sun, casts and receives shadows, catches highlights) plus
    a little of its own colour glowing back, so it stays vivid in the shade and never goes muddy. `hi` > 1.2 makes it
    glossy (hats' visors, buckles, badges)."""
    def make():
        m, nt, out = _new(name or f"toon{color}{hi}")
        p = nt.nodes.new("ShaderNodeBsdfPrincipled")
        p.inputs["Base Color"].default_value = rgb(color)
        glossy = hi >= 1.2
        p.inputs["Roughness"].default_value = 0.22 if glossy else rough
        p.inputs["Specular IOR Level"].default_value = 0.6 if glossy else 0.35
        if sss:
            p.inputs["Subsurface Weight"].default_value = sss
            p.inputs["Subsurface Radius"].default_value = (0.08, 0.05, 0.04)
            p.inputs["Subsurface Scale"].default_value = 0.05
        em = nt.nodes.new("ShaderNodeEmission")
        em.inputs[0].default_value = rgb(color)
        em.inputs[1].default_value = 0.12
        add = nt.nodes.new("ShaderNodeAddShader")
        nt.links.new(p.outputs[0], add.inputs[0])
        nt.links.new(em.outputs[0], add.inputs[1])
        nt.links.new(add.outputs[0], out.inputs[0])
        return m
    return _once(("toon", color, hi, rough, sss), make)


def flat(color, strength=1.0, name=None):
    """Unlit flat colour: face stickers, effect stickers, signs that must read."""
    def make():
        m, nt, out = _new(name or f"flat{color}")
        em = nt.nodes.new("ShaderNodeEmission")
        em.inputs[0].default_value = rgb(color)
        em.inputs[1].default_value = strength
        nt.links.new(em.outputs[0], out.inputs[0])
        return m
    return _once(("flat", color, strength), make)


def glow(color, strength=6.0):
    """A light source you can see (lamps, screens, neon): blooms in the grade."""
    return flat(color, strength, name=f"glow{color}")


def glass(tint="#dfeff5", rough=0.02):
    def make():
        m, nt, out = _new(f"glass{tint}")
        p = nt.nodes.new("ShaderNodeBsdfPrincipled")
        p.inputs["Base Color"].default_value = rgb(tint)
        p.inputs["Roughness"].default_value = rough
        p.inputs["Transmission Weight"].default_value = 1
        p.inputs["IOR"].default_value = 1.45
        nt.links.new(p.outputs[0], out.inputs[0])
        m.surface_render_method = "BLENDED"
        return m
    return _once(("glass", tint, rough), make)


def hull():
    """The cast's black outline: the shell from outline() has flipped normals, so its near side faces away from the
    camera and is culled; only its far side shows, as a rim around the silhouette."""
    def make():
        m, nt, out = _new("hull")
        em = nt.nodes.new("ShaderNodeEmission")
        em.inputs[0].default_value = (0.008, 0.008, 0.01, 1)
        nt.links.new(em.outputs[0], out.inputs[0])
        m.use_backface_culling = True
        m.use_backface_culling_shadow = True
        return m
    return _once(("hull",), make)


def outline(ob, width=0.012):
    """Adds the black outline shell to an object (cast, effect stickers)."""
    if ob.type not in {"MESH", "CURVE", "FONT"}:
        return
    if hull().name not in [s.material.name for s in ob.material_slots if s.material]:
        ob.data.materials.append(hull())
    s = ob.modifiers.new("outline", "SOLIDIFY")
    s.thickness = width
    s.offset = 1
    s.use_flip_normals = True
    s.use_rim = False
    # Indices past the last slot clamp to it, so every face's shell takes the hull whatever its own material.
    s.material_offset = 100
    s.material_offset_rim = 100
