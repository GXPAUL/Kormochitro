package com.kormochitro.service;

import com.kormochitro.exception.ApiException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

@ExtendWith(MockitoExtension.class)
class TaskActionServiceTest {

    @Mock
    private SupabaseService supabaseService;

    @Test
    void createsFlexibleTaskWithCleanValues() {
        TaskActionService service = new TaskActionService(supabaseService);
        UUID teamId = UUID.randomUUID();
        UUID memberId = UUID.randomUUID();

        Map<String, Object> input = new HashMap<>();
        input.put("title", "  Build dashboard  ");
        input.put("description", " Instructions ");
        input.put("expectedResult", " Working page ");
        input.put("taskType", "code");
        input.put("deadline", "2026-12-20");
        input.put("assigneeId", memberId.toString());

        service.createFlexibleTask("token", teamId, input);

        ArgumentCaptor<Map<String, Object>> captor = ArgumentCaptor.forClass(Map.class);
        verify(supabaseService).callRpc(eq("token"), eq("create_flexible_team_task"), captor.capture());

        Map<String, Object> task = (Map<String, Object>) captor.getValue().get("p_task");
        assertEquals("Build dashboard", task.get("title"));
        assertEquals("CODE", task.get("task_type"));
        assertEquals(memberId.toString(), task.get("assignee_id"));
    }

    @Test
    void rejectsAnInvalidFlexibleTaskCategory() {
        TaskActionService service = new TaskActionService(supabaseService);

        Map<String, Object> input = new HashMap<>();
        input.put("title", "Valid title");
        input.put("taskType", "UNKNOWN");
        input.put("deadline", "2026-12-20");

        assertThrows(ApiException.class,
                () -> service.createFlexibleTask("token", UUID.randomUUID(), input));
        verifyNoInteractions(supabaseService);
    }

    @Test
    void rejectsEmptyHandoverReason() {
        TaskActionService service = new TaskActionService(supabaseService);
        Map<String, Object> input = new HashMap<>();
        input.put("reason", " ");

        assertThrows(ApiException.class,
                () -> service.requestHandover("token", UUID.randomUUID(), input));
        verifyNoInteractions(supabaseService);
    }

    @Test
    void rejectsInvalidProgressHours() {
        TaskActionService service = new TaskActionService(supabaseService);
        Map<String, Object> input = new HashMap<>();
        input.put("hours", 0);
        input.put("note", "Started");

        assertThrows(ApiException.class,
                () -> service.logProgress("token", UUID.randomUUID(), input));
        verifyNoInteractions(supabaseService);
    }

    @Test
    void rejectsSubmissionWithoutFileOrLink() {
        TaskActionService service = new TaskActionService(supabaseService);
        Map<String, Object> input = new HashMap<>();

        assertThrows(ApiException.class,
                () -> service.submitTask("token", UUID.randomUUID(), input));
        verifyNoInteractions(supabaseService);
    }

    @Test
    void rejectsUnsupportedSubmissionLinkProtocol() {
        TaskActionService service = new TaskActionService(supabaseService);
        Map<String, Object> input = new HashMap<>();
        input.put("externalUrl", "ftp://files.example.com/work");

        assertThrows(ApiException.class,
                () -> service.submitTask("token", UUID.randomUUID(), input));
        verifyNoInteractions(supabaseService);
    }

    @Test
    void rejectsSubmissionNoteOverLimit() {
        TaskActionService service = new TaskActionService(supabaseService);
        Map<String, Object> input = new HashMap<>();
        input.put("externalUrl", "https://example.com/work");
        input.put("note", "x".repeat(2001));

        assertThrows(ApiException.class,
                () -> service.submitTask("token", UUID.randomUUID(), input));
        verifyNoInteractions(supabaseService);
    }

    @Test
    void rejectsReviewChangeRequestWithoutComment() {
        TaskActionService service = new TaskActionService(supabaseService);
        Map<String, Object> input = new HashMap<>();
        input.put("decision", "NEEDS_CHANGES");
        input.put("comment", " ");

        assertThrows(ApiException.class,
                () -> service.castReviewVote("token", UUID.randomUUID(), input));
        verifyNoInteractions(supabaseService);
    }

    @Test
    void rejectsInvalidTeacherDecision() {
        TaskActionService service = new TaskActionService(supabaseService);
        Map<String, Object> input = new HashMap<>();
        input.put("decision", "MAYBE");
        input.put("note", "Review");

        assertThrows(ApiException.class,
                () -> service.teacherDecision("token", UUID.randomUUID(), input));
        verifyNoInteractions(supabaseService);
    }

    @Test
    void rejectsTaskEffortOutsideAllowedRange() {
        TaskActionService service = new TaskActionService(supabaseService);
        Map<String, Object> input = new HashMap<>();
        input.put("title", "Extra work");
        input.put("task_type", "CODE");
        input.put("effort_points", 9);
        input.put("deadline", "2026-12-20");
        input.put("assignee_id", UUID.randomUUID().toString());

        assertThrows(ApiException.class,
                () -> service.addTask("token", UUID.randomUUID(), input));
        verifyNoInteractions(supabaseService);
    }

    @Test
    void rejectsDuplicateOwnersInTaskParts() {
        TaskActionService service = new TaskActionService(supabaseService);
        String memberId = UUID.randomUUID().toString();
        Map<String, Object> first = new HashMap<>();
        first.put("title", "First task");
        first.put("task_type", "CODE");
        first.put("deadline", "2026-12-20");
        first.put("assignee_id", memberId);
        Map<String, Object> second = new HashMap<>();
        second.put("title", "Second task");
        second.put("task_type", "DESIGN");
        second.put("deadline", "2026-12-20");
        second.put("assignee_id", memberId);

        Map<String, Object> input = new HashMap<>();
        input.put("tasks", java.util.List.of(first, second));

        assertThrows(ApiException.class,
                () -> service.addTaskParts("token", UUID.randomUUID(), input));
        verifyNoInteractions(supabaseService);
    }

    @Test
    void rejectsMissingHandoverAssignee() {
        TaskActionService service = new TaskActionService(supabaseService);
        Map<String, Object> input = new HashMap<>();

        assertThrows(ApiException.class,
                () -> service.resolveHandover("token", UUID.randomUUID(), input));
        verifyNoInteractions(supabaseService);
    }
}
