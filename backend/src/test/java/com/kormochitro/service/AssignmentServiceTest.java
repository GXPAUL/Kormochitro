package com.kormochitro.service;

import com.kormochitro.exception.ApiException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AssignmentServiceTest {

    @Mock
    private SupabaseService supabaseService;

    @Test
    void createsAssignmentWithTeacherFromVerifiedIdentity() {
        AssignmentService service = new AssignmentService(supabaseService);
        Map<String, Object> input = new HashMap<>();
        input.put("title", "  Java Project  ");
        input.put("course_name", "  OOP  ");
        input.put("description", "  Group assignment  ");
        input.put("assignment_type", "PRESENTATION");
        input.put("start_date", "2026-12-13");
        input.put("deadline", "2026-12-20");
        input.put("max_team_size", 4);

        when(supabaseService.insertAssignment(eq("access-token"), org.mockito.ArgumentMatchers.anyMap()))
                .thenAnswer(invocation -> invocation.getArgument(1));

        Map<String, Object> result =
                service.createAssignment("access-token", "teacher-id-from-token", input);

        assertEquals("teacher-id-from-token", result.get("teacher_id"));
        assertEquals("Java Project", result.get("title"));
        assertEquals("OOP", result.get("course_name"));
        assertEquals("Group assignment", result.get("description"));
        assertEquals(4, result.get("max_team_size"));
        assertTrue(String.valueOf(result.get("join_code")).matches("KRM-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}"));

        ArgumentCaptor<Map<String, Object>> captor = ArgumentCaptor.forClass(Map.class);
        verify(supabaseService).insertAssignment(eq("access-token"), captor.capture());
        assertEquals("PRESENTATION", captor.getValue().get("assignment_type"));
    }

    @Test
    void rejectsInvalidCalendarDates() {
        AssignmentService service = new AssignmentService(supabaseService);

        assertThrows(ApiException.class,
                () -> service.createAssignment("access-token", "teacher-id",
                        input("2026-02-30", "2026-03-02")));
        verifyNoInteractions(supabaseService);
    }

    @Test
    void rejectsDeadlineBeforeStartDate() {
        AssignmentService service = new AssignmentService(supabaseService);

        assertThrows(ApiException.class,
                () -> service.createAssignment("access-token", "teacher-id",
                        input("2026-12-20", "2026-12-13")));
        verifyNoInteractions(supabaseService);
    }

    @Test
    void rejectsUnsupportedAssignmentType() {
        AssignmentService service = new AssignmentService(supabaseService);
        Map<String, Object> input = input("2026-12-13", "2026-12-20");
        input.put("assignment_type", "SOFTWARE_PROJECT");

        assertThrows(ApiException.class,
                () -> service.createAssignment("access-token", "teacher-id", input));
        verifyNoInteractions(supabaseService);
    }

    private Map<String, Object> input(String start, String deadline) {
        Map<String, Object> input = new HashMap<>();
        input.put("title", "Java Project");
        input.put("assignment_type", "LAB_PROJECT");
        input.put("start_date", start);
        input.put("deadline", deadline);
        input.put("max_team_size", 3);
        return input;
    }
}
