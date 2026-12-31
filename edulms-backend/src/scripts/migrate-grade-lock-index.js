// Run once before enabling year-specific locks on an existing database.
require("dotenv").config();
const mongoose = require("mongoose");

async function migrate() {
  if (!process.env.MONGO_URI) throw new Error("Thiếu MONGO_URI");
  await mongoose.connect(process.env.MONGO_URI, { autoIndex: false });
  const collection = mongoose.connection.collection("gradelocks");
  const indexes = await collection.indexes();
  const oldKey = { scope: 1, gradeLevel: 1, classId: 1, semester: 1, gradeType: 1 };
  const newKey = { academicYear: 1, ...oldKey };
  const matches = (index, key) => index.unique &&
    JSON.stringify(index.key) === JSON.stringify(key);
  // Create the replacement before removing the old index.
  await collection.createIndex(newKey, { unique: true });
  for (const index of indexes.filter((entry) => matches(entry, oldKey))) {
    await collection.dropIndex(index.name);
  }
  console.log("Đã cập nhật chỉ mục khóa nhập điểm.");
}

migrate().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
