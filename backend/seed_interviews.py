import os
import sys

from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))

from app.database import SessionLocal
from app.models.answer import Answer
from app.models.evaluation import Evaluation
from app.models.interview import Interview, Question
from app.models.session import InterviewSession
from app.models.user import User

TRACKS = [
    {
        "title": "Engineering (Software, Cloud, AI, Data, Security)",
        "job_description": (
            "Evaluates system architectural thinking, problem decomposition, security and optimisation instincts, "
            "technical modernity and AI comfort, and debugging/root cause analysis ability."
        ),
        "questions": [
            (
                "Think about a piece of technology, an application, or a tool you use almost every day. "
                "What makes it great to you, and what is one small thing you would change to improve it?"
            ),
            (
                "How many gigabytes of data do you estimate are generated every single day by passenger vehicles "
                "stuck in traffic jams globally? Walk me through your assumptions and calculations."
            ),
            (
                "Why do you want this specific engineering role with us, and what makes your technical background "
                "the right fit for our tech stacks?"
            ),
        ],
    },
    {
        "title": "Business Analysis",
        "job_description": (
            "Evaluates requirement elicitation and clarity, process mapping and optimisation, data-driven decision "
            "making, stakeholder empathy and translation, and scope management and prioritisation."
        ),
        "questions": [
            (
                "If you had to explain your current job profile to a 10-year-old child using a simple analogy, "
                "how would you describe what you do?"
            ),
            (
                "Estimate the total number of physical invoices processed manually by all small businesses in our "
                "capital city on an average Tuesday. Walk me through your breakdown."
            ),
            (
                "What draws you to this Business Analyst position, and how do you see your skills bridging the gap "
                "between business needs and complex engineering execution?"
            ),
        ],
    },
    {
        "title": "Project Management",
        "job_description": (
            "Evaluates delivery methodology knowledge, risk mitigation and contingency planning, resource and "
            "timeline management, conflict resolution and alignment, and value realisation focus."
        ),
        "questions": [
            (
                "Outside of work, what is something complex you had to plan or organise recently — like a trip, "
                "an event, or a project — and what was the biggest surprise you ran into?"
            ),
            (
                "How many post-it notes do you estimate are currently stuck to monitors or whiteboards across all "
                "technology companies in this country right now? Let's break down the logic."
            ),
            (
                "Why is this Project Management track the right next step for you, and how do you ensure team "
                "execution velocity without resorting to micromanagement?"
            ),
        ],
    },
    {
        "title": "Human Resources",
        "job_description": (
            "Evaluates talent acquisition strategy, culture and retention safeguarding, conflict management and "
            "mediation, HR operational execution, and employer branding and value alignment."
        ),
        "questions": [
            (
                "Tell me about a book, a podcast, or a piece of advice that drastically changed how you look at "
                "building relationships or understanding people."
            ),
            (
                "How many cups of coffee do you calculate are consumed by corporate employees in our city's main "
                "business district during a standard work week? Give me your structural framework."
            ),
            (
                "What excites you about stepping into this HR role, and how do you intend to scale high-potential "
                "technical talent while safeguarding our organisational culture?"
            ),
        ],
    },
    {
        "title": "Sales & Business Development",
        "job_description": (
            "Evaluates consultative selling and discovery, tech stack fluency, objection handling and resilience, "
            "value quantification, and pipeline and account discipline."
        ),
        "questions": [
            (
                "What is the most interesting or unusual product you have ever seen someone successfully sell, "
                "and why do you think it worked?"
            ),
            (
                "If every office building in our commercial hub decided to replace all traditional whiteboard markers "
                "with digital interactive screens today, what do you estimate is the total financial value of the "
                "remaining marker inventory left behind?"
            ),
            (
                "Why do you want to handle business development for our technical solutions, and how do you approach "
                "shifting a commodity tech conversation into a high-value consultative partnership?"
            ),
        ],
    },
    {
        "title": "Marketing",
        "job_description": (
            "Evaluates growth and demand generation mechanics, technical copywriting and messaging, data and campaign "
            "analytics, product/service positioning, and campaign execution agility."
        ),
        "questions": [
            (
                "What is a recent advertising campaign, a brand slogan, or a viral video that completely caught your "
                "attention, and why did it stick in your mind?"
            ),
            (
                "How many digital billboard ads do you estimate are viewed by commuters in our city during the "
                "morning rush hour window of 7:00 AM to 9:00 AM? Break down your mathematical model."
            ),
            (
                "What makes you want to drive marketing initiatives for our platforms and services, and how do you "
                "translate highly complex tech capabilities into messaging that grips an executive in seconds?"
            ),
        ],
    },
    {
        "title": "Product Management",
        "job_description": (
            "Evaluates product vision and strategy, prioritisation frameworks, user empathy and UX instincts, "
            "cross-functional leadership, and product analytics and growth loop focus."
        ),
        "questions": [
            (
                "What is an everyday physical object (like a door handle, an elevator panel, or a kitchen appliance) "
                "that you think has absolutely terrible product design, and how would you fix it?"
            ),
            (
                "How many active user accounts globally across all major B2B SaaS platforms do you estimate are "
                "currently completely abandoned or forgotten? Walk me through your calculation process."
            ),
            (
                "Why is this Product Management role the ideal match for your career path, and how do you handle "
                "balancing technical debt against high-pressure feature requests from sales?"
            ),
        ],
    },
    {
        "title": "Finance",
        "job_description": (
            "Evaluates financial modelling and forecasting, commercial guardrail enforcement, cost optimisation and "
            "control, compliance and auditing rigour, and strategic capital allocation."
        ),
        "questions": [
            (
                "What is a common piece of financial advice or money management wisdom that you think is completely "
                "wrong or highly misunderstood?"
            ),
            (
                "How many coins do you estimate are currently sitting lost under couch cushions, in car cup holders, "
                "or inside office desks across this entire city? What is your calculation strategy?"
            ),
            (
                "What brings you to apply for this corporate finance position, and how do you balance maintaining "
                "rigid compliance and margin guardrails with supporting rapid technology initiatives?"
            ),
        ],
    },
]


def main() -> None:
    db = SessionLocal()
    try:
        print("Clearing existing data (users preserved)…")
        db.query(Evaluation).delete()
        db.query(Answer).delete()
        db.query(InterviewSession).delete()
        db.query(Question).delete()
        db.query(Interview).delete()
        db.commit()

        reviewer = db.query(User).filter(User.role == "reviewer").first()
        if not reviewer:
            sys.exit("No reviewer user found — register a reviewer account first via /register")

        print(f"Using reviewer: {reviewer.email} (id={reviewer.id})")

        for track in TRACKS:
            iv = Interview(
                title=track["title"],
                job_description=track["job_description"],
                created_by=reviewer.id,
            )
            db.add(iv)
            db.flush()
            for idx, q_text in enumerate(track["questions"]):
                db.add(Question(interview_id=iv.id, text=q_text, order_index=idx + 1))

        db.commit()
        print(f"Done — seeded {len(TRACKS)} interviews with {len(TRACKS) * 3} questions.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
