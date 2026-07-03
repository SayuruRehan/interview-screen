export interface Question {
  id: number;
  text: string;
  order_index: number;
}

export interface Interview {
  id: number;
  title: string;
  job_description: string;
  created_by: number;
  questions: Question[];
}

export interface Session {
  id: number;
  interview_id: number;
  candidate_id: number;
  status: "pending" | "in_progress" | "completed";
  created_at: string;
  completed_at: string | null;
  interview_title: string;
  candidate_name: string;
  candidate_email: string;
  question_count: number;
  invite_url?: string | null;
  invite_expires_at?: string | null;
}

export interface Answer {
  question_id: number;
  transcript: string | null;
  has_audio?: boolean;
}

export interface FocusEvent {
  type: "hide" | "show";
  ts: number;
}

export interface SnapshotMeta {
  id: number;
  session_id: number;
  question_id: number | null;
  captured_at: string;
}

export interface SessionDetail extends Session {
  job_description: string;
  questions: Question[];
  answers: Answer[];
  has_resume: boolean;
  resume_text: string | null;
  focus_events?: string | null;
}

export interface GlobalScores {
  language_communication: number;
  logical_reasoning: number;
  attitude_mindset: number;
  adaptability: number;
}

export interface Evaluation {
  id: number;
  session_id: number;
  question_id: number | null;
  score: number | null;
  reasoning: string | null;
  overall_fit: "strong" | "maybe" | "not_a_fit" | null;
  recommendation: string | null;
  resume_alignment: string | null;
  language_score: number | null;
  language_assessment: string | null;
  strengths: string[] | null;
  weaknesses: string[] | null;
  executive_summary: string | null;
  global_scores: GlobalScores | null;
}
