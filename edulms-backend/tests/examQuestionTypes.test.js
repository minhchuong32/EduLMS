const { gradeExamAnswers } = require("../src/services/exam.service");
describe("grading question types", () => {
  test("grades objective types and leaves essays for review", () => {
    const questions = [
      { _id: "1", type: "single_choice", correctIndex: 1 },
      { _id: "2", type: "multiple_choice", correctIndices: [0, 2] },
      { _id: "3", type: "true_false", trueFalseStatements: [{ isTrue: true }] },
      { _id: "4", type: "short_answer", shortAnswers: ["hello"] },
      { _id: "5", type: "matching", matchingPairs: [{ left: "a", right: "b" }] },
      { _id: "6", type: "ordering", orderingItems: ["a", "b"] },
      { _id: "7", type: "essay" },
    ];
    const answers = [
      { questionId: "1", selectedOption: 1 },
      { questionId: "2", selectedOptions: [2, 0] },
      { questionId: "3", trueFalseAnswers: [true] },
      { questionId: "4", textAnswer: " HELLO " },
      { questionId: "5", matchingAnswers: [{ left: "a", right: "b" }] },
      { questionId: "6", orderingAnswers: ["a", "b"] },
      { questionId: "7", textAnswer: "Essay" },
    ];
    const result = gradeExamAnswers(questions, answers, 10);
    expect(result.score).toBe(10);
    expect(result.correctCount).toBe(6);
    expect(result.processedAnswers[6].isGraded).toBe(false);
  });
});
