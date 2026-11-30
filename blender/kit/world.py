# The world: render settings, a painted sky the camera sees (clean blue gradient, soft 3D clouds) lit by a real HDRI
# it doesn't see, a sun, horizon haze, and the light presets the story switches between (day, golden, storm, night).
import math
import os
import random
import bpy
from mathutils import Vector
from . import geo
from .mats import ASSETS, rgb

# Each preset: the visible sky gradient (horizon → zenith), the HDRI that lights the scene and its strength, the sun
# (elevation and azimuth in degrees, colour, strength, softness), haze, cloud tint, and how wet the road is.
PRESETS = {
    "day": dict(horizon="#d6ebf7", mid="#8ec3ee", zenith="#3b7fd6", hdri="day", light=0.5, sun_el=34, sun_az=245, sun="#fff0d6", sun_power=6.0, soft=0.6,
                haze="#dbe9f2", haze_density=0.0016, cloud_top="#ffffff", cloud_bottom="#8fa8c8", wet=0.0, glow=0.35, lamps=0.0),
    "golden": dict(horizon="#ffd9a1", mid="#9fc6e8", zenith="#4a7fcf", hdri="golden", light=0.5, sun_el=14, sun_az=235, sun="#ffc98a", sun_power=4.8, soft=1.0,
                   haze="#ffd7a6", haze_density=0.0026, cloud_top="#fff0dc", cloud_bottom="#c7a7a8", wet=0.0, glow=0.9, lamps=0.35),
    "storm": dict(horizon="#6d7681", mid="#4a5360", zenith="#2b323d", hdri="storm", light=0.35, sun_el=40, sun_az=150, sun="#c9d4e2", sun_power=0.35, soft=8.0,
                  haze="#7d8792", haze_density=0.006, cloud_top="#6b7480", cloud_bottom="#2f3640", wet=1.0, glow=0.0, lamps=1.0, rain=True, sky=0.55),
    # daytime rain: bright overcast, wet road, rain; street lamps off but drivers have their headlights on
    "rain": dict(horizon="#b9c3cc", mid="#97a3b0", zenith="#6f7c8a", hdri="storm", light=0.95, sun_el=45, sun_az=150, sun="#e6ecf2", sun_power=0.9, soft=12.0,
                 haze="#c3ccd4", haze_density=0.004, cloud_top="#d9dee3", cloud_bottom="#8d97a2", wet=1.0, glow=0.0, lamps=0.55, rain=True, sky=1.05),
    "night": dict(horizon="#1d2a44", mid="#111a30", zenith="#070b18", hdri="night", light=0.25, sun_el=28, sun_az=200, sun="#9db4ff", sun_power=0.6, soft=0.8,
                  haze="#26324a", haze_density=0.002, cloud_top="#2b3550", cloud_bottom="#121826", wet=0.3, glow=0.0, lamps=1.0, moon=True, photo=0.3, sky=0.6),
    # cinematic: a big low sun in an orange → pink → violet sky, long warm light, the lamps coming on
    "sunset": dict(horizon="#ff6a1f", mid="#ff7a4a", zenith="#4b3c93", hdri="golden", light=0.45, sun_el=4, sun_az=235, sun="#ff8a3c", sun_power=4.5, soft=1.2,
                   haze="#ff8a4a", haze_density=0.0018, cloud_top="#ffc08a", cloud_bottom="#b0507a", wet=0.25, glow=2.6, lamps=0.7, sun_disc=True, sky=1.25, photo=0.2),
    # cinematic: the deep blue just after sunset, the moon up, every window and street lamp glowing, wet streets
    "blue_hour": dict(horizon="#3f6fd0", mid="#1d48a8", zenith="#061a52", hdri="night", light=0.45, sun_el=24, sun_az=200, sun="#8fb0ff", sun_power=0.7, soft=1.0,
                      haze="#24438a", haze_density=0.0016, cloud_top="#3a5aa0", cloud_bottom="#14244e", wet=0.85, glow=0.0, lamps=1.0, moon=True, photo=0.12, sky=1.15),
}

_w = {}


def setup(res=(1080, 1920), fps=30, samples=16, scale=100, shadow_res=0.25):
    """Render settings for the whole video: EEVEE with raytraced light and soft shadows, 9:16, straight to video."""
    sc = bpy.context.scene
    r = sc.render
    r.engine = "BLENDER_EEVEE"
    r.resolution_x, r.resolution_y = res
    r.resolution_percentage = scale
    r.fps = fps
    r.film_transparent = False
    r.use_motion_blur = True
    r.motion_blur_shutter = 0.35
    e = sc.eevee
    e.taa_render_samples = samples
    e.use_raytracing = True
    e.ray_tracing_method = "SCREEN"
    e.ray_tracing_options.resolution_scale = "1"  # full-res reflections: car paint, glass and wet roads mirror lights
    for attr, v in (("trace_max_roughness", 0.7), ("use_denoise", True)):
        if hasattr(e.ray_tracing_options, attr):
            setattr(e.ray_tracing_options, attr, v)
    # Measured 2026-11-29 on the M4 at 1080x1920 (blender/crashtest.py BENCH): shadow-map resolution was ~80% of the
    # render time. 25% looks the same as 100% in wide shots and close-ups (cap shadow on a face) and takes a frame
    # from ~17 s to 3.3 s; 16 samples cost no more than 8-12 there. Motion blur, reflections, haze, raytracing, shadow
    # rays, grass shadows, bloom quality and the grass wind cost almost nothing, so they stay on. SHADOW_RES overrides.
    e.shadow_resolution_scale = float(os.environ.get("SHADOW_RES", shadow_res))
    e.fast_gi_method = "GLOBAL_ILLUMINATION"
    e.fast_gi_distance = 6
    e.use_shadows = True
    # 1 ray / 6 steps: measured 2026-11-30 on the office (6.5 → 5.3 s a frame), no visible difference at 16 samples
    e.shadow_ray_count = 1
    e.shadow_step_count = 6
    e.use_volumetric_shadows = True
    # Volumes (haze, smoke, steam, dust): a fixed range with most of its detail near the camera. Without it EEVEE
    # spreads its volume grid over the haze box's whole 900 m and a 2 m smoke plume washes out to nothing.
    e.use_volume_custom_range = True
    e.volumetric_start = 0.1
    e.volumetric_end = 900
    e.volumetric_sample_distribution = 0.95
    e.volumetric_samples = 128
    # Memory (measured 2026-11-29 as the real footprint, one place at 1080x1920): 8 px volume cells instead of 4
    # save ~0.6 GB, a 256 MB shadow pool ~0.3 GB, textures capped at 1024 px ~0.2 GB; together 4.7 → 3.6 GB a frame.
    e.volumetric_tile_size = "8"
    e.shadow_pool_size = "256"
    bpy.context.preferences.system.gl_texture_limit = "CLAMP_1024"
    e.use_bokeh_jittered = True
    sc["wet"] = 0.0
    sc["lamps"] = 0.0  # 0 = lamps off (day) … 1 = on (night, storm): street lamps, headlights, lit windows
    _sky()
    _sun()
    return sc


def _sky():
    """World shader: the camera sees the painted gradient (plus a glow round the sun); everything else is lit by
    the HDRI. Both are keyed by preset()."""
    w = bpy.data.worlds.new("sky")
    bpy.context.scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    # Lighting: the four HDRIs, mixed by keyed weights (only one is ever 1).
    tc = nt.nodes.new("ShaderNodeTexCoord")
    light = None
    weights = {}
    for name in ("day", "golden", "storm", "night"):
        env = nt.nodes.new("ShaderNodeTexEnvironment")
        env.image = bpy.data.images.load(os.path.join(ASSETS, "hdri", f"{name}.hdr"), check_existing=True)
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "ADD"
        mix.inputs[0].default_value = 1.0 if name == "day" else 0.0
        weights[name] = mix.inputs[0]
        if light is None:
            mix.inputs[6].default_value = (0, 0, 0, 1)
        else:
            nt.links.new(light, mix.inputs[6])
        nt.links.new(env.outputs[0], mix.inputs[7])
        light = mix.outputs[2]
    lbg = nt.nodes.new("ShaderNodeBackground")
    nt.links.new(light, lbg.inputs[0])
    # The painted sky: by the view direction's height.
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Generated"], sep.inputs[0])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    els = ramp.color_ramp.elements
    els[0].position, els[1].position = 0.0, 0.55
    mid = els.new(0.14)
    nt.links.new(sep.outputs["Z"], ramp.inputs[0])
    # Sun glow: brighter and warmer towards the sun.
    sund = nt.nodes.new("ShaderNodeCombineXYZ")
    dot = nt.nodes.new("ShaderNodeVectorMath")
    dot.operation = "DOT_PRODUCT"
    nt.links.new(tc.outputs["Generated"], dot.inputs[0])
    nt.links.new(sund.outputs[0], dot.inputs[1])
    pw = nt.nodes.new("ShaderNodeMath")
    pw.operation = "POWER"
    pw.use_clamp = True
    pw.inputs[1].default_value = 24
    nt.links.new(dot.outputs["Value"], pw.inputs[0])
    gm = nt.nodes.new("ShaderNodeMath")
    gm.operation = "MULTIPLY"
    nt.links.new(pw.outputs[0], gm.inputs[0])
    add = nt.nodes.new("ShaderNodeMix")
    add.data_type = "RGBA"
    add.blend_type = "SCREEN"
    nt.links.new(gm.outputs[0], add.inputs[0])
    nt.links.new(ramp.outputs[0], add.inputs[6])
    # The camera sees the real sky photo (real clouds), pushed towards the reference's vivid blue; `photo` blends
    # back to the painted gradient (0) if a preset ever wants it.
    vivid = nt.nodes.new("ShaderNodeHueSaturation")
    vivid.inputs["Saturation"].default_value = 1.35
    vivid.inputs["Value"].default_value = 1.0
    nt.links.new(light, vivid.inputs["Color"])
    photo = nt.nodes.new("ShaderNodeMix")
    photo.data_type = "RGBA"
    photo.inputs[0].default_value = 1.0
    nt.links.new(add.outputs[2], photo.inputs[6])
    nt.links.new(vivid.outputs[0], photo.inputs[7])
    sbg = nt.nodes.new("ShaderNodeBackground")
    nt.links.new(photo.outputs[2], sbg.inputs[0])
    lp = nt.nodes.new("ShaderNodeLightPath")
    mixs = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(lp.outputs["Is Camera Ray"], mixs.inputs[0])
    nt.links.new(lbg.outputs[0], mixs.inputs[1])
    nt.links.new(sbg.outputs[0], mixs.inputs[2])
    nt.links.new(mixs.outputs[0], out.inputs[0])
    _w.update(world=w, weights=weights, light=lbg.inputs[1], ramp=ramp, mid=mid, sun_dir=sund, glow=gm.inputs[1], glow_col=add.inputs[7], sky_value=vivid.inputs["Value"], photo=photo.inputs[0])


def _sun():
    d = bpy.data.lights.new("sun", "SUN")
    d.use_shadow = True
    ob = geo.obj("sun", d)
    _w["sun"] = ob


def _sun_rot(el, az):
    return (math.radians(90 - el), 0, math.radians(az))


def _dir(el, az):
    """Unit vector towards the sun (matches _sun_rot: the light shines along its -Z)."""
    e, a = math.radians(el), math.radians(az)
    return Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))


def preset(name, f=1, blend=0):
    """Switches the light to a preset at frame f (blend > 0: over that many frames, e.g. a storm rolling in)."""
    p = PRESETS[name]
    sc = bpy.context.scene
    kw = dict(f=f, length=blend)

    def k(target, path, value):
        geo.move(target, path, value, **kw) if f > 1 else geo.key(target, path, value, f)

    for n, sock in _w["weights"].items():
        k(sock, "default_value", 1.0 if n == p["hdri"] else 0.0)
    k(_w["light"], "default_value", p["light"])
    k(_w["sky_value"], "default_value", p.get("sky", 1.0))
    k(_w["photo"], "default_value", p.get("photo", 1.0))
    els = _w["ramp"].color_ramp.elements
    for el, c in ((els[0], p["horizon"]), (_w["mid"], p["mid"]), (els[-1], p["zenith"])):
        k(el, "color", rgb(c))
    sd = _dir(p["sun_el"], p["sun_az"])
    k(_w["sun_dir"].inputs[0], "default_value", sd.x)
    k(_w["sun_dir"].inputs[1], "default_value", sd.y)
    k(_w["sun_dir"].inputs[2], "default_value", sd.z)
    k(_w["glow"], "default_value", p["glow"])
    k(_w["glow_col"], "default_value", rgb(p["sun"]))
    sun = _w["sun"]
    k(sun, "rotation_euler", _sun_rot(p["sun_el"], p["sun_az"]))
    k(sun.data, "color", rgb(p["sun"])[:3])
    k(sun.data, "energy", p["sun_power"])
    k(sun.data, "angle", math.radians(p["soft"]))
    for v in _w.get("haze", []):
        k(v["color"], "default_value", rgb(p["haze"]))
        k(v["density"], "default_value", p["haze_density"])
    for c in _w.get("cloud", []):
        k(c["top"], "default_value", rgb(p["cloud_top"]))
        k(c["bottom"], "default_value", rgb(p["cloud_bottom"]))
    k(sc, '["wet"]', p["wet"])
    k(sc, '["lamps"]', p["lamps"])
    for light, energy in _w.get("lamps", []):
        k(light, "energy", energy * p["lamps"])
    for kind, obs in _w.get("weather", {}).items():
        for ob in obs:
            for attr in ("hide_render", "hide_viewport"):
                setattr(ob, attr, not p.get(kind))
                ob.keyframe_insert(attr, frame=f)
    for key in ("moon", "sun_disc"):
        if _w.get(key):
            mo = _w[key]
            for attr in ("hide_render", "hide_viewport"):
                setattr(mo, attr, not p.get(key))
                mo.keyframe_insert(attr, frame=f)


def haze(center=(0, 0, 0), size=900, height=120):
    """Horizon haze: a big volume box (a world volume would turn EEVEE black). Distance fades into the sky colour."""
    m = bpy.data.materials.new("haze")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    v = nt.nodes.new("ShaderNodeVolumePrincipled")
    v.inputs["Anisotropy"].default_value = 0.55
    # Thicker near the ground.
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Generated"], sep.inputs[0])
    fall = nt.nodes.new("ShaderNodeMapRange")
    fall.inputs["To Min"].default_value = 1.0
    fall.inputs["To Max"].default_value = 0.15
    nt.links.new(sep.outputs["Z"], fall.inputs[0])
    dens = nt.nodes.new("ShaderNodeValue")
    dens.outputs[0].default_value = 0.0016
    mul = nt.nodes.new("ShaderNodeMath")
    mul.operation = "MULTIPLY"
    nt.links.new(fall.outputs[0], mul.inputs[0])
    nt.links.new(dens.outputs[0], mul.inputs[1])
    nt.links.new(mul.outputs[0], v.inputs["Density"])
    nt.links.new(v.outputs[0], out.inputs["Volume"])
    ob = geo.box("haze", (size, size, height), m, at=(center[0], center[1], center[2] - 2), base=True)
    ob.display_type = "BOUNDS"
    _w.setdefault("haze", []).append(dict(color=v.inputs["Color"], density=dens.outputs[0]))
    return ob


def _cloud_mat():
    """Painted clouds: soft light top, cool shaded bottom, a little glow so they never go grey-flat."""
    m = bpy.data.materials.new("cloud")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    d = nt.nodes.new("ShaderNodeBsdfDiffuse")
    s2r = nt.nodes.new("ShaderNodeShaderToRGB")
    bw = nt.nodes.new("ShaderNodeRGBToBW")
    geo_n = nt.nodes.new("ShaderNodeNewGeometry")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(geo_n.outputs["Normal"], sep.inputs[0])
    up = nt.nodes.new("ShaderNodeMapRange")
    up.inputs["From Min"].default_value = -0.6
    up.inputs["From Max"].default_value = 0.7
    nt.links.new(sep.outputs["Z"], up.inputs[0])
    lit = nt.nodes.new("ShaderNodeMath")
    lit.operation = "MAXIMUM"
    nt.links.new(d.outputs[0], s2r.inputs[0])
    nt.links.new(s2r.outputs[0], bw.inputs[0])
    sm = nt.nodes.new("ShaderNodeMath")
    sm.operation = "MULTIPLY"
    sm.inputs[1].default_value = 0.6
    nt.links.new(bw.outputs[0], sm.inputs[0])
    nt.links.new(sm.outputs[0], lit.inputs[0])
    nt.links.new(up.outputs[0], lit.inputs[1])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.3
    ramp.color_ramp.elements[1].position = 0.62
    nt.links.new(lit.outputs[0], ramp.inputs[0])
    top = nt.nodes.new("ShaderNodeRGB")
    bot = nt.nodes.new("ShaderNodeRGB")
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    nt.links.new(ramp.outputs[0], mix.inputs[0])
    nt.links.new(bot.outputs[0], mix.inputs[6])
    nt.links.new(top.outputs[0], mix.inputs[7])
    em = nt.nodes.new("ShaderNodeEmission")
    nt.links.new(mix.outputs[2], em.inputs[0])
    nt.links.new(em.outputs[0], out.inputs[0])
    _w.setdefault("cloud", []).append(dict(top=top.outputs[0], bottom=bot.outputs[0]))
    top.outputs[0].default_value = rgb("#ffffff")
    bot.outputs[0].default_value = rgb("#a9bfd8")
    return m


def clouds(center=(0, 0, 0), n=14, dist=(380, 850), height=(90, 220), seed=3, spread=360):
    """Not for the Blender Shorts: the world must look real, and the sky photo has real clouds. Cartoon clouds:
    soft puffy clouds (metaballs) far off in a ring around `center`; `spread` limits the ring to an arc
    (degrees, centred on +Y) so they sit where cameras look."""
    rnd = random.Random(seed)
    mat = _cloud_mat()
    for i in range(n):
        mb = bpy.data.metaballs.new(f"cloud{i}")
        mb.resolution = 6
        mb.render_resolution = 4
        mb.threshold = 0.6
        a = math.radians(90 + rnd.uniform(-spread / 2, spread / 2))
        r = rnd.uniform(*dist)
        c = Vector((center[0] + math.cos(a) * r, center[1] + math.sin(a) * r, center[2] + rnd.uniform(*height)))
        size = rnd.uniform(25, 60)
        # A heap: a wide core, smaller lumps piled on top, and a negative ball underneath that cuts a flat base.
        for j in range(rnd.randint(4, 6)):
            el = mb.elements.new()
            el.co = (rnd.uniform(-1.5, 1.5) * size, rnd.uniform(-0.4, 0.4) * size, rnd.uniform(0, 0.25) * size)
            el.radius = size * rnd.uniform(0.7, 1.0)
        for j in range(rnd.randint(8, 14)):
            el = mb.elements.new()
            el.co = (rnd.uniform(-1.4, 1.4) * size, rnd.uniform(-0.5, 0.5) * size, rnd.uniform(0.35, 0.85) * size)
            el.radius = size * rnd.uniform(0.3, 0.55)
        cut = mb.elements.new()
        cut.co = (0, 0, -1.55 * size)
        cut.radius = size * 2.2
        cut.use_negative = True
        cut.stiffness = 4
        ob = geo.obj(f"cloud{i}", mb, mat, at=c, scale=(1, 1, 0.75))
        ob.rotation_euler = (0, 0, a - math.pi / 2)
        ob.visible_shadow = False


def lamp(light_ob, energy):
    """Registers a light that is on at night and in the storm (street lamps, headlights, windows): preset() keys its
    energy as energy x the preset's lamps level."""
    _w.setdefault("lamps", []).append((light_ob.data, energy))
    light_ob.data.energy = 0.0


def lamp_glow(color, strength=8.0):
    """The glowing part of a lamp (bulb, lens, lit window): bright when the scene's "lamps" level is up, a dull
    unlit lens in the day."""
    name = f"lampglow{color}{strength}"
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    at = nt.nodes.new("ShaderNodeAttribute")
    at.attribute_type = "VIEW_LAYER"
    at.attribute_name = "lamps"
    mul = nt.nodes.new("ShaderNodeMath")
    mul.operation = "MULTIPLY_ADD"
    mul.inputs[1].default_value = strength
    mul.inputs[2].default_value = 0.15
    nt.links.new(at.outputs["Fac"], mul.inputs[0])
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs[0].default_value = rgb(color)
    nt.links.new(mul.outputs[0], em.inputs[1])
    p = nt.nodes.new("ShaderNodeBsdfPrincipled")
    p.inputs["Base Color"].default_value = rgb(color)
    p.inputs["Roughness"].default_value = 0.1
    add = nt.nodes.new("ShaderNodeAddShader")
    nt.links.new(p.outputs[0], add.inputs[0])
    nt.links.new(em.outputs[0], add.inputs[1])
    nt.links.new(add.outputs[0], out.inputs[0])
    return m


def moon(el=28, az=200, dist=1800, size=55):
    """The moon: a glowing disc in the night sky, placed where the night preset's moonlight comes from. Shown only
    in presets with moon=True."""
    d = _dir(el, az)
    m = bpy.data.materials.new("moon")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs[0].default_value = rgb("#eef2ff")
    em.inputs[1].default_value = 6.0
    tex = nt.nodes.new("ShaderNodeTexNoise")
    tex.inputs["Scale"].default_value = 3.0
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = rgb("#b9c0cf")
    ramp.color_ramp.elements[1].color = rgb("#ffffff")
    nt.links.new(tex.outputs["Fac"], ramp.inputs[0])
    nt.links.new(ramp.outputs[0], em.inputs[0])
    nt.links.new(em.outputs[0], out.inputs[0])
    ob = geo.sphere("moon", size, m, at=tuple(d * dist), seg=32)
    ob.visible_shadow = False
    ob.hide_render = ob.hide_viewport = True
    _w["moon"] = ob
    # and the sunset's sun: a big glowing disc on the horizon where the sunset preset's sun sits (it blooms)
    s = PRESETS["sunset"]
    sm = bpy.data.materials.new("sun_disc")
    sm.use_nodes = True
    sm.node_tree.nodes.clear()
    so = sm.node_tree.nodes.new("ShaderNodeOutputMaterial")
    se = sm.node_tree.nodes.new("ShaderNodeEmission")
    se.inputs[0].default_value = rgb("#ffd59a")
    se.inputs[1].default_value = 14.0
    sm.node_tree.links.new(se.outputs[0], so.inputs[0])
    sun = geo.sphere("sun_disc", size * 1.6, sm, at=tuple(_dir(s["sun_el"] + 1.5, s["sun_az"]) * dist), seg=32)
    sun.visible_shadow = False
    sun.hide_render = sun.hide_viewport = True
    _w["sun_disc"] = sun
    return ob


def weather(kind, objects):
    """Registers weather objects (kind = a preset flag, e.g. "rain") that show only in presets with that flag."""
    _w.setdefault("weather", {}).setdefault(kind, []).extend(objects)
    for ob in objects:
        ob.hide_render = ob.hide_viewport = True
