export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  marks?: number;
}

/** Quiz auto-grade: শতকরা score। */
export function gradeQuiz(questions: QuizQuestion[], answers: { questionIndex: number; answer: number }[]): number {
  const totalMarks = questions.reduce((sum, q) => sum + (q.marks ?? 1), 0);
  if (totalMarks === 0) return 0;
  let earned = 0;
  for (const a of answers) {
    const q = questions[a.questionIndex];
    if (q && a.answer === q.correctIndex) earned += q.marks ?? 1;
  }
  return Math.round((earned / totalMarks) * 100);
}

/** Student-কে question পাঠানোর আগে সঠিক উত্তর বাদ। */
export function sanitizeQuestions(questions: QuizQuestion[]) {
  return questions.map((q) => ({ question: q.question, options: q.options, marks: q.marks ?? 1 }));
}
