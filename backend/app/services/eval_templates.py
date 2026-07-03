"""Role-specific evaluation prompt templates, selected by job title keyword matching."""

from dataclasses import dataclass


@dataclass
class EvalTemplate:
    role_label: str
    scoring_criteria: str   # injected into per-question score_answer prompt
    fit_definitions: str    # injected into overall_fit prompt


# ---------------------------------------------------------------------------
# Shared blocks injected into every template
# ---------------------------------------------------------------------------

_LANGUAGE_BLOCK = """\
Language Proficiency (CEFR B2+/C1 standard — evaluate every answer):
- Coherence & Directness (40%): Is the answer targeted and on-point, or buried in filler and circular rambling? Penalise heavy reliance on empty phrases ("like", "you know", "basically", "sort of").
- Syntactic Structure (25%): Does the candidate use natural compound and complex sentences, or fragmented child-like single-clause phrasing?
- Lexical Diversity (20%): Does the candidate use professional and industry-relevant vocabulary naturally (e.g. "optimise", "mitigate", "streamline", "leverage"), or fall back on highly repetitive basic words?
- Grammatical Precision (15%): Correct subject-verb agreement and accurate tense use when referencing past projects or hypotheticals.
Assign a language_score (1–10) and write one sentence for language_assessment."""

_GLOBAL_DIMENSIONS_BLOCK = """\
Evaluate these four universal dimensions across the answer:
1. Language & Communication — clarity, logical structure, direct answering of the prompt.
2. Logical Reasoning & Problem Solving — first-principles thinking, structured breakdown under pressure.
3. Attitude & Professional Mindset — ownership mindset, coachability, enthusiasm, emotional intelligence.
4. Adaptability & Tech Comfort — agility when responding to unexpected scenario pivots."""

_SCORING_BANDS = """\
Scoring bands (apply to the role-specific score):
1–3 = Weak:      vague or off-topic, no concrete evidence, no structured thinking
4–6 = Adequate:  covers basics but stays high-level, limited real-world evidence
7–9 = Strong:    concrete examples, clear reasoning, demonstrates real experience
10  = Exceptional: unusually deep insight, nuanced trade-off thinking, stands out clearly"""


# ---------------------------------------------------------------------------
# Role-specific execution pillars
# ---------------------------------------------------------------------------

_ENGINEERING_PILLARS = """\
Role-Specific Execution Pillars (Engineering — Software / Cloud / AI / Data / Security):
1. System Architectural Thinking: Ability to design scalable, secure, and reliable systems with active cloud and infrastructure awareness.
2. Problem Decomposition: How efficiently they break down a complex algorithmic or data problem into manageable, logical components.
3. Security & Optimisation Guardrails: Instincts regarding data privacy, code optimisation, performance bottlenecks, and security compliance.
4. Technical Modernity & AI Comfort: Active awareness of modern stacks, LLM integrations, CI/CD pipelines, and leveraging AI tools in engineering workflows.
5. Debugging & Root Cause Analysis: A methodological, structured approach to isolating and rectifying failures within a distributed environment."""

_ENGINEERING_SCORING_EXTRA = """\
For AI / RAG / ML questions additionally look for:
- RAG & Retrieval: chunking strategies, embedding models, dense/sparse/hybrid retrieval, re-ranking — beyond "I used LangChain".
- Vector DB trade-offs: Pinecone, Weaviate, pgvector, Chroma, Qdrant — naming and comparing tools.
- Model understanding: context windows, embedding vs generation model selection, when RAG is or isn't appropriate.
- Evaluation: retrieval relevance, answer faithfulness, end-to-end evals."""

_BA_PILLARS = """\
Role-Specific Execution Pillars (Business Analysis):
1. Requirement Elicitation & Clarity: Ability to translate highly ambiguous business requests into crisp, actionable technical specifications.
2. Process Mapping & Optimisation: Capability to visualise, critique, and streamline complex business workflows to eliminate operational drag.
3. Data-Driven Decision Making: Ability to identify key performance metrics and leverage raw data to back up strategic recommendations.
4. Stakeholder Empathy & Translation: Skill in effectively bridging the communication gap between non-technical business units and engineering teams.
5. Scope Management & Prioritisation: Sharpness in identifying creeping scope and evaluating critical MVP features versus nice-to-have requests."""

_PM_PILLARS = """\
Role-Specific Execution Pillars (Project Management):
1. Delivery Methodology Knowledge: Practical execution capability across Agile, Scrum, Kanban, and hybrid frameworks in technical deployments.
2. Risk Mitigation & Contingency Planning: Proactive identification of project bottlenecks (resource constraints, technical debt, dependencies) and handling blockers.
3. Resource & Timeline Management: Ability to estimate effort, plan sprints, manage resource allocations, and protect core team velocity.
4. Conflict Resolution & Alignment: Balancing and managing competing priorities among internal stakeholders, clients, and technical teams.
5. Value Realisation: Relentless focus on tracking project health through high-impact outcomes and milestones rather than just crossing off tasks."""

_HR_PILLARS = """\
Role-Specific Execution Pillars (Human Resources):
1. Talent Acquisition Strategy: Ability to identify high-potential technical talent and look beyond superficial buzzwords on a CV.
2. Culture & Retention Safeguarding: Clear understanding of indicators that drive employee engagement, prevent burnout, and manage performance issues early.
3. Conflict Management & Mediation: De-escalating internal team friction impartially while protecting professional boundaries and company culture.
4. HR Operational Execution: Strong understanding of modern HRMS systems, seamless onboarding flows, compliance, and structured reviews.
5. Employer Branding & Value Alignment: Ability to project company values outward and accurately represent organisational culture to high-tier candidates."""

_SALES_PILLARS = """\
Role-Specific Execution Pillars (Sales & Business Development):
1. Consultative Selling & Discovery: Ability to ask deep discovery questions to uncover concrete client pain points rather than just pitching a feature list.
2. Tech Stack Fluency: Comfort talking high-level Cloud, ERP, AI, and Security solutions without needing a solution engineer in every meeting.
3. Objection Handling & Resilience: Reading and navigating client hesitation, budget boundaries, or competitor lock-ins smoothly.
4. Value Quantification: Translating a technical platform or professional service into tangible ROI, cost savings, or clear operational efficiencies.
5. Pipeline & Account Discipline: A structured approach to lead qualification, follow-ups, and managing short versus long enterprise sales cycles."""

_MARKETING_PILLARS = """\
Role-Specific Execution Pillars (Marketing):
1. Growth & Demand Generation Mechanics: Understanding of inbound/outbound strategies, account-based marketing (ABM), and lead conversion funnels.
2. Technical Copywriting & Messaging: Taking complex technical concepts and turning them into copy that grips an executive.
3. Data & Campaign Analytics: Comfort tracking and optimising key metrics like CAC, LTV, and conversion funnels.
4. Product/Service Positioning: Masterful differentiation strategy — knowing how to position specialised software services against regional and global competitors.
5. Campaign Execution Agility: Speed and alignment when launching digital campaigns, webinars, or content pipelines."""

_PRODUCT_PILLARS = """\
Role-Specific Execution Pillars (Product Management):
1. Product Vision & Strategy: Definitively defining the why behind a product feature set and tying it cleanly to business goals.
2. Prioritisation Frameworks: Mastery of balancing technical debt, UX improvements, customer feature requests, and business objectives.
3. User Empathy & UX Instincts: Intentional focus on reducing onboarding friction, accelerating time-to-value, and minimising product churn.
4. Cross-Functional Leadership: Driving alignment and earning buy-in from engineering, sales, and executive stakeholders without direct authority.
5. Product Analytics & Growth Loop Focus: Reliance on product data (activation rates, feature adoption, DAU/MAU) to steer the roadmap."""

_FINANCE_PILLARS = """\
Role-Specific Execution Pillars (Finance):
1. Financial Modelling & Forecasting: High accuracy in building revenue projections, running budget variances, and analysing cash flow health.
2. Commercial Guardrail Enforcement: Rigidly assessing pricing models, target gross margins, project profitability, and contractual financial risks.
3. Cost Optimisation & Control: Constant vigilance regarding operating expenses, SaaS spend, infrastructure overheads, and resource efficiencies.
4. Compliance & Auditing Rigor: Uncompromising adherence to local and international corporate tax laws, financial reporting standards, and governance.
5. Strategic Capital Allocation: Evaluating whether internal investments make absolute financial sense against risk-adjusted returns."""


# ---------------------------------------------------------------------------
# Template builder
# ---------------------------------------------------------------------------

def _build_criteria(role_pillars: str, extra: str = "") -> str:
    parts = [_LANGUAGE_BLOCK, "", _GLOBAL_DIMENSIONS_BLOCK, "", role_pillars]
    if extra:
        parts += ["", extra]
    parts += ["", _SCORING_BANDS]
    return "\n".join(parts)


# ---------------------------------------------------------------------------
# Templates
# ---------------------------------------------------------------------------

_ENGINEERING = EvalTemplate(
    role_label="engineering role (Software / Cloud / AI / Data / Security)",
    scoring_criteria=_build_criteria(_ENGINEERING_PILLARS, _ENGINEERING_SCORING_EXTRA),
    fit_definitions="""\
Use these fit definitions for this engineering role:

- "strong": Demonstrates solid hands-on experience, clear architectural thinking, speaks to real trade-offs and debugging approaches, and communicates technical decisions clearly. Would likely contribute from day one.
- "maybe": Shows good conceptual understanding but answers are mostly high-level or tool-surface-level. Promising but needs ramp-up time or deeper hands-on exposure before contributing independently.
- "not_a_fit": Fundamental gaps in core engineering concepts, no evidence of practical implementation, or unable to reason about system design and trade-offs.""",
)

_BUSINESS_ANALYSIS = EvalTemplate(
    role_label="Business Analyst role",
    scoring_criteria=_build_criteria(_BA_PILLARS),
    fit_definitions="""\
Use these fit definitions for this Business Analysis role:

- "strong": Translates ambiguous requirements into crisp specifications, demonstrates data-driven thinking, and communicates effectively between business and technical stakeholders.
- "maybe": Good instincts around requirements and process but weak on stakeholder communication, scope management, or data-backed reasoning. Would need support to work independently.
- "not_a_fit": Unable to structure ambiguous problems, no evidence of working between business and engineering, or poor understanding of scope and prioritisation.""",
)

_PROJECT_MANAGEMENT = EvalTemplate(
    role_label="Project Manager role",
    scoring_criteria=_build_criteria(_PM_PILLARS),
    fit_definitions="""\
Use these fit definitions for this Project Management role:

- "strong": Demonstrates practical delivery methodology knowledge, proactive risk thinking, and the ability to align stakeholders while protecting team velocity.
- "maybe": Good at coordination but weak on risk mitigation, effort estimation, or measuring value realisation beyond task completion.
- "not_a_fit": No evidence of structured delivery methodology, reactive rather than proactive approach to blockers, or inability to manage competing stakeholder priorities.""",
)

_HUMAN_RESOURCES = EvalTemplate(
    role_label="Human Resources role",
    scoring_criteria=_build_criteria(_HR_PILLARS),
    fit_definitions="""\
Use these fit definitions for this Human Resources role:

- "strong": Demonstrates talent acquisition strategy beyond CV screening, clear understanding of culture and retention drivers, and strong HR operational and compliance knowledge.
- "maybe": Good interpersonal instincts but weak on HR systems, compliance, or structured talent strategy. Would need support in operational execution.
- "not_a_fit": Surface-level understanding of HR functions, no evidence of handling conflict or retention challenges, or lack of employer branding awareness.""",
)

_SALES_BD = EvalTemplate(
    role_label="Sales & Business Development role",
    scoring_criteria=_build_criteria(_SALES_PILLARS),
    fit_definitions="""\
Use these fit definitions for this Sales & Business Development role:

- "strong": Demonstrates consultative selling instincts, tech stack fluency, and a structured pipeline discipline — can shift commodity conversations into high-value partnerships.
- "maybe": Good interpersonal skills but weak on value quantification, objection handling depth, or enterprise pipeline management.
- "not_a_fit": Pitches features rather than solving problems, no evidence of structured sales process, or inability to handle objections or navigate enterprise dynamics.""",
)

_MARKETING = EvalTemplate(
    role_label="Marketing role",
    scoring_criteria=_build_criteria(_MARKETING_PILLARS),
    fit_definitions="""\
Use these fit definitions for this Marketing role:

- "strong": Combines growth mechanics knowledge with strong technical copywriting and campaign analytics — can translate complex tech into executive-level messaging.
- "maybe": Creative instincts are solid but weak on data-driven optimisation, ABM strategy, or positioning against competitors.
- "not_a_fit": Vague on demand generation mechanics, no evidence of metric-driven campaigns, or inability to differentiate a technical product.""",
)

_PRODUCT_MANAGEMENT = EvalTemplate(
    role_label="Product Management role",
    scoring_criteria=_build_criteria(_PRODUCT_PILLARS),
    fit_definitions="""\
Use these fit definitions for this Product Management role:

- "strong": Clear product vision tied to business goals, rigorous prioritisation with data, strong cross-functional leadership, and evidence of shipping with measurable impact.
- "maybe": Good user empathy and communication but weak on metrics discipline, prioritisation frameworks, or execution detail. Would need support to own a product area independently.
- "not_a_fit": Solution-first thinking with no evidence of user-centric reasoning, no structured approach to prioritisation, or no experience shipping products.""",
)

_FINANCE = EvalTemplate(
    role_label="Finance role",
    scoring_criteria=_build_criteria(_FINANCE_PILLARS),
    fit_definitions="""\
Use these fit definitions for this Finance role:

- "strong": Demonstrates high-accuracy financial modelling, rigorous compliance mindset, and strategic capital allocation thinking — balances guardrails with supporting business growth.
- "maybe": Solid understanding of financial concepts but weak on modelling accuracy, compliance depth, or strategic investment evaluation.
- "not_a_fit": Surface-level financial knowledge, no evidence of budget management or compliance rigor, or unable to connect financial decisions to business outcomes.""",
)

_GENERIC = EvalTemplate(
    role_label="professional role",
    scoring_criteria=_build_criteria("""\
Role-Specific Evaluation:
1. Relevance — Does the answer directly address what was asked?
2. Depth of Knowledge — Does the candidate demonstrate genuine understanding beyond surface familiarity?
3. Concrete Examples — Do they back points with real examples from their experience?
4. Reasoning & Problem Solving — Do they show structured thinking?
5. Communication Clarity — Is the answer clear, well-organised, and easy to follow?"""),
    fit_definitions="""\
Use these fit definitions:

- "strong": Consistently demonstrates depth, concrete experience, clear language, and structured reasoning. Ready to contribute in this role.
- "maybe": Shows potential but lacks depth or evidence in key areas. May need time to ramp up.
- "not_a_fit": Unable to demonstrate relevant knowledge or experience for this role.""",
)


# ---------------------------------------------------------------------------
# Keyword routing
# ---------------------------------------------------------------------------

_TEMPLATES: list[tuple[list[str], EvalTemplate]] = [
    (
        [
            "ai engineer", "machine learning", "ml engineer", "rag", "llm", "nlp",
            "artificial intelligence", "generative ai", "gen ai", "genai",
            "software engineer", "software developer", "backend", "frontend",
            "full stack", "fullstack", "swe", "web developer", "platform engineer",
            "cloud engineer", "devops", "site reliability", "sre", "data engineer",
            "data scientist", "analytics engineer", "security engineer",
        ],
        _ENGINEERING,
    ),
    (
        ["business analyst", " ba ", "business analysis", "systems analyst"],
        _BUSINESS_ANALYSIS,
    ),
    (
        ["project manager", "scrum master", "delivery manager", "program manager", "agile coach"],
        _PROJECT_MANAGEMENT,
    ),
    (
        ["human resources", " hr ", "hrbp", "talent acquisition", "people operations", "recruiter", "talent partner"],
        _HUMAN_RESOURCES,
    ),
    (
        ["sales", "business development", " bd ", "account executive", "account manager", "bdr", "sdr", "revenue"],
        _SALES_BD,
    ),
    (
        ["marketing", "growth", "demand generation", "content manager", "digital marketing", "brand manager", "seo", "sem"],
        _MARKETING,
    ),
    (
        ["product manager", "product owner", "head of product", "vp of product", "director of product", "chief product"],
        _PRODUCT_MANAGEMENT,
    ),
    (
        ["finance", "financial analyst", "accountant", "cfo", "fp&a", "controller", "treasury", "audit"],
        _FINANCE,
    ),
]


def get_template(job_title: str) -> EvalTemplate:
    lower = job_title.lower()
    for keywords, template in _TEMPLATES:
        if any(kw in lower for kw in keywords):
            return template
    return _GENERIC
