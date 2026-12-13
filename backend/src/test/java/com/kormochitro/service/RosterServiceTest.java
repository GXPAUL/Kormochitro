package com.kormochitro.service;

import com.kormochitro.exception.ApiException;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class RosterServiceTest {

    private final RosterService service = new RosterService();

    @Test
    void parsesCsvWithAliasesAndQuotedComma() {
        String csv = "Student Number,Full Name,Email Address,Group,Project Topic\r\n"
                + "ABC-15-100,\"Halder, Gopal\",gopal@example.com,Team A,Campus App";

        List<Map<String, Object>> students = service.parseCsv(csv);

        assertEquals(1, students.size());
        assertEquals("ABC-15-100", students.get(0).get("student_id"));
        assertEquals("Halder, Gopal", students.get(0).get("name"));
        assertEquals("team A", students.get(0).get("team"));
    }

    @Test
    void rejectsDuplicateStudentIds() {
        String csv = "StudentID,Name,Email,Team,Topic\n"
                + "252-15-100,Gopal,gopal@example.com,Team A,Campus App\n"
                + "252-15-100,Other,other@example.com,Team B,Library App";

        assertThrows(ApiException.class, () -> service.parseCsv(csv));
    }

    @Test
    void rejectsDifferentTopicsForTheSameTeam() {
        String csv = "StudentID,Name,Email,Team,Topic\n"
                + "252-15-100,Gopal,gopal@example.com,Team A,Campus App\n"
                + "252-15-101,Other,other@example.com,team a,Library App";

        assertThrows(ApiException.class, () -> service.parseCsv(csv));
    }

    @Test
    void rejectsUnfinishedQuotedField() {
        String csv = "StudentID,Name,Email,Team,Topic\n"
                + "252-15-100,\"Gopal,gopal@example.com,Team A,Campus App";

        assertThrows(ApiException.class, () -> service.parseCsv(csv));
    }
}
