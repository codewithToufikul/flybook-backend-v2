import { describe, expect, it } from "vitest";
import { gradeQuiz, sanitizeQuestions } from "../src/modules/learning/learning.logic";

const questions = [
  { question: "2+2?", options: ["3", "4"], correctIndex: 1 },
  { question: "রাজধানী?", options: ["ঢাকা", "খুলনা"], correctIndex: 0, marks: 3 },
];

describe("quiz grading", () => {
  it("marks অনুযায়ী শতকরা score", () => {
    expect(gradeQuiz(questions, [{ questionIndex: 0, answer: 1 }, { questionIndex: 1, answer: 0 }])).toBe(100);
    expect(gradeQuiz(questions, [{ questionIndex: 0, answer: 1 }])).toBe(25);
    expect(gradeQuiz(questions, [])).toBe(0);
  });
  it("sanitize-এ correctIndex থাকে না", () => {
    expect(sanitizeQuestions(questions)[0]).not.toHaveProperty("correctIndex");
  });
});
