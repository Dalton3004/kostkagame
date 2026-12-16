"""BRIGADA DE SERVICIO — spritesheet.

Carga los personajes de ./raw_chars/ (grilla 4x5, fondo magenta #FF00FF),
les saca el chroma, los alinea y los empaqueta con objetos, tiles y FX.

    pip install pillow numpy
    python python/generate_sprites.py
"""

import json
import statistics
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

TILE_SIZE = 64
BASE_SIZE = 32
OUTLINE = (26, 22, 38, 255)

# Editá esta lista. `file` se busca en ./raw_chars/ (.png, .jpg, .jpeg o .webp).
# Si el archivo no está, ese personaje se dibuja con el generador procedural
# y el script sigue. Specialty válida:
#   panel_electrico, pared_rota, banco, sonido, mancha, mesa_mate
#
# Para sumar alguien: copiá un bloque y dejá el sheet como char_4.png (o .jpg).
# Un archivo extra char_N.* que no figure acá también entra solo, con rol genérico.
CUSTOM_CHARS = [
    {
        "id": "char_1",
        "file": "char_1.jpg",
        "name": "Cata",
        "role": "Pintura y Arte",
        "specialty": "pared_rota",
    },
    {
        "id": "char_2",
        "file": "char_2.jpg",
        "name": "Feli",
        "role": "Sonido y Luces",
        "specialty": "sonido",
    },
    {
        "id": "char_3",
        "file": "char_3.jpg",
        "name": "Mati",
        "role": "Electricista",
        "specialty": "panel_electrico",
    },
    {
        "id": "char_4",
        "file": "char_4.jpg",
        "name": "Pili Villa",
        "role": "Logística y Bancos",
        "specialty": "banco",
    },
    {
        "id": "char_5",
        "file": "char_5.png",
        "name": "Iri",
        "role": "Limpieza Express",
        "specialty": "mancha",
    },
    {
        "id": "char_6",
        "file": "char_6.jpeg",
        "name": "Gero Baroni",
        "role": "Mate y Ánimo",
        "specialty": "mesa_mate",
    },
    {
        "id": "char_7",
        "file": "char_7.jpeg",
        "name": "Pato",
        "role": "Carpintería y Obra",
        "specialty": "banco",
    },
]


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


# Paleta del generador procedural. Se usa solo si falta el archivo de ese
# personaje (o si el sheet no se puede leer). El disfraz sigue a `specialty`.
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



# ---------------------------------------------------------------------------
# Pipeline: spritesheets custom (raw_chars/) + fallback procedural
# ---------------------------------------------------------------------------

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "raw_chars"
ASSETS_DIR = ROOT / "assets"

GRID_COLS = 4
GRID_ROWS = 5
# y_bottom = 60 y centro X = 32: los pies no saltan entre frames.
Y_BOTTOM = 60
X_CENTER = 32
TARGET_HEIGHT = 56

ANIM_SPECS = (
    ("idle", 4, 6),
    ("walk_down", 4, 10),
    ("walk_up", 4, 10),
    ("walk_side", 4, 10),
    ("action", 4, 12),
)

SPECIALTIES = (
    "panel_electrico",
    "pared_rota",
    "banco",
    "sonido",
    "mancha",
    "mesa_mate",
)

ROLE_BY_SPECIALTY = {
    "panel_electrico": "Electricista",
    "pared_rota": "Pintura y Arte",
    "banco": "Logística y Bancos",
    "sonido": "Sonido y Luces",
    "mancha": "Limpieza Express",
    "mesa_mate": "Mate y Ánimo",
}

IMAGE_EXTS = (".png", ".jpg", ".jpeg", ".webp")

# Chroma #FF00FF. JPEG no es magenta puro: distancia + flood desde el borde.
MAGENTA_HARD_DIST = 95.0
MAGENTA_SOFT_DIST = 170.0


def flood_from_edges(candidate):
    """Píxeles de `candidate` conectados (4-vecinos) al borde de la celda."""
    height, width = candidate.shape
    if height == 0 or width == 0:
        return candidate.copy()
    bg = np.zeros((height, width), dtype=bool)
    bg[0, :] = candidate[0, :]
    bg[-1, :] = candidate[-1, :]
    bg[:, 0] = candidate[:, 0]
    bg[:, -1] = candidate[:, -1]
    for _ in range(height + width + 2):
        dil = bg.copy()
        dil[1:] |= bg[:-1]
        dil[:-1] |= bg[1:]
        dil[:, 1:] |= bg[:, :-1]
        dil[:, :-1] |= bg[:, 1:]
        new = dil & candidate
        if np.array_equal(new, bg):
            break
        bg = new
    return bg


def chroma_key_cell(cell):
    """RGBA sin fondo magenta y sin halo rosa en el contorno."""
    rgba = np.asarray(cell.convert("RGBA"), dtype=np.float32)
    red = rgba[..., 0]
    green = rgba[..., 1]
    blue = rgba[..., 2]
    src_alpha = rgba[..., 3]
    dist = np.sqrt((red - 255.0) ** 2 + green ** 2 + (blue - 255.0) ** 2)
    magenta_excess = np.minimum(red, blue) - green

    hard = (src_alpha <= 12.0) | (dist <= MAGENTA_HARD_DIST) | (
        (magenta_excess >= 70.0)
        & (green <= 70.0)
        & (red >= 115.0)
        & (blue >= 115.0)
        & (np.abs(red - blue) <= 65.0)
    )
    soft = hard | (dist <= MAGENTA_SOFT_DIST) | (
        (magenta_excess >= 28.0)
        & (green <= 85.0)
        & (red >= 115.0)
        & (blue >= 115.0)
        & (np.abs(red - blue) <= 55.0)
        & (green < np.minimum(red, blue) * 0.68)
    )
    background = flood_from_edges(soft) | hard
    keep = ~background

    spill = np.clip(magenta_excess, 0.0, None)
    edge = np.zeros(keep.shape, dtype=bool)
    edge[1:] |= background[:-1]
    edge[:-1] |= background[1:]
    edge[:, 1:] |= background[:, :-1]
    edge[:, :-1] |= background[:, 1:]
    edge &= keep

    ring = edge.copy()
    ring[1:] |= edge[:-1]
    ring[:-1] |= edge[1:]
    ring[:, 1:] |= edge[:, :-1]
    ring[:, :-1] |= edge[:, 1:]
    ring &= keep

    strength = np.zeros(spill.shape, dtype=np.float32)
    strength[edge] = 1.0
    strength[ring & ~edge] = 0.72
    interior = (
        keep
        & ~ring
        & (spill > 16.0)
        & (np.abs(red - blue) < 35.0)
        & ((green + 8.0) < np.minimum(red, blue))
    )
    strength[interior] = 0.6

    red_out = np.clip(red - spill * strength, 0.0, 255.0)
    blue_out = np.clip(blue - spill * strength, 0.0, 255.0)

    # Si el borde sigue rosa después del despill, se descarta (no queda halo).
    still_pink = (
        edge
        & ((np.minimum(red_out, blue_out) - green) > 36.0)
        & (green < 48.0)
        & (red_out > 70.0)
        & (blue_out > 70.0)
    )
    alpha = np.where(keep & ~still_pink, src_alpha, 0.0)
    out = np.dstack([red_out, green, blue_out, alpha]).astype(np.uint8)
    return np.ascontiguousarray(out)


def content_bbox(arr, thr=16):
    ys, xs = np.nonzero(arr[..., 3] > thr)
    if xs.size == 0:
        return None
    return int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())


def _frame_sizes(frames):
    sizes = []
    for arr in frames:
        box = content_bbox(arr)
        if box is None:
            sizes.append((0, 0))
        else:
            sizes.append((box[2] - box[0] + 1, box[3] - box[1] + 1))
    return sizes


def _frames_fit(sizes, scale):
    for width, height in sizes:
        if width <= 0 or height <= 0:
            continue
        new_w = max(1, int(round(width * scale)))
        new_h = max(1, int(round(height * scale)))
        paste_x = int(round(X_CENTER - new_w / 2.0))
        paste_y = int(round(Y_BOTTOM - new_h))
        if paste_x < 0 or paste_y < 0:
            return False
        if paste_x + new_w > TILE_SIZE or paste_y + new_h > TILE_SIZE:
            return False
    return True


def uniform_scale(frames):
    """Una sola escala por personaje: la altura de idle queda en ~56 px."""
    sizes = _frame_sizes(frames)
    idle_h = [height for _w, height in sizes[:GRID_COLS] if height > 0]
    all_h = [height for _w, height in sizes if height > 0]
    if not all_h:
        return 1.0
    ref = float(statistics.median(idle_h or all_h))
    scale = TARGET_HEIGHT / ref if ref else 1.0
    for _ in range(10):
        if _frames_fit(sizes, scale):
            return scale
        scale *= 0.97
    return scale


def scale_to_tile(arr, scale):
    """Escala con NEAREST, centra en X y apoya los pies en Y_BOTTOM."""
    tile = Image.new("RGBA", (TILE_SIZE, TILE_SIZE), (0, 0, 0, 0))
    box = content_bbox(arr)
    if box is None or scale <= 0:
        return tile
    x0, y0, x1, y1 = box
    crop = np.ascontiguousarray(arr[y0 : y1 + 1, x0 : x1 + 1])
    crop_h, crop_w = crop.shape[:2]
    new_w = max(1, int(round(crop_w * scale)))
    new_h = max(1, int(round(crop_h * scale)))
    sprite = Image.fromarray(crop, "RGBA").resize((new_w, new_h), Image.Resampling.NEAREST)
    paste_x = int(round(X_CENTER - new_w / 2.0))
    paste_y = int(round(Y_BOTTOM - new_h))
    tile.paste(sprite, (paste_x, paste_y), sprite)
    return tile


def load_custom_rows(path):
    with Image.open(path) as image:
        sheet = image.convert("RGBA")
        sheet.load()
    width, height = sheet.size
    keyed = []
    for row in range(GRID_ROWS):
        for col in range(GRID_COLS):
            x0 = int(round(col * width / GRID_COLS))
            x1 = int(round((col + 1) * width / GRID_COLS))
            y0 = int(round(row * height / GRID_ROWS))
            y1 = int(round((row + 1) * height / GRID_ROWS))
            keyed.append(chroma_key_cell(sheet.crop((x0, y0, x1, y1))))
    filled = sum(1 for arr in keyed if content_bbox(arr) is not None)
    if filled < 12:
        raise ValueError(f"{path.name}: solo {filled}/20 celdas tienen personaje (se espera grilla 4x5)")
    scale = uniform_scale(keyed)
    rows = []
    for row in range(GRID_ROWS):
        chunk = keyed[row * GRID_COLS : (row + 1) * GRID_COLS]
        rows.append([scale_to_tile(arr, scale) for arr in chunk])
    return rows, scale, filled


def fallback_visual(entry):
    by_specialty = {spec["specialty"]: spec for spec in CHARACTERS_SPEC}
    by_id = {spec["id"]: spec for spec in CHARACTERS_SPEC}
    source = by_specialty.get(entry["specialty"]) or by_id.get(entry["id"]) or CHARACTERS_SPEC[0]
    visual = dict(source)
    visual["id"] = entry["id"]
    visual["name"] = entry["name"]
    visual["role"] = entry["role"]
    visual["specialty"] = entry["specialty"]
    return visual


def render_procedural_rows(entry):
    visual = fallback_visual(entry)
    rows = []
    for anim_name, count, _fps in ANIM_SPECS:
        rows.append([draw_character_frame(visual, anim_name, index) for index in range(count)])
    return rows


def resolve_raw_file(file_field):
    if not RAW_DIR.is_dir():
        return None
    direct = RAW_DIR / file_field
    if direct.is_file():
        return direct
    stem = Path(file_field).stem.lower()
    matches = [
        path
        for path in RAW_DIR.iterdir()
        if path.is_file() and path.suffix.lower() in IMAGE_EXTS and path.stem.lower() == stem
    ]
    if not matches:
        return None
    rank = {".png": 0, ".webp": 1, ".jpg": 2, ".jpeg": 3}
    matches.sort(key=lambda path: rank.get(path.suffix.lower(), 9))
    return matches[0]


def extend_roster(roster):
    """Si aparece otro char_N.png/jpg en raw_chars/, entra solo al sheet."""
    if not RAW_DIR.is_dir():
        return list(roster)
    used_ids = {entry["id"] for entry in roster}
    used_stems = set()
    for entry in roster:
        used_stems.add(Path(entry["file"]).stem.lower())
        used_stems.add(entry["id"].lower())
    extras = []
    for path in sorted(RAW_DIR.iterdir(), key=lambda item: item.name.lower()):
        if not path.is_file() or path.suffix.lower() not in IMAGE_EXTS:
            continue
        if path.stem.lower() in used_stems:
            continue
        extras.append(path)
    used_specs = {entry["specialty"] for entry in roster}
    cycle = [name for name in SPECIALTIES if name not in used_specs] or list(SPECIALTIES)
    extended = list(roster)
    for index, path in enumerate(extras):
        specialty = cycle[index % len(cycle)]
        stem = path.stem
        char_id = stem if stem not in used_ids else f"{stem}_{index + 1}"
        if stem.lower().startswith("char_"):
            suffix = stem.split("_", 1)[-1]
            name = f"Personaje {suffix}"
        else:
            name = stem.replace("_", " ").strip().title() or stem
        print(
            f"  + {path.name} no está en CUSTOM_CHARS → {char_id} / {specialty}. "
            "Edita la lista para fijar nombre y rol."
        )
        extended.append(
            {
                "id": char_id,
                "file": path.name,
                "name": name,
                "role": ROLE_BY_SPECIALTY.get(specialty, "Brigada"),
                "specialty": specialty,
            }
        )
        used_ids.add(char_id)
        used_stems.add(stem.lower())
    return extended


def build_character(entry):
    path = resolve_raw_file(entry.get("file", ""))
    if path is None:
        print(f"  · {entry['id']}: falta {entry.get('file')} en raw_chars/ — fallback procedural")
        return render_procedural_rows(entry), "procedural"
    try:
        rows, scale, filled = load_custom_rows(path)
    except Exception as exc:
        print(f"  · {entry['id']}: no se pudo leer {entry.get('file')} ({exc}) — fallback procedural")
        return render_procedural_rows(entry), "procedural"
    print(f"  · {entry['id']}: {path.name}  escala {scale:.4f}  celdas {filled}/20")
    return rows, "custom"


def checkerboard(width, height, cell=16):
    image = np.empty((height, width, 4), dtype=np.uint8)
    ys, xs = np.indices((height, width))
    mask = ((xs // cell) + (ys // cell)) & 1
    image[mask == 0] = (255, 255, 255, 255)
    image[mask == 1] = (198, 198, 198, 255)
    return Image.fromarray(image, "RGBA")


def save_debug_preview(items, path):
    """idle + action de cada personaje, sobre cuadriculado gris/blanco."""
    if not items:
        return
    zoom = 3
    tile = TILE_SIZE * zoom
    pad = 16
    label_h = 26
    gap = 20
    row_h = label_h + tile + 16
    width = pad * 2 + 8 * tile + gap
    height = pad * 2 + len(items) * row_h
    sheet = checkerboard(width, height, cell=12)
    draw = ImageDraw.Draw(sheet)
    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 16)
    except OSError:
        font = ImageFont.load_default()
    for index, item in enumerate(items):
        top = pad + index * row_h
        draw.text(
            (pad, top),
            f"{item['name']}  ·  {item['role']}  ·  {item['source']}   idle          action",
            fill=(28, 28, 28, 255),
            font=font,
        )
        origin_y = top + label_h
        frames = list(item["rows"][0]) + list(item["rows"][4])
        for frame_index, frame in enumerate(frames):
            origin_x = pad + frame_index * tile
            if frame_index >= 4:
                origin_x += gap
            line_y = origin_y + Y_BOTTOM * zoom
            draw.line([(origin_x, line_y), (origin_x + tile - 1, line_y)], fill=(37, 99, 235, 220))
            enlarged = frame.resize((tile, tile), Image.Resampling.NEAREST)
            sheet.paste(enlarged, (origin_x, origin_y), enlarged)
    sheet.save(path)


def magenta_residue(rows):
    """Píxeles opacos que siguen siendo magenta evidente."""
    count = 0
    for row in rows:
        for image in row:
            arr = np.asarray(image)
            opaque = arr[..., 3] > 200
            if not opaque.any():
                continue
            red = arr[..., 0].astype(np.int16)
            green = arr[..., 1].astype(np.int16)
            blue = arr[..., 2].astype(np.int16)
            excess = np.minimum(red, blue) - green
            bad = opaque & (excess > 45) & (green < 40) & (red > 90) & (blue > 90)
            count += int(bad.sum())
    return count


def validate_roster(roster):
    required = ("id", "file", "name", "role", "specialty")
    seen = set()
    for entry in roster:
        missing = [key for key in required if key not in entry]
        if missing:
            raise SystemExit(f"CUSTOM_CHARS incompleto ({entry}): falta {missing}")
        if entry["id"] in seen:
            raise SystemExit(f"id repetido en CUSTOM_CHARS: {entry['id']}")
        seen.add(entry["id"])
        if entry["specialty"] not in SPECIALTIES:
            print(f"  aviso: {entry['id']} usa specialty desconocida '{entry['specialty']}'")


def main():
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    RAW_DIR.mkdir(parents=True, exist_ok=True)

    for _name, count, _fps in ANIM_SPECS:
        if count != GRID_COLS:
            raise SystemExit("Cada animación del sheet custom tiene 4 frames (una fila de la grilla).")

    roster = extend_roster(CUSTOM_CHARS)
    validate_roster(roster)

    all_rows = []
    debug_items = []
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
    print("Personajes")
    for entry in roster:
        rows, source = build_character(entry)
        char_id = entry["id"]
        config["characters"][char_id] = {
            "name": entry["name"],
            "role": entry["role"],
            "specialty": entry["specialty"],
            "animations": {},
        }
        for (anim_name, frames, fps), row_imgs in zip(ANIM_SPECS, rows):
            all_rows.append(row_imgs)
            config["characters"][char_id]["animations"][anim_name] = {
                "x": 0,
                "y": current_y,
                "w": TILE_SIZE,
                "h": TILE_SIZE,
                "frames": frames,
                "fps": fps,
            }
            current_y += TILE_SIZE
        debug_items.append(
            {
                "name": entry["name"],
                "role": entry["role"],
                "source": source,
                "rows": rows,
            }
        )

    objects_spec = [
        ("banco", 1, 1, 1, 1),
        ("panel_electrico", 2, 6, 1, 1),
        ("mancha", 1, 1, 1, 1),
        ("pared_rota", 1, 1, 1, 1),
        ("sonido", 2, 4, 1, 1),
        ("mesa_mate", 2, 4, 2, 4),
    ]
    for obj_id, broken_frames, broken_fps, fixed_frames, fixed_fps in objects_spec:
        broken_imgs = [draw_object_frame(obj_id, "broken", frame) for frame in range(broken_frames)]
        all_rows.append(broken_imgs)
        broken_y = current_y
        current_y += TILE_SIZE

        fixed_imgs = [draw_object_frame(obj_id, "fixed", frame) for frame in range(fixed_frames)]
        all_rows.append(fixed_imgs)
        fixed_y = current_y
        current_y += TILE_SIZE

        config["objects"][obj_id] = {
            "broken": {
                "x": 0,
                "y": broken_y,
                "w": TILE_SIZE,
                "h": TILE_SIZE,
                "frames": broken_frames,
                "fps": broken_fps,
            },
            "fixed": {
                "x": 0,
                "y": fixed_y,
                "w": TILE_SIZE,
                "h": TILE_SIZE,
                "frames": fixed_frames,
                "fps": fixed_fps,
            },
        }

    tile_ids = [
        "floor_wood",
        "floor_tile",
        "carpet_red",
        "wall_brick",
        "wall_window",
        "altar",
        "door",
    ]
    for tile_id in tile_ids:
        all_rows.append([draw_tile(tile_id)])
        config["tiles"][tile_id] = {
            "x": 0,
            "y": current_y,
            "w": TILE_SIZE,
            "h": TILE_SIZE,
        }
        current_y += TILE_SIZE

    fx_specs = [
        ("spark", 4, 12),
        ("dust", 4, 10),
        ("star", 4, 10),
    ]
    for fx_id, frames, fps in fx_specs:
        fx_imgs = [draw_fx_frame(fx_id, frame) for frame in range(frames)]
        all_rows.append(fx_imgs)
        config["fx"][fx_id] = {
            "x": 0,
            "y": current_y,
            "w": TILE_SIZE,
            "h": TILE_SIZE,
            "frames": frames,
            "fps": fps,
        }
        current_y += TILE_SIZE

    max_cols = 4
    sheet_width = max_cols * TILE_SIZE
    sheet_height = current_y
    config["sheetWidth"] = sheet_width
    config["sheetHeight"] = sheet_height

    expected_keys = ["tileSize", "sheetWidth", "sheetHeight", "characters", "objects", "tiles", "fx"]
    if list(config.keys()) != expected_keys:
        raise SystemExit(f"Contrato JSON inválido: {list(config.keys())}")
    if config["tileSize"] != 64:
        raise SystemExit("tileSize debe ser 64")

    sheet = Image.new("RGBA", (sheet_width, sheet_height), (0, 0, 0, 0))
    for row_idx, frame_list in enumerate(all_rows):
        y = row_idx * TILE_SIZE
        for col_idx, frame_img in enumerate(frame_list):
            if frame_img.size != (TILE_SIZE, TILE_SIZE):
                raise SystemExit(f"Frame {frame_img.size} no es {TILE_SIZE}x{TILE_SIZE}")
            sheet.paste(frame_img, (col_idx * TILE_SIZE, y))

    sheet_path = ASSETS_DIR / "spritesheet.png"
    config_path = ASSETS_DIR / "sprites_config.json"
    debug_path = ASSETS_DIR / "debug_preview.png"

    sheet.save(sheet_path)
    with config_path.open("w", encoding="utf-8") as handle:
        json.dump(config, handle, indent=2, ensure_ascii=False)
        handle.write("\n")

    custom_only = [frame for item in debug_items if item["source"] == "custom" for frame in item["rows"]]
    residue = magenta_residue(custom_only)
    save_debug_preview(debug_items, debug_path)

    print("==========================================")
    print("  BRIGADA DE SERVICIO - ASSETS GENERADOS  ")
    print("==========================================")
    print(f"Spritesheet: {sheet_path} ({sheet_width}x{sheet_height} px)")
    print(f"Config JSON: {config_path}")
    print(f"Debug      : {debug_path}")
    print(f"Personajes : {len(config['characters'])}")
    print(f"Objetos    : {len(config['objects'])}")
    print(f"Tiles      : {len(config['tiles'])}")
    print(f"Efectos FX : {len(config['fx'])}")
    print(f"Halo magenta restante (custom): {residue} px")
    if residue:
        print("  aviso: quedó algún píxel rosa; revisá debug_preview.png")


if __name__ == "__main__":
    main()
