/**
 * The exact prompt the pipeline uses for quiz generation (referenced by Part C,
 * question C2 in the README). Kept in one place so the README can quote it
 * verbatim and both providers use the identical instruction.
 *
 * Deliberate design choice (explained in README C2): the prompt forces the
 * model to ground every correct answer in a quoted span from the transcript
 * (`evidence`) and to return STRICT JSON only. The evidence field is the lever
 * for C3's automated hallucination check — a "correct" option whose evidence
 * string is not actually present in the transcript is flagged downstream.
 */
export const QUIZ_PROMPT = `You write multiple-choice quizzes for short lessons.

Using ONLY the lesson transcript below, produce exactly 3 questions. Rules:
- Each question has exactly 4 options.
- Exactly ONE option is correct.
- The correct option must be supported by the transcript. Do NOT invent facts,
  statistics, names, or numbers that are not in the transcript.
- For each question include an "evidence" field: a short verbatim quote
  (<= 12 words) copied from the transcript that justifies the correct option.
- Distractors must be plausible but clearly wrong given the transcript.

Return STRICT JSON only, no prose, in this shape:
{
  "quiz": [
    {
      "question": "string",
      "options": ["string","string","string","string"],
      "correctIndex": 0,
      "evidence": "verbatim transcript quote"
    }
  ]
}

LESSON TITLE: {{TITLE}}
TRANSCRIPT:
{{TRANSCRIPT}}`;

export const SUMMARY_PROMPT = `Summarise the lesson transcript below in EXACTLY two sentences.
Use only facts stated in the transcript. Do not add statistics or claims that
are not present. Return STRICT JSON only: {"summary": "..."}.

TRANSCRIPT:
{{TRANSCRIPT}}`;
