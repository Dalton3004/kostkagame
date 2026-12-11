import os
import json
from PIL import Image, ImageDraw

TILE_SIZE = 64
BASE_SIZE = 32
OUTLINE = (26, 22, 38, 255)


def new_base():
    return Image.new("RGBA", (BASE_SIZE, BASE_SIZE), (0, 0, 0, 0))


def upscale(img):
    return img.resize((TILE_SIZE, TILE_SIZE), Image.Resampling.NEAREST)


def px(draw, x, y, color):
    if 0 <= x < BASE_SIZE and 0 <= y < BASE_SIZE:
        draw.point((x, y), fill=color)


def rect_outline(draw, x0, y0, x1, y1, fill, outline=OUTLINE):
    draw.rectangle([x0, y0, x1, y1], fill=fill, outline=outline)


def darken(color, amount=35):
    return (
        max(0, color[0] - amount),
        max(0, color[1] - amount),
        max(0, color[2] - amount),
        color[3] if len(color) > 3 else 255,
    )


def lighten(color, amount=35):
    return (
        min(255, color[0] + amount),
        min(255, color[1] + amount),
        min(255, color[2] + amount),
        color[3] if len(color) > 3 else 255,
    )


CHARACTERS_SPEC = [
    {
        "id": "char_1",
        "name": "Mateo",
        "role": "Electricista",
        "specialty": "panel_electrico",
        "skin": (241, 194, 155, 255),
        "hair": (62, 42, 30, 255),
        "shirt": (37, 99, 235, 255),
        "pants": (30, 41, 59, 255),
        "accessory": "belt",
        "hair_style": "short",
    },
    {
        "id": "char_2",
        "name": "Sofi",
        "role": "Pintura y Arte",
        "specialty": "pared_rota",
        "skin": (250, 212, 180, 255),
        "hair": (120, 53, 15, 255),
        "shirt": (147, 51, 234, 255),
        "pants": (51, 65, 85, 255),
        "accessory": "apron",
        "hair_style": "bun",
    },
    {
        "id": "char_3",
        "name": "Lucas",
        "role": "Logística y Bancos",
        "specialty": "banco",
        "skin": (214, 158, 114, 255),
        "hair": (28, 25, 23, 255),
        "shirt": (22, 163, 74, 255),
        "pants": (41, 37, 36, 255),
        "accessory": "cap",
        "hair_style": "short",
    },
    {
        "id": "char_4",
        "name": "Valen",
        "role": "Sonido y Luces",
        "specialty": "sonido",
        "skin": (235, 185, 145, 255),
        "hair": (39, 39, 42, 255),
        "shirt": (39, 39, 42, 255),
        "pants": (24, 24, 27, 255),
        "accessory": "headphones",
        "hair_style": "medium",
    },
    {
        "id": "char_5",
        "name": "Cami",
        "role": "Limpieza Express",
        "specialty": "mancha",
        "skin": (246, 204, 170, 255),
        "hair": (161, 98, 7, 255),
        "shirt": (13, 148, 136, 255),
        "pants": (30, 58, 95, 255),
        "accessory": "bandana",
        "hair_style": "long",
    },
    {
        "id": "char_6",
        "name": "Santi",
        "role": "Mate y Ánimo",
        "specialty": "mesa_mate",
        "skin": (226, 173, 132, 255),
        "hair": (75, 46, 30, 255),
        "shirt": (220, 38, 38, 255),
        "pants": (30, 41, 59, 255),
        "accessory": "mate",
        "hair_style": "curly",
    },
]


def draw_character_frame(spec, anim, frame_idx):
    img = new_base()
    d = ImageDraw.Draw(img)

    skin = spec["skin"]
    skin_shadow = darken(skin, 28)
    hair = spec["hair"]
    shirt = spec["shirt"]
    shirt_shadow = darken(shirt, 35)
    pants = spec["pants"]
    shoe = (35, 31, 32, 255)
    acc = spec["accessory"]

    # Sombra en el piso
    d.ellipse([9, 27, 22, 30], fill=(0, 0, 0, 75))

    bob_y = 0
    leg_l_dy = 0
    leg_r_dy = 0
    arm_l_dy = 0
    arm_r_dy = 0
    lean_x = 0

    if anim == "idle":
        bob_y = 1 if frame_idx in (1, 2) else 0
    elif anim in ("walk_down", "walk_up"):
        if frame_idx == 1:
            leg_l_dy = -2
            leg_r_dy = 1
            arm_l_dy = 1
            arm_r_dy = -1
            bob_y = -1
        elif frame_idx == 3:
            leg_l_dy = 1
            leg_r_dy = -2
            arm_l_dy = -1
            arm_r_dy = 1
            bob_y = -1
    elif anim == "walk_side":
        if frame_idx == 1:
            leg_l_dy = -2
            leg_r_dy = 1
            bob_y = -1
        elif frame_idx == 3:
            leg_l_dy = 1
            leg_r_dy = -2
            bob_y = -1
    elif anim == "action":
        lean_x = 1 if frame_idx in (1, 2) else 0
        bob_y = 1 if frame_idx in (1, 2) else 0

    if anim == "walk_side":
        # Piernas de perfil
        stride = 0
        if frame_idx == 1:
            stride = 3
        elif frame_idx == 3:
            stride = -3

        # Pierna trasera
        rect_outline(d, 13 - stride, 21, 17 - stride, 27, darken(pants, 25))
        rect_outline(d, 13 - stride, 26, 18 - stride, 28, shoe)
        # Pierna delantera
        rect_outline(d, 14 + stride, 21, 18 + stride, 27, pants)
        rect_outline(d, 14 + stride, 26, 19 + stride, 28, shoe)

        # Torso
        rect_outline(d, 12, 13 + bob_y, 19, 22 + bob_y, shirt)
        px(d, 18, 15 + bob_y, lighten(shirt, 40))

        # Accesorios torso
        if acc == "belt":
            d.rectangle([13, 20 + bob_y, 18, 21 + bob_y], fill=(234, 179, 8, 255))
        elif acc == "apron":
            d.rectangle([16, 15 + bob_y, 19, 22 + bob_y], fill=(248, 250, 252, 255))

        # Cabeza de perfil
        rect_outline(d, 11, 4 + bob_y, 20, 13 + bob_y, skin)
        # Pelo
        d.rectangle([11, 4 + bob_y, 19, 6 + bob_y], fill=hair)
        d.rectangle([11, 5 + bob_y, 14, 11 + bob_y], fill=hair)
        if spec["hair_style"] == "bun":
            rect_outline(d, 8, 5 + bob_y, 11, 8 + bob_y, hair)
        elif spec["hair_style"] == "long":
            d.rectangle([10, 6 + bob_y, 13, 15 + bob_y], fill=hair)

        # Ojo perfil
        px(d, 18, 8 + bob_y, OUTLINE)
        px(d, 18, 9 + bob_y, OUTLINE)

        if acc == "cap":
            d.rectangle([10, 3 + bob_y, 20, 5 + bob_y], fill=(220, 38, 38, 255))
            d.rectangle([8, 4 + bob_y, 11, 5 + bob_y], fill=(185, 28, 28, 255))
        elif acc == "headphones":
            d.rectangle([13, 3 + bob_y, 17, 4 + bob_y], fill=(56, 189, 248, 255))
            rect_outline(d, 13, 7 + bob_y, 16, 10 + bob_y, (56, 189, 248, 255))
        elif acc == "bandana":
            d.rectangle([11, 5 + bob_y, 20, 6 + bob_y], fill=(250, 204, 21, 255))

        # Brazo balanceándose
        arm_swing = -stride // 2
        rect_outline(d, 14 + arm_swing, 14 + bob_y, 17 + arm_swing, 20 + bob_y, skin)
        d.rectangle([14 + arm_swing, 14 + bob_y, 17 + arm_swing, 16 + bob_y], fill=shirt_shadow)

    else:
        # Vista frontal (idle, walk_down, action) o trasera (walk_up)
        # Piernas
        rect_outline(d, 11, 21 + leg_l_dy, 15, 27 + leg_l_dy, pants)
        rect_outline(d, 10, 26 + leg_l_dy, 15, 28 + leg_l_dy, shoe)

        rect_outline(d, 16, 21 + leg_r_dy, 20, 27 + leg_r_dy, pants)
        rect_outline(d, 16, 26 + leg_r_dy, 21, 28 + leg_r_dy, shoe)

        # Torso
        tx0 = 10 + lean_x
        tx1 = 21 + lean_x
        rect_outline(d, tx0, 13 + bob_y, tx1, 22 + bob_y, shirt)
        d.line([tx0 + 1, 14 + bob_y, tx1 - 1, 14 + bob_y], fill=lighten(shirt, 35))

        if anim != "walk_up":
            if acc == "belt":
                d.rectangle([tx0 + 1, 20 + bob_y, tx1 - 1, 21 + bob_y], fill=(234, 179, 8, 255))
                px(d, tx0 + 5, 20 + bob_y, (254, 240, 138, 255))
            elif acc == "apron":
                d.rectangle([tx0 + 2, 15 + bob_y, tx1 - 2, 22 + bob_y], fill=(248, 250, 252, 255))
                px(d, tx0 + 4, 18 + bob_y, (236, 72, 153, 255))
                px(d, tx0 + 7, 19 + bob_y, (59, 130, 246, 255))
        else:
            # Logo de cruz sutil en la espalda de la remera de servicio
            d.line([15, 16 + bob_y, 15, 19 + bob_y], fill=(255, 255, 255, 190))
            d.line([14, 17 + bob_y, 16, 17 + bob_y], fill=(255, 255, 255, 190))

        # Brazos
        rect_outline(d, 7 + lean_x, 14 + bob_y + arm_l_dy, 10 + lean_x, 20 + bob_y + arm_l_dy, skin)
        d.rectangle([7 + lean_x, 14 + bob_y + arm_l_dy, 10 + lean_x, 16 + bob_y + arm_l_dy], fill=shirt_shadow)

        if anim == "action":
            # Brazo derecho levantado trabajando con herramienta
            tool_y = 9 if frame_idx in (0, 3) else 14
            rect_outline(d, 21 + lean_x, tool_y + 2, 24 + lean_x, tool_y + 7, skin)
            # Herramienta en mano (martillo / llave)
            d.line([23 + lean_x, tool_y - 3, 23 + lean_x, tool_y + 4], fill=(146, 64, 14, 255))
            rect_outline(d, 21 + lean_x, tool_y - 5, 26 + lean_x, tool_y - 2, (148, 163, 184, 255))
        else:
            rect_outline(d, 21 + lean_x, 14 + bob_y + arm_r_dy, 24 + lean_x, 20 + bob_y + arm_r_dy, skin)
            d.rectangle([21 + lean_x, 14 + bob_y + arm_r_dy, 24 + lean_x, 16 + bob_y + arm_r_dy], fill=shirt_shadow)
            if acc == "mate" and anim != "walk_up":
                # Matecito en la mano derecha
                rect_outline(d, 22 + lean_x, 18 + bob_y + arm_r_dy, 25 + lean_x, 21 + bob_y + arm_r_dy, (133, 77, 14, 255))
                px(d, 24 + lean_x, 16 + bob_y + arm_r_dy, (203, 213, 225, 255))

        # Cabeza
        hx0 = 10 + lean_x
        hx1 = 21 + lean_x
        rect_outline(d, hx0, 4 + bob_y, hx1, 13 + bob_y, skin)

        if anim == "walk_up":
            # Pelo cubriendo la nuca
            d.rectangle([hx0 + 1, 4 + bob_y, hx1 - 1, 12 + bob_y], fill=hair)
            if spec["hair_style"] == "bun":
                rect_outline(d, 13, 2 + bob_y, 18, 5 + bob_y, hair)
            elif spec["hair_style"] == "long":
                d.rectangle([hx0, 6 + bob_y, hx1, 15 + bob_y], fill=hair)
        else:
            # Pelo frontal
            d.rectangle([hx0 + 1, 4 + bob_y, hx1 - 1, 6 + bob_y], fill=hair)
            px(d, hx0 + 1, 7 + bob_y, hair)
            px(d, hx1 - 1, 7 + bob_y, hair)
            if spec["hair_style"] == "bun":
                rect_outline(d, 13, 1 + bob_y, 18, 4 + bob_y, hair)
            elif spec["hair_style"] == "long":
                d.rectangle([hx0 - 1, 6 + bob_y, hx0 + 1, 14 + bob_y], fill=hair)
                d.rectangle([hx1 - 1, 6 + bob_y, hx1 + 1, 14 + bob_y], fill=hair)
            elif spec["hair_style"] == "curly":
                d.rectangle([hx0, 3 + bob_y, hx1, 6 + bob_y], fill=hair)

            # Ojos (parpadeo en frame 2 de idle)
            if anim == "idle" and frame_idx == 2:
                d.line([hx0 + 3, 9 + bob_y, hx0 + 4, 9 + bob_y], fill=OUTLINE)
                d.line([hx1 - 4, 9 + bob_y, hx1 - 3, 9 + bob_y], fill=OUTLINE)
            else:
                d.rectangle([hx0 + 3, 8 + bob_y, hx0 + 4, 9 + bob_y], fill=OUTLINE)
                d.rectangle([hx1 - 4, 8 + bob_y, hx1 - 3, 9 + bob_y], fill=OUTLINE)
                px(d, hx0 + 3, 8 + bob_y, (255, 255, 255, 255))
                px(d, hx1 - 4, 8 + bob_y, (255, 255, 255, 255))

            # Sombra barbilla
            d.line([hx0 + 2, 12 + bob_y, hx1 - 2, 12 + bob_y], fill=skin_shadow)

        # Accesorios cabeza
        if acc == "cap":
            d.rectangle([hx0, 3 + bob_y, hx1, 5 + bob_y], fill=(220, 38, 38, 255))
        elif acc == "headphones":
            d.rectangle([hx0, 2 + bob_y, hx1, 3 + bob_y], fill=(56, 189, 248, 255))
            rect_outline(d, hx0 - 2, 6 + bob_y, hx0, 10 + bob_y, (56, 189, 248, 255))
            rect_outline(d, hx1, 6 + bob_y, hx1 + 2, 10 + bob_y, (56, 189, 248, 255))
        elif acc == "bandana":
            d.rectangle([hx0, 5 + bob_y, hx1, 6 + bob_y], fill=(250, 204, 21, 255))

    return upscale(img)


def draw_object_frame(obj_id, state, frame_idx):
    img = new_base()
    d = ImageDraw.Draw(img)

    if obj_id == "banco":
        wood = (146, 64, 14, 255)
        wood_light = (180, 83, 9, 255)
        wood_dark = (92, 40, 10, 255)
        if state == "broken":
            # Banco torcido con tabla partida
            rect_outline(d, 3, 12, 15, 17, wood)
            rect_outline(d, 16, 14, 28, 19, wood_dark)
            rect_outline(d, 3, 18, 28, 23, wood_light)
            # Grieta y astillas
            d.line([15, 11, 16, 23], fill=OUTLINE)
            px(d, 14, 10, wood_light)
            px(d, 18, 11, wood_light)
            # Patas chuecas
            rect_outline(d, 5, 23, 8, 29, wood_dark)
            rect_outline(d, 23, 24, 26, 30, wood_dark)
        else:
            # Banco impecable barnizado
            rect_outline(d, 3, 11, 28, 16, wood_light)
            d.line([4, 13, 27, 13], fill=(217, 119, 6, 255))
            rect_outline(d, 3, 17, 28, 22, wood)
            rect_outline(d, 5, 22, 8, 28, wood_dark)
            rect_outline(d, 23, 22, 26, 28, wood_dark)
            # Destello de limpio
            px(d, 25, 9, (254, 240, 138, 255))
            px(d, 24, 10, (254, 240, 138, 255))
            px(d, 26, 10, (254, 240, 138, 255))

    elif obj_id == "panel_electrico":
        metal = (100, 116, 139, 255)
        metal_dark = (51, 65, 85, 255)
        rect_outline(d, 7, 4, 24, 26, metal)
        rect_outline(d, 9, 6, 22, 24, metal_dark)
        if state == "broken":
            # Cables sueltos y chispas
            d.line([11, 10, 17, 16], fill=(239, 68, 68, 255))
            d.line([20, 9, 14, 19], fill=(59, 130, 246, 255))
            d.line([12, 21, 19, 13], fill=(234, 179, 8, 255))
            px(d, 11, 8, (239, 68, 68, 255))
            if frame_idx == 0:
                px(d, 16, 15, (254, 240, 138, 255))
                px(d, 15, 14, (56, 189, 248, 255))
                px(d, 18, 17, (254, 240, 138, 255))
            else:
                px(d, 13, 18, (254, 240, 138, 255))
                px(d, 19, 12, (56, 189, 248, 255))
                px(d, 15, 20, (254, 240, 138, 255))
        else:
            # Tapa cerrada con luz verde OK
            rect_outline(d, 9, 6, 22, 24, (148, 163, 184, 255))
            d.rectangle([12, 9, 14, 11], fill=(34, 197, 94, 255))
            d.line([12, 15, 19, 15], fill=metal_dark)
            d.line([12, 18, 19, 18], fill=metal_dark)

    elif obj_id == "mancha":
        if state == "broken":
            mud = (113, 63, 18, 210)
            mud_dark = (77, 41, 10, 230)
            d.ellipse([6, 10, 25, 24], fill=mud, outline=mud_dark)
            d.ellipse([10, 8, 20, 15], fill=mud)
            d.ellipse([18, 19, 27, 26], fill=mud)
            px(d, 5, 18, mud_dark)
            px(d, 27, 13, mud_dark)
        else:
            # Brillo sutil de piso limpio
            shine = (255, 255, 255, 190)
            d.line([15, 12, 15, 18], fill=shine)
            d.line([12, 15, 18, 15], fill=shine)
            px(d, 21, 11, shine)

    elif obj_id == "pared_rota":
        plaster = (254, 243, 199, 255)
        brick = (185, 28, 28, 255)
        rect_outline(d, 4, 4, 27, 27, plaster)
        if state == "broken":
            # Hueco con ladrillos a la vista
            d.ellipse([9, 9, 22, 22], fill=brick, outline=OUTLINE)
            d.line([10, 14, 21, 14], fill=(226, 232, 240, 255))
            d.line([10, 18, 21, 18], fill=(226, 232, 240, 255))
            d.line([15, 10, 15, 14], fill=(226, 232, 240, 255))
            d.line([13, 14, 13, 18], fill=(226, 232, 240, 255))
            d.line([18, 18, 18, 21], fill=(226, 232, 240, 255))
        else:
            # Recién pintada con franja fresca
            d.rectangle([6, 6, 25, 25], fill=(253, 230, 138, 255))
            d.line([8, 9, 23, 9], fill=(255, 255, 255, 200))
            px(d, 22, 8, (254, 240, 138, 255))

    elif obj_id == "sonido":
        box = (39, 39, 42, 255)
        # Parlante izquierdo + consola derecha
        rect_outline(d, 3, 6, 13, 26, box)
        d.ellipse([5, 15, 11, 21], fill=(24, 24, 27, 255), outline=(113, 113, 122, 255))
        d.ellipse([6, 9, 10, 13], fill=(24, 24, 27, 255), outline=(113, 113, 122, 255))
        rect_outline(d, 15, 12, 28, 25, (63, 63, 70, 255))
        if state == "broken":
            # Luces rojas de acople y cable enredado
            led = (239, 68, 68, 255) if frame_idx == 0 else (254, 202, 202, 255)
            d.rectangle([17, 14, 26, 16], fill=led)
            d.line([14, 24, 19, 29], fill=(234, 179, 8, 255))
            d.line([19, 29, 27, 26], fill=(234, 179, 8, 255))
            if frame_idx == 1:
                d.line([14, 7, 17, 5], fill=(239, 68, 68, 255))
                d.line([14, 10, 18, 10], fill=(239, 68, 68, 255))
        else:
            # Vúmetros verdes calibrados
            d.rectangle([17, 14, 23, 16], fill=(34, 197, 94, 255))
            d.rectangle([24, 14, 26, 16], fill=(56, 189, 248, 255))
            for kx in (18, 21, 24):
                d.rectangle([kx, 19, kx + 1, 22], fill=(228, 228, 231, 255))

    elif obj_id == "mesa_mate":
        # Mesa de madera con termo, mate y humito caliente
        table = (161, 98, 7, 255)
        table_top = (202, 138, 4, 255)
        rect_outline(d, 4, 13, 27, 23, table_top)
        rect_outline(d, 4, 22, 27, 25, table)
        rect_outline(d, 6, 25, 8, 29, darken(table, 30))
        rect_outline(d, 23, 25, 25, 29, darken(table, 30))
        # Termo verde/plateado
        rect_outline(d, 8, 6, 12, 17, (22, 163, 74, 255))
        d.rectangle([9, 5, 11, 7], fill=(203, 213, 225, 255))
        # Mate con bombilla
        rect_outline(d, 15, 12, 19, 17, (120, 53, 15, 255))
        d.line([18, 9, 17, 12], fill=(226, 232, 240, 255))
        # Paquete de yerba / bizcochos
        rect_outline(d, 21, 11, 25, 17, (234, 179, 8, 255))
        # Vapor animado
        steam = (255, 255, 255, 200)
        if frame_idx == 0:
            px(d, 16, 9, steam)
            px(d, 15, 7, steam)
            px(d, 16, 5, steam)
        else:
            px(d, 15, 8, steam)
            px(d, 16, 6, steam)
            px(d, 15, 4, steam)

    return upscale(img)


def draw_tile(tile_id):
    img = new_base()
    d = ImageDraw.Draw(img)

    if tile_id == "floor_wood":
        base = (194, 142, 92, 255)
        seam = (148, 102, 60, 255)
        hi = (212, 163, 115, 255)
        d.rectangle([0, 0, 31, 31], fill=base)
        for y in (0, 8, 16, 24):
            d.line([0, y, 31, y], fill=seam)
            d.line([0, y + 1, 31, y + 1], fill=hi)
        d.line([15, 0, 15, 7], fill=seam)
        d.line([7, 8, 7, 15], fill=seam)
        d.line([23, 16, 23, 23], fill=seam)
        d.line([11, 24, 11, 31], fill=seam)

    elif tile_id == "floor_tile":
        c1 = (241, 235, 224, 255)
        c2 = (222, 212, 196, 255)
        grout = (186, 175, 158, 255)
        d.rectangle([0, 0, 15, 15], fill=c1)
        d.rectangle([16, 0, 31, 15], fill=c2)
        d.rectangle([0, 16, 15, 31], fill=c2)
        d.rectangle([16, 16, 31, 31], fill=c1)
        d.line([15, 0, 15, 31], fill=grout)
        d.line([0, 15, 31, 15], fill=grout)

    elif tile_id == "carpet_red":
        red = (185, 28, 28, 255)
        red_dark = (140, 20, 20, 255)
        gold = (234, 179, 8, 255)
        d.rectangle([0, 0, 31, 31], fill=red)
        d.rectangle([0, 0, 2, 31], fill=gold)
        d.rectangle([29, 0, 31, 31], fill=gold)
        for y in range(2, 31, 6):
            d.line([5, y, 26, y], fill=red_dark)

    elif tile_id == "wall_brick":
        top = (214, 198, 174, 255)
        face = (168, 146, 118, 255)
        mortar = (128, 108, 84, 255)
        d.rectangle([0, 0, 31, 11], fill=top)
        d.rectangle([0, 12, 31, 31], fill=face)
        d.line([0, 11, 31, 11], fill=OUTLINE)
        d.line([0, 31, 31, 31], fill=OUTLINE)
        for y in (18, 25):
            d.line([0, y, 31, y], fill=mortar)
        d.line([10, 12, 10, 18], fill=mortar)
        d.line([22, 18, 22, 25], fill=mortar)
        d.line([14, 25, 14, 31], fill=mortar)

    elif tile_id == "wall_window":
        face = (168, 146, 118, 255)
        top = (214, 198, 174, 255)
        d.rectangle([0, 0, 31, 11], fill=top)
        d.rectangle([0, 12, 31, 31], fill=face)
        d.line([0, 11, 31, 11], fill=OUTLINE)
        # Vitral colorido
        rect_outline(d, 8, 4, 23, 27, (56, 189, 248, 255))
        d.rectangle([10, 6, 15, 14], fill=(250, 204, 21, 255))
        d.rectangle([16, 6, 21, 14], fill=(244, 63, 94, 255))
        d.rectangle([10, 15, 15, 25], fill=(59, 130, 246, 255))
        d.rectangle([16, 15, 21, 25], fill=(34, 197, 94, 255))
        d.line([15, 5, 15, 26], fill=OUTLINE)
        d.line([9, 14, 22, 14], fill=OUTLINE)

    elif tile_id == "altar":
        # Piso base debajo + mesa del altar con mantel y cruz
        d.rectangle([0, 0, 31, 31], fill=(222, 212, 196, 255))
        rect_outline(d, 2, 7, 29, 26, (120, 53, 15, 255))
        rect_outline(d, 2, 7, 29, 16, (248, 250, 252, 255))
        # Cruz dorada en el frente
        d.rectangle([15, 17, 16, 24], fill=(234, 179, 8, 255))
        d.rectangle([13, 19, 18, 20], fill=(234, 179, 8, 255))
        # Dos velas encendidas
        rect_outline(d, 6, 3, 8, 8, (254, 249, 195, 255))
        px(d, 7, 1, (249, 115, 22, 255))
        rect_outline(d, 23, 3, 25, 8, (254, 249, 195, 255))
        px(d, 24, 1, (249, 115, 22, 255))

    elif tile_id == "door":
        wood = (120, 53, 15, 255)
        frame = (87, 83, 78, 255)
        d.rectangle([0, 0, 31, 31], fill=frame)
        rect_outline(d, 4, 3, 27, 31, wood)
        d.line([15, 3, 15, 31], fill=OUTLINE)
        # Picaportes dorados
        d.rectangle([12, 17, 13, 19], fill=(250, 204, 21, 255))
        d.rectangle([18, 17, 19, 19], fill=(250, 204, 21, 255))

    return upscale(img)


def draw_fx_frame(fx_id, frame_idx):
    img = new_base()
    d = ImageDraw.Draw(img)

    if fx_id == "spark":
        c1 = (254, 240, 138, 255)
        c2 = (56, 189, 248, 255)
        spread = 3 + frame_idx * 3
        offsets = [(-spread, -spread), (spread, -spread), (-spread, spread), (spread, spread)]
        for ox, oy in offsets:
            cx, cy = 16 + ox, 16 + oy
            px(d, cx, cy, c1)
            px(d, cx + 1, cy, c2)
            px(d, cx, cy + 1, c2)

    elif fx_id == "dust":
        alpha = max(60, 230 - frame_idx * 45)
        puff = (241, 245, 249, alpha)
        r = 3 + frame_idx * 2
        d.ellipse([16 - r, 16 - r, 16 + r, 16 + r], fill=puff)
        d.ellipse([10 - r // 2, 18 - r // 2, 10 + r // 2, 18 + r // 2], fill=puff)
        d.ellipse([22 - r // 2, 14 - r // 2, 22 + r // 2, 14 + r // 2], fill=puff)

    elif fx_id == "star":
        gold = (250, 204, 21, 255)
        white = (255, 255, 255, 255)
        dy = -frame_idx * 2
        size = 4 - (frame_idx // 2)
        cx, cy = 16, 18 + dy
        d.line([cx - size, cy, cx + size, cy], fill=gold)
        d.line([cx, cy - size, cx, cy + size], fill=gold)
        px(d, cx, cy, white)
        px(d, 10, 14 + dy, gold)
        px(d, 22, 13 + dy, gold)

    return upscale(img)


def main():
    os.makedirs("./assets", exist_ok=True)

    rows = []
    config = {
        "tileSize": TILE_SIZE,
        "sheetWidth": 0,
        "sheetHeight": 0,
        "characters": {},
        "objects": {},
        "tiles": {},
        "fx": {},
    }

    current_y = 0
    max_cols = 4

    # 1. Personajes
    anim_specs = [
        ("idle", 4, 6),
        ("walk_down", 4, 10),
        ("walk_up", 4, 10),
        ("walk_side", 4, 10),
        ("action", 4, 12),
    ]

    for spec in CHARACTERS_SPEC:
        cid = spec["id"]
        config["characters"][cid] = {
            "name": spec["name"],
            "role": spec["role"],
            "specialty": spec["specialty"],
            "animations": {},
        }
        for anim_name, frames, fps in anim_specs:
            frame_imgs = [draw_character_frame(spec, anim_name, f) for f in range(frames)]
            rows.append(frame_imgs)
            config["characters"][cid]["animations"][anim_name] = {
                "x": 0,
                "y": current_y,
                "w": TILE_SIZE,
                "h": TILE_SIZE,
                "frames": frames,
                "fps": fps,
            }
            current_y += TILE_SIZE

    # 2. Objetos interactivos
    objects_spec = [
        ("banco", 1, 1, 1, 1),
        ("panel_electrico", 2, 6, 1, 1),
        ("mancha", 1, 1, 1, 1),
        ("pared_rota", 1, 1, 1, 1),
        ("sonido", 2, 4, 1, 1),
        ("mesa_mate", 2, 4, 2, 4),
    ]

    for obj_id, b_frames, b_fps, f_frames, f_fps in objects_spec:
        b_imgs = [draw_object_frame(obj_id, "broken", f) for f in range(b_frames)]
        rows.append(b_imgs)
        broken_y = current_y
        current_y += TILE_SIZE

        f_imgs = [draw_object_frame(obj_id, "fixed", f) for f in range(f_frames)]
        rows.append(f_imgs)
        fixed_y = current_y
        current_y += TILE_SIZE

        config["objects"][obj_id] = {
            "broken": {
                "x": 0,
                "y": broken_y,
                "w": TILE_SIZE,
                "h": TILE_SIZE,
                "frames": b_frames,
                "fps": b_fps,
            },
            "fixed": {
                "x": 0,
                "y": fixed_y,
                "w": TILE_SIZE,
                "h": TILE_SIZE,
                "frames": f_frames,
                "fps": f_fps,
            },
        }

    # 3. Tiles de escenario
    tile_ids = [
        "floor_wood",
        "floor_tile",
        "carpet_red",
        "wall_brick",
        "wall_window",
        "altar",
        "door",
    ]
    for tid in tile_ids:
        rows.append([draw_tile(tid)])
        config["tiles"][tid] = {
            "x": 0,
            "y": current_y,
            "w": TILE_SIZE,
            "h": TILE_SIZE,
        }
        current_y += TILE_SIZE

    # 4. Efectos animados (FX)
    fx_specs = [
        ("spark", 4, 12),
        ("dust", 4, 10),
        ("star", 4, 10),
    ]
    for fx_id, frames, fps in fx_specs:
        fx_imgs = [draw_fx_frame(fx_id, f) for f in range(frames)]
        rows.append(fx_imgs)
        config["fx"][fx_id] = {
            "x": 0,
            "y": current_y,
            "w": TILE_SIZE,
            "h": TILE_SIZE,
            "frames": frames,
            "fps": fps,
        }
        current_y += TILE_SIZE

    sheet_width = max_cols * TILE_SIZE
    sheet_height = current_y
    config["sheetWidth"] = sheet_width
    config["sheetHeight"] = sheet_height

    sheet = Image.new("RGBA", (sheet_width, sheet_height), (0, 0, 0, 0))
    for row_idx, frame_list in enumerate(rows):
        y = row_idx * TILE_SIZE
        for col_idx, frame_img in enumerate(frame_list):
            sheet.paste(frame_img, (col_idx * TILE_SIZE, y))

    sheet_path = "./assets/spritesheet.png"
    config_path = "./assets/sprites_config.json"

    sheet.save(sheet_path)
    with open(config_path, "w", encoding="utf-8") as f:
        json.dump(config, f, indent=2, ensure_ascii=False)

    print("==========================================")
    print("  BRIGADA DE SERVICIO - ASSETS GENERADOS  ")
    print("==========================================")
    print(f"Spritesheet: {sheet_path} ({sheet_width}x{sheet_height} px)")
    print(f"Config JSON: {config_path}")
    print(f"Personajes : {len(config['characters'])}")
    print(f"Objetos    : {len(config['objects'])}")
    print(f"Tiles      : {len(config['tiles'])}")
    print(f"Efectos FX : {len(config['fx'])}")


if __name__ == "__main__":
    main()