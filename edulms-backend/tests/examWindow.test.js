const { examWindow } = require("../src/services/exam.service");

test("exam window opens and closes at configured boundaries", () => {
  const exam = { startTime: new Date(1000), endTime: new Date(5000) };
  expect(examWindow(exam, 999)).toBe("upcoming");
  expect(examWindow(exam, 1000)).toBe("open");
  expect(examWindow(exam, 4999)).toBe("open");
  expect(examWindow(exam, 5000)).toBe("closed");
  expect(examWindow({}, 5000)).toBe("open");
});
