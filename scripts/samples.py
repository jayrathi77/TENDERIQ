import json
from pathlib import Path
import pymupdf

root = Path(__file__).resolve().parents[1] / "samples"
questions = []
for name, amount, sector in [("Orchid", 2, "Construction"), ("Cedar", 3, "Electronics")]:
    facts = [
        (f"Minimum annual turnover is INR {amount} crore.", "What minimum revenue must the firm have?"),
        ("Submission deadline is 31 March 2028 at 16:00 IST.", "When must bids reach the buyer?"),
        ("The earnest money deposit (EMD) is INR 50,000.", "How much bid security is needed?"),
        ("ISO 9001 certification is mandatory.", "Is a quality certificate required?"),
        ("Payment is due within 30 days after acceptance.", "What are the payment terms?"),
        ("At least 4 years of industry experience are required.", "How long must the supplier have worked?"),
        ("Complete at least 3 similar projects before bidding.", "How many prior contracts must be completed?"),
        ("Mandatory documents include a signed declaration.", "What paperwork must be uploaded?"),
        ("GST registration is compulsory.", "Is GST registration required?"),
        ("The tender fee is INR 1,000.", "What fee is charged to apply?")]
    doc = pymupdf.open()
    for page, (text, question) in enumerate(facts, 1):
        p = doc.new_page()
        p.insert_text((55, 60), f"FICTIONAL   /   {name}   /   {sector}   /   {page}", fontsize=14)
        p.insert_text((55, 130), text, fontsize=12)
        assert text in p.get_text()
        questions.append(dict(tender=name, question=question, page=page, quote=text))
    doc.save(root / (name + ".pdf"))
    doc.close()
(root / "evaluation.json").write_text(json.dumps(questions, indent=2))
