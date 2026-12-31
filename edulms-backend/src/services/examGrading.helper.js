/**
 * Helper chấm điểm đa dạng câu hỏi & ẩn đáp án cho học sinh
 */

const normalizeText = (val) =>
  String(val ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

const shuffleArray = (arr) => {
  if (!Array.isArray(arr)) return [];
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

/**
 * Loại bỏ toàn bộ đáp án đúng và lời giải trước khi trả về cho học sinh
 */
const sanitizeQuestionForStudent = (q) => {
  if (!q || typeof q !== "object") return q;
  const sanitized = { ...q };
  delete sanitized.correctIndex;
  delete sanitized.correctIndices;
  delete sanitized.trueFalseAnswer;
  delete sanitized.shortAnswers;
  delete sanitized.sampleAnswer;
  delete sanitized.explanation;

  if (Array.isArray(sanitized.trueFalseStatements)) {
    sanitized.trueFalseStatements = sanitized.trueFalseStatements.map((s) => ({
      text: s.text,
    }));
  }

  if (sanitized.type === "matching" && Array.isArray(sanitized.matchingPairs)) {
    const leftItems = sanitized.matchingPairs.map((p) => p.left);
    const rightItems = shuffleArray(sanitized.matchingPairs.map((p) => p.right));
    sanitized.matchingLeftItems = leftItems;
    sanitized.matchingRightItems = rightItems;
    delete sanitized.matchingPairs;
  }

  if (sanitized.type === "ordering" && Array.isArray(sanitized.orderingItems)) {
    sanitized.orderingItems = shuffleArray(sanitized.orderingItems);
  }

  return sanitized;
};

/**
 * Chấm điểm 1 câu hỏi dựa trên loại câu hỏi (type)
 */
const gradeQuestionAnswer = (question, answer = {}) => {
  const type = question.type || "single_choice";
  const maxPoints =
    typeof question.points === "number" && question.points > 0
      ? question.points
      : 1;

  if (type === "essay") {
    const text = String(answer.textAnswer ?? "").trim();
    return {
      isAnswered: text.length > 0,
      isCorrect: false,
      isGraded: false,
      earnedPoints: null,
      maxPoints,
    };
  }

  if (type === "single_choice") {
    const selected =
      answer.selectedOption !== undefined && answer.selectedOption !== null
        ? Number(answer.selectedOption)
        : null;
    if (selected === null || Number.isNaN(selected)) {
      return {
        isAnswered: false,
        isCorrect: false,
        isGraded: true,
        earnedPoints: 0,
        maxPoints,
      };
    }
    const isCorrect = selected === question.correctIndex;
    return {
      isAnswered: true,
      isCorrect,
      isGraded: true,
      earnedPoints: isCorrect ? maxPoints : 0,
      maxPoints,
    };
  }

  if (type === "multiple_choice") {
    const selected = Array.isArray(answer.selectedOptions)
      ? [...new Set(answer.selectedOptions.map(Number).filter((n) => !Number.isNaN(n)))].sort(
          (a, b) => a - b
        )
      : [];
    if (selected.length === 0) {
      return {
        isAnswered: false,
        isCorrect: false,
        isGraded: true,
        earnedPoints: 0,
        maxPoints,
      };
    }
    const correct = [...new Set((question.correctIndices || []).map(Number))].sort(
      (a, b) => a - b
    );
    const isCorrect =
      selected.length === correct.length &&
      selected.every((v, idx) => v === correct[idx]);
    return {
      isAnswered: true,
      isCorrect,
      isGraded: true,
      earnedPoints: isCorrect ? maxPoints : 0,
      maxPoints,
    };
  }

  if (type === "true_false") {
    if (
      Array.isArray(question.trueFalseStatements) &&
      question.trueFalseStatements.length > 0
    ) {
      const studentArr = Array.isArray(answer.trueFalseAnswers)
        ? answer.trueFalseAnswers
        : [];
      const hasAny = studentArr.some((v) => typeof v === "boolean");
      if (!hasAny) {
        return {
          isAnswered: false,
          isCorrect: false,
          isGraded: true,
          earnedPoints: 0,
          maxPoints,
        };
      }
      let matched = 0;
      question.trueFalseStatements.forEach((stmt, idx) => {
        if (studentArr[idx] === stmt.isTrue) matched += 1;
      });
      const ratio = matched / question.trueFalseStatements.length;
      return {
        isAnswered: true,
        isCorrect: matched === question.trueFalseStatements.length,
        isGraded: true,
        earnedPoints: Number((maxPoints * ratio).toFixed(2)),
        maxPoints,
      };
    }

    if (typeof answer.trueFalseAnswer !== "boolean") {
      return {
        isAnswered: false,
        isCorrect: false,
        isGraded: true,
        earnedPoints: 0,
        maxPoints,
      };
    }
    const isCorrect = answer.trueFalseAnswer === question.trueFalseAnswer;
    return {
      isAnswered: true,
      isCorrect,
      isGraded: true,
      earnedPoints: isCorrect ? maxPoints : 0,
      maxPoints,
    };
  }

  if (type === "short_answer") {
    const raw = normalizeText(answer.textAnswer);
    if (!raw) {
      return {
        isAnswered: false,
        isCorrect: false,
        isGraded: true,
        earnedPoints: 0,
        maxPoints,
      };
    }
    const accepted = (question.shortAnswers || []).map(normalizeText);
    const isCorrect = accepted.includes(raw);
    return {
      isAnswered: true,
      isCorrect,
      isGraded: true,
      earnedPoints: isCorrect ? maxPoints : 0,
      maxPoints,
    };
  }

  if (type === "matching") {
    const pairs = Array.isArray(question.matchingPairs)
      ? question.matchingPairs
      : [];
    const studentPairs = Array.isArray(answer.matchingAnswers)
      ? answer.matchingAnswers
      : [];
    if (studentPairs.length === 0 || pairs.length === 0) {
      return {
        isAnswered: false,
        isCorrect: false,
        isGraded: true,
        earnedPoints: 0,
        maxPoints,
      };
    }
    const answerMap = new Map(
      pairs.map((p) => [normalizeText(p.left), normalizeText(p.right)])
    );
    let matched = 0;
    studentPairs.forEach((sp) => {
      if (answerMap.get(normalizeText(sp.left)) === normalizeText(sp.right)) {
        matched += 1;
      }
    });
    const ratio = matched / pairs.length;
    return {
      isAnswered: true,
      isCorrect: matched === pairs.length,
      isGraded: true,
      earnedPoints: Number((maxPoints * ratio).toFixed(2)),
      maxPoints,
    };
  }

  if (type === "ordering") {
    const correctItems = Array.isArray(question.orderingItems)
      ? question.orderingItems.map(normalizeText)
      : [];
    const studentItems = Array.isArray(answer.orderingAnswers)
      ? answer.orderingAnswers.map(normalizeText)
      : [];
    if (studentItems.length === 0 || correctItems.length === 0) {
      return {
        isAnswered: false,
        isCorrect: false,
        isGraded: true,
        earnedPoints: 0,
        maxPoints,
      };
    }
    const isCorrect =
      studentItems.length === correctItems.length &&
      studentItems.every((item, idx) => item === correctItems[idx]);
    return {
      isAnswered: true,
      isCorrect,
      isGraded: true,
      earnedPoints: isCorrect ? maxPoints : 0,
      maxPoints,
    };
  }

  return {
    isAnswered: false,
    isCorrect: false,
    isGraded: true,
    earnedPoints: 0,
    maxPoints,
  };
};

module.exports = {
  normalizeText,
  shuffleArray,
  sanitizeQuestionForStudent,
  gradeQuestionAnswer,
};
