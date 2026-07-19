"""Generates a realistic moving estimate to exercise document intake.

Deliberately a DIFFERENT company with a DIFFERENT price from any of our counterparties —
a document the customer already has from elsewhere, which is the actual use case.
"""

from PIL import Image, ImageDraw, ImageFont

img = Image.new("RGB", (900, 1150), "white")
d = ImageDraw.Draw(img)

try:
    h = ImageFont.truetype("arial.ttf", 34)
    b = ImageFont.truetype("arialbd.ttf", 24)
    f = ImageFont.truetype("arial.ttf", 22)
except OSError:
    h = b = f = ImageFont.load_default()

y = 50
d.text((50, y), "SUMMIT VAN LINES", font=h, fill="black")
y += 52
d.text((50, y), "Moving Estimate  -  Ref SVL-88214", font=f, fill="#444")
y += 60
d.line((50, y, 850, y), fill="#999", width=2)
y += 32

rows = [
    ("Customer", "J. Matlock"),
    ("Origin", "41 Prospect St, Cambridge, MA 02139"),
    ("", "3rd floor, no elevator"),
    ("Destination", "220 Bergen St, Brooklyn, NY 11217"),
    ("", "ground floor, elevator building"),
    ("Distance", "215 miles"),
    ("Home size", "2 bedroom apartment"),
    ("Requested date", "28 August 2026"),
    ("Stairs", "3 flights total"),
    ("Long carry", "approx. 120 ft from door to truck"),
    ("Parking", "Street parking, no permit held"),
    ("Special items", "1x upright piano, 1x 58in television"),
]

for k, v in rows:
    if k:
        d.text((50, y), k + ":", font=b, fill="black")
    d.text((320, y), v, font=f, fill="#222")
    y += 42

y += 20
d.line((50, y, 850, y), fill="#999", width=2)
y += 30
d.text((50, y), "Base estimate:", font=b, fill="black")
d.text((320, y), "$2,980.00", font=f, fill="#222")
y += 44
d.text((50, y), "NOT A BINDING ESTIMATE - subject to survey on the day.", font=f, fill="#aa0000")

img.save("test-quote.png")
print("wrote test-quote.png", img.size)
