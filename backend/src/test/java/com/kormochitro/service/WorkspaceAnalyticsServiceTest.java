package com.kormochitro.service;

import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;

class WorkspaceAnalyticsServiceTest {

    private final WorkspaceAnalyticsService service = new WorkspaceAnalyticsService();

    @Test
    void calculatesTeamCompletionAndMemberWorkloads() {
        Map<String, Object> workspace = sampleWorkspace();

        Map<String, Object> result = service.buildAnalytics(
                workspace,
                "teacher-one",
                LocalDate.parse("2026-12-13"),
                Instant.parse("2026-12-13T12:00:00Z")
        );

        Map<String, Object> completion = (Map<String, Object>) result.get("teamCompletion");
        assertEquals(25, completion.get("team-one"));

        Map<String, Object> statusCounts =
                (Map<String, Object>) ((Map<String, Object>) result.get("teamStatusCounts")).get("team-one");
        assertEquals(1, statusCounts.get("completed"));
        assertEquals(1, statusCounts.get("inProgress"));
        assertEquals(2, statusCounts.get("inReview"));
        assertEquals(0, statusCounts.get("pending"));
        assertEquals(4, statusCounts.get("taskCount"));

        Map<String, Object> assignmentSummaries =
                (Map<String, Object>) result.get("assignmentSummaries");
        Map<String, Object> assignmentSummary =
                (Map<String, Object>) assignmentSummaries.get("assignment-one");
        assertEquals(1, assignmentSummary.get("teamCount"));
        assertEquals(2, assignmentSummary.get("studentCount"));
        assertEquals(4, assignmentSummary.get("taskCount"));
        assertEquals(1, assignmentSummary.get("completedTaskCount"));

        List<Map<String, Object>> acceptedResources =
                (List<Map<String, Object>>) result.get("acceptedResources");
        assertEquals(1, acceptedResources.size());
        Map<String, Object> acceptedResource = acceptedResources.get(0);
        assertEquals("task-three", ((Map<String, Object>) acceptedResource.get("task")).get("id"));

        assertEquals(1, result.get("unreadNotificationCount"));

        Map<String, List<Map<String, Object>>> handovers =
                (Map<String, List<Map<String, Object>>>) result.get("openHandoverRequestsByTeam");
        assertEquals(1, handovers.get("team-one").size());
        assertEquals("handover-open", handovers.get("team-one").get(0).get("id"));

        Map<String, List<Map<String, Object>>> loads =
                (Map<String, List<Map<String, Object>>>) result.get("memberTaskLoads");
        assertEquals(2, loads.get("team-one").size());
        assertEquals(2, loads.get("team-one").get(0).get("assigned"));
        assertEquals(1, loads.get("team-one").get(0).get("completed"));
        assertEquals(1, loads.get("team-one").get(0).get("open"));
        assertEquals(50, loads.get("team-one").get(0).get("percent"));
    }

    @Test
    void buildsTeacherAlertsAndAssignmentReportRows() {
        Map<String, Object> workspace = sampleWorkspace();

        Map<String, Object> result = service.buildAnalytics(
                workspace,
                "teacher-one",
                LocalDate.parse("2026-12-13"),
                Instant.parse("2026-12-13T12:00:00Z")
        );

        List<Map<String, Object>> alerts =
                (List<Map<String, Object>>) result.get("attentionItems");
        assertEquals(3, alerts.size());
        assertEquals("HIGH", alerts.get(0).get("level"));
        assertEquals("Overdue task", alerts.get(0).get("type"));

        Map<String, List<Map<String, Object>>> reports =
                (Map<String, List<Map<String, Object>>>) result.get("reportRows");
        List<Map<String, Object>> rows = reports.get("assignment-one");
        assertEquals(2, rows.size());
        assertEquals(2, rows.get(0).get("assigned"));
        assertEquals(1, rows.get(0).get("completed"));
        assertEquals(100, rows.get(0).get("firstTimePercent"));
        assertEquals("100%", rows.get(0).get("firstTime"));
        assertEquals("100%", rows.get(0).get("onTime"));
        assertEquals(2, rows.get(0).get("flags"));
    }

    @Test
    void buildsTheSignedInStudentsPortfolioInJava() {
        Map<String, Object> workspace = sampleWorkspace();

        Map<String, Object> result = service.buildAnalytics(
                workspace,
                "student-one",
                LocalDate.parse("2026-12-13"),
                Instant.parse("2026-12-13T12:00:00Z")
        );

        Map<String, Object> portfolio = (Map<String, Object>) result.get("studentPortfolio");
        assertEquals(2, ((List<?>) portfolio.get("tasks")).size());
        assertEquals(1, ((List<?>) portfolio.get("openTasks")).size());
        assertEquals(1, ((List<?>) portfolio.get("attentionTasks")).size());
        assertEquals(1, ((List<?>) portfolio.get("completed")).size());
        assertEquals(100, portfolio.get("firstTimePercent"));
        assertEquals(2.5, portfolio.get("hours"));
        assertEquals(1, portfolio.get("assignmentCount"));

        List<Map<String, Object>> skills = (List<Map<String, Object>>) portfolio.get("skillRows");
        assertEquals(true, skills.get(0).get("declared"));
        assertEquals(1, skills.get(0).get("verified"));
        assertEquals(1, skills.get(0).get("firstTime"));
    }

    @Test
    void buildsReviewQueueWithoutIncludingAlreadyReviewedTasks() {
        Map<String, Object> workspace = sampleWorkspace();

        Map<String, Object> result = service.buildAnalytics(
                workspace,
                "student-one",
                LocalDate.parse("2026-12-13"),
                Instant.parse("2026-12-13T12:00:00Z")
        );

        List<String> ids = (List<String>) result.get("reviewQueueTaskIds");
        assertEquals(List.of("task-two"), ids);
    }

    private Map<String, Object> sampleWorkspace() {
        Map<String, Object> workspace = new HashMap<>();

        List<Map<String, Object>> users = new ArrayList<>();
        users.add(row("id", "teacher-one", "name", "Teacher", "loginId", "T-01"));
        users.add(row("id", "student-one", "name", "Student One", "loginId", "S-01"));
        users.add(row("id", "student-two", "name", "Student Two", "loginId", "S-02"));

        List<Map<String, Object>> assignments = List.of(
                row("id", "assignment-one", "teacherId", "teacher-one", "title", "Project")
        );

        List<Map<String, Object>> projects = List.of(
                row("id", "team-one", "assignmentId", "assignment-one", "name", "Team One",
                        "topic", "Campus App", "memberIds", List.of("student-one", "student-two"),
                        "skills", Map.of("student-one", List.of("CODE"), "student-two", List.of()))
        );

        List<Map<String, Object>> tasks = new ArrayList<>();
        tasks.add(task("task-one", "team-one", "student-one", "IN_PROGRESS",
                "2026-12-12", null, null, "2026-12-08T00:00:00Z", 0));
        tasks.add(task("task-two", "team-one", "student-two", "IN_REVIEW",
                "2026-12-20", "2026-12-10T00:00:00Z", null, "2026-12-09T00:00:00Z", 1));
        tasks.add(task("task-three", "team-one", "student-one", "COMPLETED",
                "2026-12-12", "2026-12-11T00:00:00Z", "2026-12-11T00:00:00Z", "2026-12-08T00:00:00Z", 1));
        tasks.add(task("task-four", "team-one", "student-two", "IN_REVIEW",
                "2026-12-20", "2026-12-12T00:00:00Z", null, "2026-12-11T00:00:00Z", 1));

        List<Map<String, Object>> reviews = List.of(
                row("id", "review-one", "taskId", "task-four", "round", 1,
                        "reviewerId", "student-one", "decision", "ACCEPT",
                        "comment", "", "createdAt", "2026-12-12T01:00:00Z")
        );

        workspace.put("users", users);
        workspace.put("assignments", assignments);
        workspace.put("projects", projects);
        workspace.put("tasks", tasks);
        workspace.put("reviews", reviews);
        workspace.put("submissions", List.of(
                row("id", "submission-one", "taskId", "task-three", "round", 1,
                        "fileName", "result.pdf", "createdAt", "2026-12-12T10:00:00Z"),
                row("id", "submission-old", "taskId", "task-one", "round", 1,
                        "fileName", "old.pdf", "createdAt", "2026-12-10T10:00:00Z")
        ));
        workspace.put("notifications", List.of(
                row("id", "notice-unread", "readAt", null),
                row("id", "notice-read", "readAt", "2026-12-12T10:00:00Z")
        ));
        workspace.put("handoverRequests", List.of(
                row("id", "handover-open", "taskId", "task-one", "status", "OPEN"),
                row("id", "handover-resolved", "taskId", "task-three", "status", "RESOLVED")
        ));
        workspace.put("progress", List.of(
                row("id", "progress-one", "memberId", "student-one", "hours", 2.5),
                row("id", "progress-two", "memberId", "student-two", "hours", 1.0)
        ));
        workspace.put("audit", new ArrayList<>());
        return workspace;
    }

    private Map<String, Object> task(String id, String teamId, String assigneeId,
                                     String status, String deadline, String submittedAt,
                                     String completedAt, String createdAt, int reviewRound) {
        return row("id", id, "projectId", teamId, "assigneeId", assigneeId,
                "title", id, "taskType", "CODE", "status", status, "deadline", deadline,
                "submittedAt", submittedAt, "completedAt", completedAt,
                "createdAt", createdAt, "reviewRound", reviewRound);
    }

    private Map<String, Object> row(Object... values) {
        Map<String, Object> result = new HashMap<>();
        for (int i = 0; i < values.length; i += 2) {
            result.put(String.valueOf(values[i]), values[i + 1]);
        }
        return result;
    }
}
