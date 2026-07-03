import io
import json
from datetime import datetime, timezone

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (
    HRFlowable,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

_FIT_COLORS = {
    "strong": colors.HexColor("#059669"),
    "maybe": colors.HexColor("#d97706"),
    "not_a_fit": colors.HexColor("#dc2626"),
}
_FIT_LABELS = {
    "strong": "STRONG FIT",
    "maybe": "MAYBE",
    "not_a_fit": "NOT A FIT",
}


def _styles():
    base = getSampleStyleSheet()
    return {
        "title": ParagraphStyle("title", parent=base["Title"], fontSize=20, spaceAfter=4),
        "meta": ParagraphStyle("meta", parent=base["Normal"], fontSize=9, textColor=colors.HexColor("#64748b"), spaceAfter=2),
        "h2": ParagraphStyle("h2", parent=base["Heading2"], fontSize=13, spaceBefore=14, spaceAfter=4, textColor=colors.HexColor("#0f172a")),
        "h3": ParagraphStyle("h3", parent=base["Heading3"], fontSize=10, spaceBefore=8, spaceAfter=2, textColor=colors.HexColor("#334155")),
        "body": ParagraphStyle("body", parent=base["Normal"], fontSize=9, leading=14, spaceAfter=4, textColor=colors.HexColor("#334155")),
        "small": ParagraphStyle("small", parent=base["Normal"], fontSize=8, leading=12, textColor=colors.HexColor("#64748b")),
        "bullet": ParagraphStyle("bullet", parent=base["Normal"], fontSize=9, leading=13, leftIndent=12, spaceAfter=2),
        "fit": ParagraphStyle("fit", parent=base["Normal"], fontSize=14, fontName="Helvetica-Bold", spaceAfter=6),
    }


def _divider():
    return HRFlowable(width="100%", thickness=0.5, color=colors.HexColor("#e2e8f0"), spaceAfter=6, spaceBefore=2)


def generate_evaluation_pdf(session, interview, evaluations, questions, candidate) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=20 * mm,
        rightMargin=20 * mm,
        topMargin=18 * mm,
        bottomMargin=18 * mm,
    )
    s = _styles()
    story = []

    # ── Header ──────────────────────────────────────────────────────────────
    story.append(Paragraph("Interview Evaluation Report", s["title"]))
    story.append(Paragraph(f"<b>Candidate:</b> {candidate.name} &nbsp;|&nbsp; {candidate.email}", s["meta"]))
    story.append(Paragraph(f"<b>Role:</b> {interview.title}", s["meta"]))
    completed = session.completed_at.strftime("%d %b %Y, %H:%M") if session.completed_at else "—"
    story.append(Paragraph(f"<b>Completed:</b> {completed} &nbsp;|&nbsp; <b>Session:</b> #{session.id}", s["meta"]))
    story.append(Spacer(1, 4 * mm))
    story.append(_divider())

    # ── Overall Assessment ───────────────────────────────────────────────────
    overall = next((e for e in evaluations if e.question_id is None), None)
    if overall:
        story.append(Paragraph("Overall Assessment", s["h2"]))
        fit_key = (overall.overall_fit or "").lower().replace(" ", "_")
        fit_color = _FIT_COLORS.get(fit_key, colors.grey)
        fit_label = _FIT_LABELS.get(fit_key, (overall.overall_fit or "").upper())
        fit_para = Paragraph(fit_label, ParagraphStyle("fit2", parent=s["fit"], textColor=fit_color))
        story.append(fit_para)

        if overall.executive_summary:
            story.append(Paragraph(overall.executive_summary, s["body"]))
        if overall.recommendation:
            story.append(Paragraph(f"<b>Recommendation:</b> {overall.recommendation}", s["body"]))

        # Global scores table
        gs_raw = overall.global_scores
        if gs_raw:
            try:
                gs = json.loads(gs_raw) if isinstance(gs_raw, str) else gs_raw
                story.append(Spacer(1, 3 * mm))
                story.append(Paragraph("Global Scores", s["h3"]))
                table_data = [["Dimension", "Score"]]
                dim_map = [
                    ("language_communication", "Language & Communication"),
                    ("logical_reasoning", "Logical Reasoning"),
                    ("attitude_mindset", "Attitude & Mindset"),
                    ("adaptability", "Adaptability"),
                ]
                for key, label in dim_map:
                    val = gs.get(key)
                    if val is not None:
                        table_data.append([label, f"{val}/10"])
                tbl = Table(table_data, colWidths=[110 * mm, 30 * mm])
                tbl.setStyle(TableStyle([
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#f1f5f9")),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 9),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
                    ("GRID", (0, 0), (-1, -1), 0.3, colors.HexColor("#e2e8f0")),
                    ("ALIGN", (1, 0), (1, -1), "CENTER"),
                    ("TOPPADDING", (0, 0), (-1, -1), 4),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ]))
                story.append(tbl)
            except Exception:
                pass

    # ── Per-Question Breakdown ───────────────────────────────────────────────
    per_q = [e for e in evaluations if e.question_id is not None]
    if per_q:
        story.append(Spacer(1, 2 * mm))
        story.append(_divider())
        story.append(Paragraph("Question Breakdown", s["h2"]))

        q_map = {q.id: q for q in questions}
        for i, ev in enumerate(sorted(per_q, key=lambda e: q_map.get(e.question_id, type("", (), {"order_index": 99})).order_index if e.question_id in q_map else 99)):
            q = q_map.get(ev.question_id)
            q_text = q.text if q else f"Question {ev.question_id}"
            story.append(Paragraph(f"Q{i + 1}: {q_text}", s["h3"]))

            score_color = "#059669" if (ev.score or 0) >= 8 else "#d97706" if (ev.score or 0) >= 5 else "#dc2626"
            score_str = f'<font color="{score_color}"><b>{ev.score}/10</b></font>' if ev.score is not None else "—"
            lang_str = f" &nbsp;|&nbsp; Language: <b>{ev.language_score}/10</b>" if ev.language_score is not None else ""
            story.append(Paragraph(f"Score: {score_str}{lang_str}", s["body"]))

            if ev.reasoning:
                story.append(Paragraph(ev.reasoning, s["body"]))
            if ev.language_assessment:
                story.append(Paragraph(f"<i>Language: {ev.language_assessment}</i>", s["small"]))

            strengths = []
            weaknesses = []
            try:
                strengths = json.loads(ev.strengths) if isinstance(ev.strengths, str) else (ev.strengths or [])
                weaknesses = json.loads(ev.weaknesses) if isinstance(ev.weaknesses, str) else (ev.weaknesses or [])
            except Exception:
                pass

            if strengths:
                story.append(Paragraph("<b>Strengths:</b>", s["body"]))
                for item in strengths:
                    story.append(Paragraph(f"+ {item}", s["bullet"]))
            if weaknesses:
                story.append(Paragraph("<b>Gaps:</b>", s["body"]))
                for item in weaknesses:
                    story.append(Paragraph(f"− {item}", s["bullet"]))

            if i < len(per_q) - 1:
                story.append(Spacer(1, 2 * mm))

    # ── Resume Alignment ─────────────────────────────────────────────────────
    if overall and overall.resume_alignment:
        try:
            ra = json.loads(overall.resume_alignment) if isinstance(overall.resume_alignment, str) else overall.resume_alignment
            story.append(Spacer(1, 2 * mm))
            story.append(_divider())
            story.append(Paragraph("Resume vs Interview", s["h2"]))
            if ra.get("probable_score") is not None:
                story.append(Paragraph(f"<b>Probable Score:</b> {ra['probable_score']}/10", s["body"]))
            if ra.get("alignment_summary"):
                story.append(Paragraph(ra["alignment_summary"], s["body"]))
            if ra.get("matches"):
                story.append(Paragraph("<b>Confirmed by interview:</b>", s["body"]))
                for m in ra["matches"]:
                    story.append(Paragraph(f"✓ {m}", s["bullet"]))
            if ra.get("gaps"):
                story.append(Paragraph("<b>Not demonstrated:</b>", s["body"]))
                for g in ra["gaps"]:
                    story.append(Paragraph(f"✗ {g}", s["bullet"]))
        except Exception:
            pass

    # ── Footer ───────────────────────────────────────────────────────────────
    story.append(Spacer(1, 6 * mm))
    story.append(_divider())
    generated = datetime.now(timezone.utc).strftime("%d %b %Y, %H:%M UTC")
    story.append(Paragraph(f"Generated on {generated} &nbsp;|&nbsp; Confidential", s["small"]))

    doc.build(story)
    return buf.getvalue()
