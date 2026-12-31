const { generateQuestionTemplate, validateQuestionRow } = require("../src/services/questionImport.service");
const { parseExcelBuffer } = require("../src/services/import.service");

test("all seven template examples can be imported", async () => {
  const rows = await parseExcelBuffer(await generateQuestionTemplate());
  expect(rows).toHaveLength(7);
  const parsed = rows.map(validateQuestionRow);
  expect(parsed.map(r => r.errors)).toEqual(Array(7).fill([]));
  expect(new Set(parsed.map(r => r.parsed.type)).size).toBe(7);
  expect(parsed[1].parsed.correctIndices).toEqual([0, 2, 4]);
  expect(parsed[5].parsed.matchingPairs).toHaveLength(3);
  expect(parsed[6].parsed.orderingItems).toHaveLength(4);
});
