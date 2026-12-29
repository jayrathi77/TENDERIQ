"""Generate isolated fictional procurement fixtures without contacting a provider."""
from pathlib import Path
import pymupdf

out = Path(__file__).resolve().parents[1] / "samples" / "portfolio"
out.mkdir(exist_ok=True)
cases = [
 ("School Management System", 75, 2, 50000, "Warranty coverage is required for two years."),
 ("Road Construction Project", 500, 5, 600000, "Liquidated damages of 0.5% apply per week of delay."),
 ("Hospital Management Software", 150, 3, 90000, "An uptime SLA of 99.9% applies. Onsite support is mandatory."),
 ("IT Infrastructure Procurement", 200, 4, 120000, "MSME bidders with valid Udyam evidence may claim EMD exemption."),
 ("Solar Installation Project", None, 2, 25000, "Performance security of 5% is due before signing."),
]
guide = ["# Fictional evaluation cases", "", "Use a demo bidder with INR 200 lakh turnover in FY 2025-26, four years of experience and GST registration. Compare the two numeric criteria after confirming mandatory status and evidence. Exemptions trigger manual review. These are individual checks, not overall bid decisions.", "", "| File | Turnover (lakh) | Experience (years) | EMD (INR) | Expected numeric checks |","|---|---:|---:|---:|---|"]
for i, (name, turnover, years, emd, risk) in enumerate(cases, 1):
    lines = [f"TIQ-{i:02} / {name}", "1. Eligibility", "GST registration is mandatory.",
             f"Minimum experience: {years} years."]
    if turnover:
        lines.append(f"Minimum annual turnover in FY 2025-26: INR {turnover} lakh.")
    sections = [lines, ["2. Submission and contract terms", f"Earnest Money Deposit (EMD): INR {emd:,}.",
                 f"Submission deadline: 2030-06-{10+i} at 15:00 IST.", risk]]
    with pymupdf.open() as doc:
        for section in sections:
            page = doc.new_page()
            page.insert_text((44,55), "FICTIONAL SAMPLE   /   TENDERIQ", color=(0,.4,.35))
            for j, line in enumerate(section):
                page.insert_text((44,110+j*38),line,fontsize=14 if not j else 11)
        doc.save(out/f"case-{i}.pdf")
        if i == 5:
            with pymupdf.open() as scan:
                page = scan.new_page()
                page.insert_image(page.rect, pixmap=doc[0].get_pixmap(dpi=150))
                scan.save(out/"solar-scan.pdf")
    expected=["Both pass","Both fail","Both pass","Manual exemption review","Turnover unknown, experience passes"][i-1]
    guide.append(f"| case-{i}.pdf / {name} | {turnover or 'Unknown'} | {years} | {emd} | {expected} |")
with pymupdf.open() as doc:
    doc.new_page().insert_text((45,70),"FICTIONAL SAMPLE / TIQ-01 / Corrigendum 1\nSubmission deadline revised to 2030-06-21 at 15:00 IST.\nAll other conditions remain unchanged.")
    doc.save(out/"school-amendment.pdf")
guide.append("\nAsk about turnover on page 1 and EMD on page 2. The school amendment changes June 11 to June 21. Review it separately. The solar scan reproduces page 1 only.")
(out/"README.md").write_text("\n".join(guide),encoding="utf-8")
