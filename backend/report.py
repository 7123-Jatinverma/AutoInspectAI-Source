import io, base64
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import ImageReader
from reportlab.lib.pagesizes import A4


def money(x):
    digits = str(round(x))
    tail = digits[-3:]
    head = digits[:-3]
    while head:
        tail = head[-2:] + "," + tail
        head = head[:-2]
    return "INR " + tail


def pdf(r):
    buf = io.BytesIO()
    c = Canvas(buf, pagesize=A4)

    def line(x, y, s, size=11, color="#152941", bold=False):
        c.setFillColor(color)
        c.setFont("Helvetica-Bold" if bold else "Helvetica", size)
        c.drawString(x, y, str(s))

    def page(title):
        c.setFillColor("#0b203b")
        c.rect(0, 747, 596, 96, fill=1, stroke=0)
        line(36, 802, "AutoInspect AI", 21, "white", True)
        line(36, 772, title, 13, "#70daff")
        line(380, 801, r["id"], 10, "white")
        line(380, 779, r["date"], 10, "white")
        line(
            36,
            24,
            "Private vehicle assessment   /   Historical CarDekho v3 listings",
            9,
        )
        line(530, 24, c.getPageNumber())

    page("Vehicle inspection report")
    v = r["vehicle"]
    line(36, 704, f"{v['year']}  {v['brand']} {v['model']}", 16, bold=True)
    line(
        36,
        675,
        f"{money(v['km'])[4:]} km   /   {v['fuel']}   /   {v['transmission']}   /   {v['owner']}   /   {r['segment']}",
    )
    line(
        36,
        653,
        f"Engine {v['engine'] or '-'} cc   /   Power {v['max_power'] or '-'} bhp",
    )
    for i, (k, s) in enumerate(
        [
            ("Baseline", money(r["price"])),
            ("Repair range", money(r["low"]) + " - " + money(r["high"])),
            ("Repair midpoint", money(r["cost"])),
            ("Adjusted range", money(r["min"]) + " - " + money(r["max"])),
            ("Adjusted midpoint", money(r["final"])),
            ("Value reduction", str(r["reduction"]) + "%"),
        ]
    ):
        y = 600 - i * 39
        line(36, y, k)
        line(220, y, s, 14, "#006e69", True)
    line(
        36,
        353,
        f"{r['model']}    /    YOLO11m (shanexf)    /    {len(r['photos'])} photos    /    {len(r['items'])} accepted findings",
    )
    line(36, 318, "Interpretation and limitations", 13, bold=True)
    for i, s in enumerate(
        [
            "Historical baseline, not a pristine or live market price. Adjusted value subtracts repair costs.",
            "Ranges are illustrative. Parts, workshop, location and vehicle affect actual costs.",
            "Severity approximates visible box area and class. Review repeated findings across views.",
            "Boxes show raw proposals. Only accepted rows count. A quote replaces the total range.",
            "No detections cannot prove absence of damage. Internal and structural faults are unassessed.",
            "Arrange an in-person inspection before purchase.",
            "Workshop override: "
            + (money(r["quote"]) if r["quote"] is not None else "None"),
        ]
    ):
        line(36, 287 - i * 22, s, 10)
    for i, p in enumerate(r["photos"]):
        c.showPage()
        page(
            f"Photo {i + 1}   /   Original and detector output   /   threshold {p['threshold']:.0%}"
        )
        for j, k in enumerate(["original", "annotated"]):
            c.drawImage(
                ImageReader(io.BytesIO(base64.b64decode(p[k]))),
                34 + j * 268,
                470,
                258,
                250,
                preserveAspectRatio=True,
            )
        y = 430
        for row in [x for x in r["items"] if x["photo"] == i]:
            if y < 65:
                c.showPage()
                page("Accepted findings continued")
                y = 690
            line(
                36,
                y,
                f"#{row['index'] + 1}   {row['name']}   {row['score']:.1%}   {row['level']}",
            )
            line(320, y, money(row["low"]) + " - " + money(row["high"]))
            y -= 23
        if y == 430:
            line(36, y, "No accepted findings in this view.")
    c.save()
    return buf.getvalue()
