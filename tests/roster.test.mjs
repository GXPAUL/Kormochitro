import test from "node:test";
import assert from "node:assert/strict";
import { parseRosterCsv } from "../src/roster.js";

test("parses a standard roster and normalizes header names", () => {
  const rows = parseRosterCsv(
    "Student ID,Full Name,Email,Team,Topic\r\n2026001,Asha Rahman,asha@example.com,Team One,Campus app"
  );
  assert.deepEqual(rows, [{
    studentId: "2026001",
    name: "Asha Rahman",
    email: "asha@example.com",
    team: "Team One",
    topic: "Campus app"
  }]);
});

test("supports UTF-8 BOM, quoted commas, escaped quotes and multiline fields", () => {
  const rows = parseRosterCsv(
    "\uFEFFStudentID,Name,Email,Team,Topic\r\n2026001,\"Asha, \"\"Ash\"\" Rahman\",asha@example.com,\"Team, One\",\"Campus app\r\nwith a second line\""
  );
  assert.equal(rows[0].name, 'Asha, "Ash" Rahman');
  assert.equal(rows[0].team, "Team, One");
  assert.equal(rows[0].topic, "Campus app\nwith a second line");
});

test("rejects missing required columns", () => {
  assert.throws(
    () => parseRosterCsv("StudentID,Name,Email,Team\n2026001,Asha,asha@example.com,Team One"),
    /Missing CSV column: Topic/
  );
});

test("rejects duplicate student IDs and duplicate emails", () => {
  const duplicateId = "StudentID,Name,Email,Team,Topic\n2026001,Asha,asha@example.com,One,App\n2026001,Rahim,rahim@example.com,Two,App";
  assert.throws(() => parseRosterCsv(duplicateId), /Student ID 2026001 appears more than once/);

  const duplicateEmail = "StudentID,Name,Email,Team,Topic\n2026001,Asha,asha@example.com,One,App\n2026002,Rahim,asha@example.com,Two,App";
  assert.throws(() => parseRosterCsv(duplicateEmail), /Email asha@example.com appears more than once/);
});

test("rejects inconsistent topics within a team", () => {
  const csv = "StudentID,Name,Email,Team,Topic\n2026001,Asha,asha@example.com,One,App\n2026002,Rahim,rahim@example.com,One,Website";
  assert.throws(() => parseRosterCsv(csv), /more than one topic/);
});

test("rejects malformed rows and invalid student IDs", () => {
  assert.throws(() => parseRosterCsv("StudentID,Name,Email,Team,Topic\n2026,Asha,asha@example.com,One,App"), /StudentID must contain/);
  assert.throws(() => parseRosterCsv('StudentID,Name,Email,Team,Topic\n2026001,"Asha,asha@example.com,One,App'), /unfinished quoted field/);
});
