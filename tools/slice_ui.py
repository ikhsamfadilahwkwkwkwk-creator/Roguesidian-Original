"""Splits the 2-frame button sheets into single-frame PNGs so CSS border-image (9-slice) can use them.
Output: assets/rs/ui/css/{brass,cta}_{n,p}.png   Run from the repo root:  python3 tools/slice_ui.py"""
from PIL import Image
import os
ui = os.path.join(os.path.dirname(__file__), '..', 'assets', 'rs', 'ui'); out = os.path.join(ui, 'css'); os.makedirs(out, exist_ok=True)
for src, key in (('brass_btn.png', 'brass'), ('cta_primary.png', 'cta')):
    im = Image.open(os.path.join(ui, src)).convert('RGBA')
    for i, f in enumerate('np'):
        im.crop((i * 64, 0, i * 64 + 64, 24)).save(os.path.join(out, '%s_%s.png' % (key, f)))
print('ok')

# seamless 32x32 background tiles for full-screen panels (centre of each 9-slice, mirrored so edges always match)
for src, name in (('stone_panel.png', 'stone_tile.png'), ('ornate_modal.png', 'modal_tile.png')):
    c = Image.open(os.path.join(ui, src)).convert('RGBA').crop((16, 16, 32, 32)); t = Image.new('RGBA', (32, 32))
    t.paste(c, (0, 0)); t.paste(c.transpose(Image.FLIP_LEFT_RIGHT), (16, 0)); t.paste(c.transpose(Image.FLIP_TOP_BOTTOM), (0, 16)); t.paste(c.transpose(Image.ROTATE_180), (16, 16))
    t.save(os.path.join(out, name))
print('tiles ok')
