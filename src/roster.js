const REQUIRED_HEADERS = ["studentid", "name", "email", "team", "topic"];

function normalizeHeader(value) {
  return String(value ?? "").replace(/^\uFEFF/, "").trim().toLowerCase().replace(/[\s_-]+/g, "");
}

function parseRows(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else if (ch === "\r" || ch === "\n") {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        field += "\n";
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      if (field.length) throw new Error("The CSV contains a quote in the middle of an unquoted field.");
      quoted = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      if (row.some(value => value.trim() !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (quoted) throw new Error("The CSV contains an unfinished quoted field.");
  row.push(field);
  if (row.some(value => value.trim() !== "")) rows.push(row);
  return rows;
}

export function parseRosterCsv(text) {
  if (typeof text !== "string" || !text.trim()) {
    throw new Error("Choose a CSV file containing student rows.");
  }

  const matrix = parseRows(text.replace(/^\uFEFF/, ""));
  if (matrix.length < 2) throw new Error("The CSV does not contain any student rows.");

  const headers = matrix[0].map(normalizeHeader);
  const aliases = {
    studentid: ["studentid", "studentnumber", "sid"],
    name: ["name", "fullname", "studentname"],
    email: ["email", "emailaddress"],
    team: ["team", "teamname", "group"],
    topic: ["topic", "projecttopic"]
  };
  const columns = Object.fromEntries(REQUIRED_HEADERS.map(name => [
    name,
    headers.findIndex(header => aliases[name].includes(header))
  ]));
  for (const name of REQUIRED_HEADERS) {
    if (columns[name] < 0) throw new Error(`Missing CSV column: ${name === "studentid" ? "StudentID" : name[0].toUpperCase() + name.slice(1)}`);
  }

  const dataRows = matrix.slice(1);
  if (dataRows.length > 500) throw new Error("A single roster import can contain up to 500 students.");
  const students = [];
  const seenIds = new Set();
  const seenEmails = new Set();
  const teamTopics = new Map();

  for (let index = 0; index < dataRows.length; index++) {
    const row = dataRows[index];
    if (row.length !== headers.length) {
      throw new Error(`CSV row ${index + 2} has ${row.length} columns; the header has ${headers.length}.`);
    }

    const studentId = String(row[columns.studentid] ?? "").trim();
    const name = String(row[columns.name] ?? "").trim();
    const email = String(row[columns.email] ?? "").trim().toLowerCase();
    const team = String(row[columns.team] ?? "").trim();
    const topic = String(row[columns.topic] ?? "").trim();

    if (!/^[a-z0-9._-]{3,40}$/i.test(studentId)) {
      throw new Error(`CSV row ${index + 2}: StudentID must contain 3–40 letters, numbers, dots, underscores or hyphens.`);
    }
    if (name.length < 2 || name.length > 100) throw new Error(`CSV row ${index + 2}: enter a name between 2 and 100 characters.`);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error(`CSV row ${index + 2}: enter a valid email address.`);
    if (team.length < 2 || team.length > 80) throw new Error(`CSV row ${index + 2}: team name must contain 2–80 characters.`);
    if (topic.length < 2 || topic.length > 240) throw new Error(`CSV row ${index + 2}: topic must contain 2–240 characters.`);

    const idKey = studentId.toLowerCase();
    const emailKey = email.toLowerCase();
    if (seenIds.has(idKey)) throw new Error(`Student ID ${studentId} appears more than once in the CSV.`);
    if (seenEmails.has(emailKey)) throw new Error(`Email ${email} appears more than once in the CSV.`);
    seenIds.add(idKey);
    seenEmails.add(emailKey);

    const teamKey = team.toLowerCase();
    const topicKey = topic.toLowerCase();
    if (teamTopics.has(teamKey) && teamTopics.get(teamKey) !== topicKey) {
      throw new Error(`Team "${team}" has more than one topic in the CSV.`);
    }
    teamTopics.set(teamKey, topicKey);
    students.push({ studentId, name, email, team, topic });
  }

  if (!students.length) throw new Error("The CSV does not contain any student rows.");
  return students;
}
