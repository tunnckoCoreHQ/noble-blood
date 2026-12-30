"""Makes the three pictures of the tooth of the paper: python film/paper.py <folder>. It needs numpy, scipy and pillow."""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

for n in (1, 2, 3):
    r = np.random.default_rng(n)
    fine = gaussian_filter(r.standard_normal((1080, 1920)), 0.8)
    fine /= fine.std()
    wide = gaussian_filter(r.standard_normal((1080, 1920)), 14)
    wide /= wide.std()
    field = fine + 0.35 * wide
    light = np.clip((field - 1.7) * 0.30, 0, 0.34)  # where the ink did not take
    dark = np.clip((-field - 1.9) * 0.12, 0, 0.13)  # specks in the paper
    out = np.zeros((1080, 1920, 4), np.uint8)
    out[..., :3] = np.where((light > dark)[..., None], (250, 240, 226), (24, 10, 11))
    out[..., 3] = (np.maximum(light, dark) * 255).astype(np.uint8)
    Image.fromarray(out).save(f"{sys.argv[1]}/tooth-{n}.png")
