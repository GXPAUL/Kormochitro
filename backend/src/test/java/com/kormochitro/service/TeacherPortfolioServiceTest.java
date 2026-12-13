package com.kormochitro.service;

import com.kormochitro.exception.ApiException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class TeacherPortfolioServiceTest {

    @Mock
    private SupabaseService supabaseService;

    @Test
    void assemblesTeacherPortfolioRecordsInJava() {
        String teacherId = UUID.randomUUID().toString();
        UUID studentId = UUID.randomUUID();
        String teamId = UUID.randomUUID().toString();
        String assignmentId = UUID.randomUUID().toString();
        String taskId = UUID.randomUUID().toString();

        when(supabaseService.selectRows(eq("token"), eq("profiles"), anyString()))
                .thenAnswer(invocation -> {
                    String query = invocation.getArgument(2);
                    if (query.contains(teacherId)) {
                        return List.of(row("id", teacherId, "role", "TEACHER"));
                    }
                    return List.of(row("id", studentId.toString(), "login_id", "252-15-186",
                            "full_name", "Student One", "email", "student@example.com", "role", "STUDENT"));
                });

        when(supabaseService.selectRows(eq("token"), eq("team_members"), anyString()))
                .thenReturn(List.of(row("team_id", teamId)));
        when(supabaseService.selectRows(eq("token"), eq("teams"), anyString()))
                .thenReturn(List.of(row("id", teamId, "assignment_id", assignmentId,
                        "name", "Team Alpha", "topic", "Campus App", "created_by", studentId.toString())));
        when(supabaseService.selectRows(eq("token"), eq("assignments"), anyString()))
                .thenReturn(List.of(row("id", assignmentId, "title", "Java Project",
                        "course_name", "OOP", "assignment_type", "PRESENTATION",
                        "start_date", "2026-12-01", "deadline", "2026-12-20")));
        when(supabaseService.selectRows(eq("token"), eq("tasks"), anyString()))
                .thenReturn(List.of(row("id", taskId, "team_id", teamId, "title", "Build the UI",
                        "task_type", "CODE", "description", "Create the page",
                        "expected_result", "Working page", "deadline", "2026-12-10",
                        "status", "COMPLETED", "review_round", 1,
                        "completed_at", "2026-12-09T10:00:00Z",
                        "created_at", "2026-12-02T10:00:00Z")));
        when(supabaseService.selectRows(eq("token"), eq("task_submissions"), anyString()))
                .thenReturn(List.of(row("task_id", taskId, "round", 1, "file_name", "report.pdf",
                        "external_url", null, "note", "Final report",
                        "created_at", "2026-12-08T10:00:00Z")));
        when(supabaseService.selectRows(eq("token"), eq("reviews"), anyString()))
                .thenReturn(List.of(row("task_id", taskId, "round", 1, "decision", "ACCEPT",
                        "comment", "Looks good", "created_at", "2026-12-09T10:00:00Z")));
        when(supabaseService.selectRows(eq("token"), eq("student_portfolio_demo_projects"), anyString()))
                .thenReturn(List.of(row("id", "sample-one", "title", "Sample Project",
                        "course_label", "Sample course", "assignment_type", "LAB_PROJECT",
                        "team_name", "Sample Team", "topic", "Example topic", "role_title", "Developer",
                        "summary", "Sample summary", "contribution", "Sample contribution",
                        "technologies", List.of("Java"), "tasks", List.of(), "started_on", "2026-11-01",
                        "completed_on", "2026-11-20")));

        TeacherPortfolioService service = new TeacherPortfolioService(supabaseService);
        Map<String, Object> report = service.loadReport("token", teacherId, studentId);

        Map<String, Object> student = (Map<String, Object>) report.get("student");
        assertEquals("Student One", student.get("name"));

        List<Map<String, Object>> projects = (List<Map<String, Object>>) report.get("projects");
        assertEquals(1, projects.size());
        assertEquals("Team Alpha", projects.get(0).get("teamName"));

        List<Map<String, Object>> tasks = (List<Map<String, Object>>) projects.get(0).get("tasks");
        assertEquals(1, tasks.size());
        assertEquals("Build the UI", tasks.get(0).get("title"));
        assertEquals(1, ((List<?>) tasks.get(0).get("submissions")).size());
        assertEquals(1, ((List<?>) tasks.get(0).get("reviews")).size());

        List<Map<String, Object>> samples = (List<Map<String, Object>>) report.get("sampleProjects");
        assertEquals(1, samples.size());
        assertEquals(true, samples.get(0).get("isDemo"));

        verify(supabaseService).selectRows(eq("token"), eq("student_portfolio_demo_projects"), anyString());
    }

    @Test
    void rejectsNonTeacherBeforeReadingStudentRecords() {
        String viewerId = UUID.randomUUID().toString();
        UUID studentId = UUID.randomUUID();

        when(supabaseService.selectRows(eq("token"), eq("profiles"), anyString()))
                .thenReturn(List.of(row("id", viewerId, "role", "STUDENT")));

        TeacherPortfolioService service = new TeacherPortfolioService(supabaseService);

        ApiException error = assertThrows(ApiException.class,
                () -> service.loadReport("token", viewerId, studentId));

        assertEquals(403, error.getStatusCode());
        verifyNoMoreInteractions(supabaseService);
    }

    @Test
    void doesNotReturnAStudentOutsideTheTeachersVisibleAssignments() {
        String teacherId = UUID.randomUUID().toString();
        UUID studentId = UUID.randomUUID();

        when(supabaseService.selectRows(eq("token"), eq("profiles"), anyString()))
                .thenReturn(List.of(row("id", teacherId, "role", "TEACHER")))
                .thenReturn(new ArrayList<>());

        TeacherPortfolioService service = new TeacherPortfolioService(supabaseService);

        ApiException error = assertThrows(ApiException.class,
                () -> service.loadReport("token", teacherId, studentId));

        assertEquals(404, error.getStatusCode());
        verify(supabaseService, times(2)).selectRows(eq("token"), eq("profiles"), anyString());
    }

    private Map<String, Object> row(Object... values) {
        Map<String, Object> result = new HashMap<>();
        for (int i = 0; i < values.length; i += 2) {
            result.put(String.valueOf(values[i]), values[i + 1]);
        }
        return result;
    }
}
