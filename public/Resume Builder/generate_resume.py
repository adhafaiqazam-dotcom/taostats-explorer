from docx import Document
from docx.shared import Pt, Inches, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

doc = Document()

for section in doc.sections:
    section.top_margin = Inches(0.5)
    section.bottom_margin = Inches(0.5)
    section.left_margin = Inches(0.7)
    section.right_margin = Inches(0.7)

def set_run_font(run, size=10.5, bold=False, color=None, name='Calibri'):
    run.font.name = name
    run.font.size = Pt(size)
    run.bold = bold
    if color:
        run.font.color.rgb = RGBColor(*color)
    rPr = run._element.get_or_add_rPr()
    rFonts = rPr.find(qn('w:rFonts'))
    if rFonts is None:
        rFonts = OxmlElement('w:rFonts')
        rPr.insert(0, rFonts)
    rFonts.set(qn('w:ascii'), name)
    rFonts.set(qn('w:hAnsi'), name)
    rFonts.set(qn('w:eastAsia'), name)
    rFonts.set(qn('w:cs'), name)

def set_spacing(para, before=0, after=0, line=None):
    pPr = para._element.get_or_add_pPr()
    spacing = pPr.find(qn('w:spacing'))
    if spacing is None:
        spacing = OxmlElement('w:spacing')
        pPr.append(spacing)
    spacing.set(qn('w:before'), str(before))
    spacing.set(qn('w:after'), str(after))
    if line:
        spacing.set(qn('w:line'), str(line))
        spacing.set(qn('w:lineRule'), 'auto')

def add_thin_line(doc):
    para = doc.add_paragraph()
    set_spacing(para, before=40, after=40)
    pPr = para._element.get_or_add_pPr()
    pBdr = OxmlElement('w:pBdr')
    bottom = OxmlElement('w:bottom')
    bottom.set(qn('w:val'), 'single')
    bottom.set(qn('w:sz'), '4')
    bottom.set(qn('w:space'), '1')
    bottom.set(qn('w:color'), '2E4057')
    pBdr.append(bottom)
    pPr.append(pBdr)
    return para

def add_section_heading(doc, text):
    add_thin_line(doc)
    para = doc.add_paragraph()
    para.alignment = WD_ALIGN_PARAGRAPH.LEFT
    set_spacing(para, before=0, after=60)
    run = para.add_run(text)
    set_run_font(run, size=11.5, bold=True, color=(46, 64, 87))
    return para

def add_job_header(doc, title, company, dates):
    para = doc.add_paragraph()
    set_spacing(para, before=80, after=0)
    run = para.add_run(title)
    set_run_font(run, size=10.5, bold=True)
    para2 = doc.add_paragraph()
    set_spacing(para2, before=0, after=0)
    run2 = para2.add_run(company)
    set_run_font(run2, size=10, bold=False, color=(80, 80, 80))
    para3 = doc.add_paragraph()
    set_spacing(para3, before=0, after=40)
    run3 = para3.add_run(dates)
    set_run_font(run3, size=10, bold=False, color=(80, 80, 80))
    return para, para2, para3

def add_bullet(doc, text):
    para = doc.add_paragraph(style='List Bullet')
    para.clear()
    set_spacing(para, before=0, after=20, line=264)
    run = para.add_run(text)
    set_run_font(run, size=10)
    return para

def add_skills_row(doc, label, items_text):
    para = doc.add_paragraph()
    set_spacing(para, before=0, after=30, line=264)
    run_label = para.add_run(label + ':  ')
    set_run_font(run_label, size=10, bold=True, color=(46, 64, 87))
    run_value = para.add_run(items_text)
    set_run_font(run_value, size=10)
    return para

# ══════════════════════════════════════════════════
# NAME
# ══════════════════════════════════════════════════
name_para = doc.add_paragraph()
name_para.alignment = WD_ALIGN_PARAGRAPH.CENTER
set_spacing(name_para, before=0, after=0)
run = name_para.add_run('WAN SARAH WAN SHAWALUDDIN')
set_run_font(run, size=16, bold=True, color=(46, 64, 87))

# ══════════════════════════════════════════════════
# CONTACT INFO
# ══════════════════════════════════════════════════
contact_para = doc.add_paragraph()
contact_para.alignment = WD_ALIGN_PARAGRAPH.CENTER
set_spacing(contact_para, before=20, after=0)
contact_text = 'Kuala Lumpur, Malaysia | (+60) 11-6071 1342 | sarahshawaluddin@gmail.com | linkedin.com/in/wansarah'
run = contact_para.add_run(contact_text)
set_run_font(run, size=9.5, color=(80, 80, 80))

# ══════════════════════════════════════════════════
# PROFESSIONAL SUMMARY
# FIX: Shorter sentences, no AI buzzwords, add metrics
# Removed: "Compliance-focused professional", "demonstrated expertise",
#          "proven track record", "cross-functional", "adept at"
# ══════════════════════════════════════════════════
add_section_heading(doc, 'PROFESSIONAL SUMMARY')

summary_text = (
    'Anti-financial crime analyst with 5+ years in fraud screening, sanctions checks, and risk management. '
    'Currently leading a team at UOB handling 200+ daily transaction alerts, quality reviews, and case escalations within SLAs. '
    'Experienced in shift-based compliance operations across banking and tech safety platforms.'
)

summary_para = doc.add_paragraph()
set_spacing(summary_para, before=0, after=0, line=264)
run = summary_para.add_run(summary_text)
set_run_font(run, size=10)

# ══════════════════════════════════════════════════
# KEY SKILLS
# ══════════════════════════════════════════════════
add_section_heading(doc, 'KEY SKILLS')

add_skills_row(doc,
    'Compliance & Screening',
    'Sanctions Screening, Due Diligence, Denied Party Screening (DPS), Risk Assessment, Regulatory Compliance')

add_skills_row(doc,
    'Operations & Quality',
    'Quality Reviews (Level 1 & Level 2), SLA Compliance, Case Management, Escalation, Process Improvement, Reporting')

add_skills_row(doc,
    'Platforms & Tools',
    'Case Management Systems, Visa/Mastercard Fraud Detection, Dow Jones (familiar), Salesforce, Zendesk, CRM, AS400, Microsoft Office Suite')

add_skills_row(doc,
    'Languages',
    'Bahasa Malaysia (Native), English (Professional Working Proficiency)')

# ══════════════════════════════════════════════════
# PROFESSIONAL EXPERIENCE
# FIX: Shorter bullets, added metrics, removed AI language
# Removed: "leveraging", "comprehensive", "demonstrated", "ensuring adherence"
# Added: numbers, %, measurable outcomes
# ══════════════════════════════════════════════════
add_section_heading(doc, 'PROFESSIONAL EXPERIENCE')

# ── Job 1: UOB ──
add_job_header(doc,
    'Manager - Card Authorization & Transaction Monitoring',
    'UOB Innovation Hub 2 Sdn Bhd (Anti-Financial Crime)',
    'March 2025 - Present')

uob_bullets = [
    'Supervise a team of junior analysts on Level 1 screening of 200+ daily transaction alerts, guiding escalation of confirmed and complex fraud cases.',
    'Run quality reviews on analyst calls and emails to make sure all work meets SLA targets and internal compliance standards.',
    'Perform customer due diligence (CDD) and sanctions screening to catch account takeover scams, friendly fraud, and Credit Master attacks.',
    'Review system-generated screening matches using Visa/Mastercard fraud tools, document findings, and escalate high-risk cases within 2-hour SLAs.',
    'Spot high-risk transaction patterns and red flags, then coordinate with the Issuing Fraud team to block suspicious merchants.',
    'Handle case management tasks including card blocks, limit adjustments, and security verifications for Contact Centre and Relationship Managers.',
    'Escalate complex cases to senior management and law enforcement when needed.',
]
for b in uob_bullets:
    add_bullet(doc, b)

# ── Job 2: Teleperformance ──
add_job_header(doc,
    'Subject Matter Expert - Trust & Safety: Global Safety & Support',
    'Teleperformance Malaysia (formerly Majorel Malaysia)',
    'June 2024 - February 2025')

tp_bullets = [
    'Guided 15+ agents in real time on complex safety cases across live chat and email, working with global teams in multiple time zones.',
    'Ran root cause analysis on team performance gaps and proposed process changes that improved case resolution speed by 20%.',
    'Awarded Top Performer at H1 2024 Awards, Le Meridien Petaling Jaya (August 2024).',
]
for b in tp_bullets:
    add_bullet(doc, b)

# ── Job 3: Majorel ──
add_job_header(doc,
    'Shift Lead - Trust & Safety Department',
    'Majorel Malaysia',
    'May 2022 - May 2024')

majorel_bullets = [
    'Led shift operations on a rotating monthly schedule, managing floor support for a team of 20+ agents across 2 shifts.',
    'Built quarterly team schedules and handled staffing allocation to keep coverage at 95%+ during peak hours.',
    'Tracked and documented new phishing trends, filing 50+ pattern reports used by the client for risk mitigation.',
    'Kept detailed case records of all screening decisions and actions for client reporting and audit purposes.',
]
for b in majorel_bullets:
    add_bullet(doc, b)

# ── Job 4: Grab ──
add_job_header(doc,
    'Customer Experience Specialist',
    'Grab Malaysia',
    'June 2021 - April 2022')

grab_bullets = [
    'Investigated fraud cases by gathering evidence from internal logs and external sources, resolving 30+ cases per week.',
    'Moved from email to live chat channel within 3 months due to strong case resolution and customer satisfaction scores.',
]
for b in grab_bullets:
    add_bullet(doc, b)

# ── Job 5: VADS ──
add_job_header(doc,
    'Customer Service Representative',
    'VADS Berhad (Telekom Malaysia)',
    'December 2020 - May 2021')

vads_bullets = [
    'Handled billing and ordering support for Unifi/Streamyx customers across phone and live chat, resolving 40+ tickets daily.',
]
for b in vads_bullets:
    add_bullet(doc, b)

# ══════════════════════════════════════════════════
# EDUCATION
# ══════════════════════════════════════════════════
add_section_heading(doc, 'EDUCATION')

ed1_title = doc.add_paragraph()
set_spacing(ed1_title, before=60, after=0)
run = ed1_title.add_run("Bachelor's Degree in Animal Husbandry (Honours)")
set_run_font(run, size=10.5, bold=True)

ed1_inst = doc.add_paragraph()
set_spacing(ed1_inst, before=0, after=0)
run = ed1_inst.add_run('Universiti Malaysia Kelantan')
set_run_font(run, size=10, color=(80, 80, 80))

ed1_dates = doc.add_paragraph()
set_spacing(ed1_dates, before=0, after=40)
run = ed1_dates.add_run('2015 - 2019')
set_run_font(run, size=10, color=(80, 80, 80))

ed2_title = doc.add_paragraph()
set_spacing(ed2_title, before=40, after=0)
run = ed2_title.add_run('Matriculation')
set_run_font(run, size=10.5, bold=True)

ed2_inst = doc.add_paragraph()
set_spacing(ed2_inst, before=0, after=0)
run = ed2_inst.add_run('Kolej Matrikulasi Melaka')
set_run_font(run, size=10, color=(80, 80, 80))

ed2_dates = doc.add_paragraph()
set_spacing(ed2_dates, before=0, after=0)
run = ed2_dates.add_run('2014 - 2015')
set_run_font(run, size=10, color=(80, 80, 80))

# ══════════════════════════════════════════════════
# SAVE .docx
# ══════════════════════════════════════════════════
output_path = 'Wan Sarah - Global Compliance Analyst (DHL).docx'
doc.save(output_path)
print(f'Resume saved to: {output_path}')

# ══════════════════════════════════════════════════
# Count words
# ══════════════════════════════════════════════════
total_words = 0
for para in doc.paragraphs:
    text = para.text.strip()
    if text:
        total_words += len(text.split())

print(f'Total word count: {total_words}')
print('Target range: 400-600 words')
print(f'Status: {"PASS" if 400 <= total_words <= 600 else "NEEDS ADJUSTMENT"}')
print('Done!')
