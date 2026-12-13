package com.kormochitro.service;

import com.kormochitro.exception.ApiException;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
public class RosterService {

    public List<Map<String, Object>> parseCsv(String csv) {
        if (csv == null || csv.trim().isEmpty()) {
            throw new ApiException(400, "Choose a CSV file containing student rows.");
        }

        if (csv.length() > 2000000) {
            throw new ApiException(400, "The CSV file is too large.");
        }

        if (csv.startsWith("\uFEFF")) {
            csv = csv.substring(1);
        }

        List<List<String>> matrix = parseRows(csv);

        if (matrix.size() < 2) {
            throw new ApiException(400, "The CSV does not contain any student rows.");
        }

        List<String> headers = new ArrayList<>();

        for (String header : matrix.get(0)) {
            headers.add(normalizeHeader(header));
        }

        int studentIdColumn = findColumn(headers, "studentid");
        int nameColumn = findColumn(headers, "name");
        int emailColumn = findColumn(headers, "email");
        int teamColumn = findColumn(headers, "team");
        int topicColumn = findColumn(headers, "topic");

        if (studentIdColumn < 0) throw new ApiException(400, "Missing CSV column: StudentID");
        if (nameColumn < 0) throw new ApiException(400, "Missing CSV column: Name");
        if (emailColumn < 0) throw new ApiException(400, "Missing CSV column: Email");
        if (teamColumn < 0) throw new ApiException(400, "Missing CSV column: Team");
        if (topicColumn < 0) throw new ApiException(400, "Missing CSV column: Topic");

        List<List<String>> dataRows = matrix.subList(1, matrix.size());

        if (dataRows.size() > 500) {
            throw new ApiException(400, "A single roster import can contain up to 500 students.");
        }

        List<Map<String, Object>> students = new ArrayList<>();
        Set<String> seenIds = new HashSet<>();
        Set<String> seenEmails = new HashSet<>();
        Map<String, String> teamTopics = new HashMap<>();

        for (int i = 0; i < dataRows.size(); i++) {
            List<String> row = dataRows.get(i);

            if (row.size() != headers.size()) {
                throw new ApiException(400, "CSV row " + (i + 2) + " has " + row.size()
                        + " columns; the header has " + headers.size() + ".");
            }

            String studentId = row.get(studentIdColumn).trim();
            String name = row.get(nameColumn).trim();
            String email = row.get(emailColumn).trim().toLowerCase();
            String team = row.get(teamColumn).trim();
            String topic = row.get(topicColumn).trim();

            if (!studentId.toLowerCase().matches("[a-z0-9._-]{3,40}")) {
                throw new ApiException(400, "CSV row " + (i + 2)
                        + ": StudentID must contain 3–40 letters, numbers, dots, underscores or hyphens.");
            }

            if (name.length() < 2 || name.length() > 100) {
                throw new ApiException(400, "CSV row " + (i + 2) + ": enter a name between 2 and 100 characters.");
            }

            if (!email.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+")) {
                throw new ApiException(400, "CSV row " + (i + 2) + ": enter a valid email address.");
            }

            if (team.length() < 2 || team.length() > 80) {
                throw new ApiException(400, "CSV row " + (i + 2) + ": team name must contain 2–80 characters.");
            }

            if (topic.length() < 2 || topic.length() > 240) {
                throw new ApiException(400, "CSV row " + (i + 2) + ": topic must contain 2–240 characters.");
            }

            String idKey = studentId.toLowerCase();

            if (seenIds.contains(idKey)) {
                throw new ApiException(400, "Student ID " + studentId + " appears more than once in the CSV.");
            }

            if (seenEmails.contains(email)) {
                throw new ApiException(400, "Email " + email + " appears more than once in the CSV.");
            }

            seenIds.add(idKey);
            seenEmails.add(email);

            String teamKey = team.toLowerCase();
            String topicKey = topic.toLowerCase();

            if (teamTopics.containsKey(teamKey) && !teamTopics.get(teamKey).equals(topicKey)) {
                throw new ApiException(400, "Team \"" + team + "\" has more than one topic in the CSV.");
            }

            teamTopics.put(teamKey, topicKey);

            Map<String, Object> student = new HashMap<>();
            student.put("student_id", studentId);
            student.put("name", name);
            student.put("email", email);
            student.put("team", team);
            student.put("topic", topic);
            students.add(student);
        }

        if (students.isEmpty()) {
            throw new ApiException(400, "The CSV does not contain any student rows.");
        }

        return students;
    }

    private List<List<String>> parseRows(String text) {
        List<List<String>> rows = new ArrayList<>();
        List<String> row = new ArrayList<>();
        StringBuilder field = new StringBuilder();
        boolean quoted = false;

        for (int i = 0; i < text.length(); i++) {
            char ch = text.charAt(i);

            if (quoted) {
                if (ch == '"' && i + 1 < text.length() && text.charAt(i + 1) == '"') {
                    field.append('"');
                    i++;
                } else if (ch == '"') {
                    quoted = false;
                } else if (ch == '\r' || ch == '\n') {
                    if (ch == '\r' && i + 1 < text.length() && text.charAt(i + 1) == '\n') {
                        i++;
                    }
                    field.append('\n');
                } else {
                    field.append(ch);
                }
            } else if (ch == '"') {
                if (field.length() > 0) {
                    throw new ApiException(400, "The CSV contains a quote in the middle of an unquoted field.");
                }
                quoted = true;
            } else if (ch == ',') {
                row.add(field.toString());
                field.setLength(0);
            } else if (ch == '\r' || ch == '\n') {
                if (ch == '\r' && i + 1 < text.length() && text.charAt(i + 1) == '\n') {
                    i++;
                }
                row.add(field.toString());

                if (hasText(row)) {
                    rows.add(row);
                }

                row = new ArrayList<>();
                field.setLength(0);
            } else {
                field.append(ch);
            }
        }

        if (quoted) {
            throw new ApiException(400, "The CSV contains an unfinished quoted field.");
        }

        row.add(field.toString());

        if (hasText(row)) {
            rows.add(row);
        }

        return rows;
    }

    private boolean hasText(List<String> row) {
        for (String value : row) {
            if (!value.trim().isEmpty()) {
                return true;
            }
        }

        return false;
    }

    private String normalizeHeader(String value) {
        return value.replace("\uFEFF", "").trim().toLowerCase().replaceAll("[\\s_-]+", "");
    }

    private int findColumn(List<String> headers, String name) {
        String[] aliases;

        if (name.equals("studentid")) {
            aliases = new String[]{"studentid", "studentnumber", "sid"};
        } else if (name.equals("name")) {
            aliases = new String[]{"name", "fullname", "studentname"};
        } else if (name.equals("email")) {
            aliases = new String[]{"email", "emailaddress"};
        } else if (name.equals("team")) {
            aliases = new String[]{"team", "teamname", "group"};
        } else {
            aliases = new String[]{"topic", "projecttopic"};
        }

        for (String alias : aliases) {
            int index = headers.indexOf(alias);

            if (index >= 0) {
                return index;
            }
        }

        return -1;
    }
}
