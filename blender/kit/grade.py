# The vivid finish: contrasty view transform, bloom on lights, a touch more saturation, warm highlights over cool
# shadows, and a gentle vignette. Plus depth of field on the subject. (Blender 5.x compositor: settings are sockets.)
import bpy


def finish(saturation=1.12, bloom=0.45, vignette=0.28, look="Medium High Contrast", exposure=0.0):
    sc = bpy.context.scene
    vs = sc.view_settings
    vs.view_transform = "Standard"
    vs.look = look
    vs.exposure = exposure
    sc.render.use_compositing = True
    nt = bpy.data.node_groups.new("grade", "CompositorNodeTree")
    sc.compositing_node_group = nt
    nt.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    rl = nt.nodes.new("CompositorNodeRLayers")
    out = nt.nodes.new("NodeGroupOutput")

    glare = nt.nodes.new("CompositorNodeGlare")
    glare.inputs["Type"].default_value = "Bloom"
    glare.inputs["Quality"].default_value = "High"
    glare.inputs["Threshold"].default_value = 0.8
    glare.inputs["Strength"].default_value = bloom
    glare.inputs["Size"].default_value = 0.6
    nt.links.new(rl.outputs["Image"], glare.inputs["Image"])

    hs = nt.nodes.new("CompositorNodeHueSat")
    hs.inputs["Saturation"].default_value = saturation
    nt.links.new(glare.outputs["Image"], hs.inputs["Image"])

    # Split toning: cool lift, warm gain (Lift/Gamma/Gain colour sockets).
    cb = nt.nodes.new("CompositorNodeColorBalance")
    cols = [s for s in cb.inputs if s.bl_idname == "NodeSocketColor" and s.name in ("Lift", "Gain")]
    cols[0].default_value = (0.97, 0.99, 1.05, 1)
    cols[1].default_value = (1.05, 1.01, 0.95, 1)
    nt.links.new(hs.outputs["Image"], cb.inputs["Image"])
    img = cb.outputs["Image"]

    if vignette:
        em = nt.nodes.new("CompositorNodeEllipseMask")
        em.inputs["Size"].default_value = (1.05, 0.95)
        em.inputs["Value"].default_value = 1.0
        bl = nt.nodes.new("CompositorNodeBlur")
        px = 0.25 * sc.render.resolution_x * sc.render.resolution_percentage / 100
        bl.inputs["Size"].default_value = (px, px)
        nt.links.new(em.outputs["Mask"], bl.inputs["Image"])
        mul = nt.nodes.new("ShaderNodeMix")
        mul.data_type = "RGBA"
        mul.blend_type = "MULTIPLY"
        mul.inputs[0].default_value = vignette
        nt.links.new(img, mul.inputs[6])
        nt.links.new(bl.outputs["Image"], mul.inputs[7])
        img = mul.outputs[2]
    nt.links.new(img, out.inputs[0])
    return nt


def dof(cam, distance, fstop=2.8):
    """Depth of field focused `distance` metres from the camera."""
    d = cam.data.dof
    d.use_dof = True
    d.focus_distance = distance
    d.aperture_fstop = fstop
