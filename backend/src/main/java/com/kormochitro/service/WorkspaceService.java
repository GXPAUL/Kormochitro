package com.kormochitro.service;

import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class WorkspaceService {

    private final SupabaseService supabaseService;
    private final WorkspaceAnalyticsService workspaceAnalyticsService;

    public WorkspaceService(SupabaseService supabaseService,
                            WorkspaceAnalyticsService workspaceAnalyticsService) {
        this.supabaseService = supabaseService;
        this.workspaceAnalyticsService = workspaceAnalyticsService;
    }

    public Map<String, Object> loadWorkspace(String userId, String token) {
        List<Map<String, Object>> profileRows = supabaseService.selectRows(token, "profiles", "select=*&id=eq." + userId + "&limit=1");

        if (profileRows == null || profileRows.isEmpty()) {
            throw new RuntimeException("Your student or teacher profile was not found.");
        }

        List<Map<String, Object>> profiles = supabaseService.selectRows(token, "profiles", "select=*");
        List<Map<String, Object>> assignments = supabaseService.selectRows(token, "assignments", "select=*");
        List<Map<String, Object>> teams = supabaseService.selectRows(token, "teams", "select=*");
        List<Map<String, Object>> members = supabaseService.selectRows(token, "team_members", "select=*");
        List<Map<String, Object>> tasks = supabaseService.selectRows(token, "tasks", "select=*");
        List<Map<String, Object>> progress = supabaseService.selectRows(token, "progress_updates", "select=*");
        List<Map<String, Object>> submissions = supabaseService.selectRows(token, "task_submissions", "select=*&order=created_at.asc");
        List<Map<String, Object>> reviews = supabaseService.selectRows(token, "reviews", "select=*");
        List<Map<String, Object>> audit = supabaseService.selectRows(token, "audit_log", "select=*");
        List<Map<String, Object>> notifications = supabaseService.selectRows(token, "notifications", "select=*&order=created_at.desc&limit=100");
        List<Map<String, Object>> handovers = supabaseService.selectRows(token, "task_handover_requests", "select=*&order=created_at.desc");
        List<Map<String, Object>> distributions = supabaseService.selectRows(token, "task_distribution_allocations", "select=*");
        List<Map<String, Object>> distributionParents = supabaseService.selectRows(token, "task_distribution_parent_tasks", "select=*&order=display_order.asc");

        Map<String, Object> workspace = new HashMap<>();
        workspace.put("sessionUserId", userId);
        workspace.put("profile", mapProfile(profileRows.get(0)));
        workspace.put("users", mapProfiles(profiles));
        workspace.put("assignments", mapAssignments(assignments));
        workspace.put("projects", mapTeams(teams, members));
        workspace.put("tasks", mapTasks(tasks));
        workspace.put("taskDistributions", mapDistributions(distributions));
        workspace.put("taskDistributionParents", mapDistributionParents(distributionParents));
        workspace.put("progress", mapProgress(progress));
        workspace.put("submissions", mapSubmissions(submissions, token));
        workspace.put("reviews", mapReviews(reviews));
        workspace.put("audit", mapAudit(audit));
        workspace.put("notifications", mapNotifications(notifications));
        workspace.put("handoverRequests", mapHandovers(handovers));
        workspace.put("connected", true);
        workspace.put("javaAnalytics", workspaceAnalyticsService.buildAnalytics(workspace, userId));

        return workspace;
    }

    private Map<String, Object> mapProfile(Map<String, Object> row) {
        Map<String, Object> profile = new HashMap<>();
        profile.put("id", row.get("id"));
        profile.put("loginId", row.get("login_id"));
        profile.put("name", row.get("full_name"));
        profile.put("email", row.get("email"));
        profile.put("role", row.get("role"));
        return profile;
    }

    private List<Map<String, Object>> mapProfiles(List<Map<String, Object>> rows) {
        List<Map<String, Object>> result = new ArrayList<>();

        for (Map<String, Object> row : rows) {
            result.add(mapProfile(row));
        }

        return result;
    }

    private List<Map<String, Object>> mapAssignments(List<Map<String, Object>> rows) {
        List<Map<String, Object>> result = new ArrayList<>();

        for (Map<String, Object> row : rows) {
            Map<String, Object> item = new HashMap<>();
            item.put("id", row.get("id"));
            item.put("teacherId", row.get("teacher_id"));
            item.put("title", row.get("title"));
            item.put("courseName", valueOrEmpty(row.get("course_name")));
            item.put("description", valueOrEmpty(row.get("description")));
            item.put("templateKey", row.get("template_key"));
            item.put("assignmentType", row.get("assignment_type"));
            item.put("startDate", row.get("start_date"));
            item.put("deadline", row.get("deadline"));
            item.put("maxTeamSize", row.get("max_team_size"));
            item.put("joinCode", row.get("join_code"));
            item.put("createdAt", row.get("created_at"));
            result.add(item);
        }

        return result;
    }

    private List<Map<String, Object>> mapTeams(List<Map<String, Object>> teams, List<Map<String, Object>> members) {
        List<Map<String, Object>> result = new ArrayList<>();

        for (Map<String, Object> team : teams) {
            List<String> memberIds = new ArrayList<>();
            Map<String, Object> skills = new HashMap<>();

            for (Map<String, Object> member : members) {
                if (team.get("id").equals(member.get("team_id"))) {
                    String userId = String.valueOf(member.get("user_id"));
                    memberIds.add(userId);
                    skills.put(userId, valueOrEmptyList(member.get("skills")));
                }
            }

            Map<String, Object> item = new HashMap<>();
            item.put("id", team.get("id"));
            item.put("assignmentId", team.get("assignment_id"));
            item.put("name", team.get("name"));
            item.put("topic", team.get("topic"));
            item.put("createdBy", team.get("created_by"));
            item.put("memberIds", memberIds);
            item.put("skills", skills);
            result.add(item);
        }

        return result;
    }

    private List<Map<String, Object>> mapTasks(List<Map<String, Object>> rows) {
        List<Map<String, Object>> result = new ArrayList<>();

        for (Map<String, Object> row : rows) {
            Map<String, Object> item = new HashMap<>();
            item.put("id", row.get("id"));
            item.put("projectId", row.get("team_id"));
            item.put("title", row.get("title"));
            item.put("description", valueOrEmpty(row.get("description")));
            item.put("taskType", row.get("task_type"));
            item.put("expectedResult", valueOrEmpty(row.get("expected_result")));
            item.put("effortPoints", row.get("effort_points"));
            item.put("workloadPoints", row.getOrDefault("workload_points", 10));
            item.put("parentTaskId", row.get("parent_task_id"));
            item.put("deadline", row.get("deadline"));
            item.put("assigneeId", row.get("assignee_id"));
            item.put("status", row.get("status"));
            item.put("reviewRound", row.get("review_round"));
            item.put("assignReason", valueOrEmpty(row.get("assign_reason")));
            item.put("submittedAt", row.get("submitted_at"));
            item.put("completedAt", row.get("completed_at"));
            item.put("evidence", valueOrEmpty(row.get("evidence")));
            item.put("createdAt", row.get("created_at"));
            item.put("priority", "MEDIUM");
            result.add(item);
        }

        return result;
    }

    private List<Map<String, Object>> mapDistributions(List<Map<String, Object>> rows) {
        List<Map<String, Object>> result = new ArrayList<>();

        for (Map<String, Object> row : rows) {
            Map<String, Object> item = new HashMap<>();
            item.put("id", row.get("id"));
            item.put("teamId", row.get("team_id"));
            item.put("templateKey", row.get("template_key"));
            item.put("teamSize", row.get("team_size"));
            item.put("generatedBy", row.get("generated_by"));
            item.put("createdAt", row.get("created_at"));
            result.add(item);
        }

        return result;
    }

    private List<Map<String, Object>> mapDistributionParents(List<Map<String, Object>> rows) {
        List<Map<String, Object>> result = new ArrayList<>();

        for (Map<String, Object> row : rows) {
            Map<String, Object> item = new HashMap<>();
            item.put("id", row.get("id"));
            item.put("allocationId", row.get("allocation_id"));
            item.put("teamId", row.get("team_id"));
            item.put("parentCode", row.get("parent_code"));
            item.put("title", row.get("title"));
            item.put("assigneeId", row.get("assignee_id"));
            item.put("displayOrder", row.get("display_order"));
            item.put("createdAt", row.get("created_at"));
            result.add(item);
        }

        return result;
    }

    private List<Map<String, Object>> mapProgress(List<Map<String, Object>> rows) {
        List<Map<String, Object>> result = new ArrayList<>();

        for (Map<String, Object> row : rows) {
            Map<String, Object> item = new HashMap<>();
            item.put("id", row.get("id"));
            item.put("taskId", row.get("task_id"));
            item.put("memberId", row.get("member_id"));
            item.put("hours", row.get("hours"));
            item.put("note", row.get("note"));
            item.put("createdAt", row.get("created_at"));
            result.add(item);
        }

        return result;
    }

    private List<Map<String, Object>> mapSubmissions(List<Map<String, Object>> rows, String token) {
        List<Map<String, Object>> result = new ArrayList<>();

        for (Map<String, Object> row : rows) {
            String storagePath = valueOrNull(row.get("storage_path"));
            String signedUrl = null;

            if (storagePath != null) {
                signedUrl = supabaseService.createSignedUrl(token, storagePath);
            }

            Map<String, Object> item = new HashMap<>();
            item.put("id", row.get("id"));
            item.put("taskId", row.get("task_id"));
            item.put("round", row.get("round"));
            item.put("submittedBy", row.get("submitted_by"));
            item.put("storagePath", storagePath);
            item.put("fileName", row.get("file_name"));
            item.put("mimeType", row.get("mime_type"));
            item.put("signedUrl", signedUrl);
            item.put("externalUrl", row.get("external_url"));
            item.put("legacyReference", row.get("legacy_reference"));
            item.put("note", valueOrEmpty(row.get("note")));
            item.put("createdAt", row.get("created_at"));
            result.add(item);
        }

        return result;
    }

    private List<Map<String, Object>> mapReviews(List<Map<String, Object>> rows) {
        List<Map<String, Object>> result = new ArrayList<>();

        for (Map<String, Object> row : rows) {
            Map<String, Object> item = new HashMap<>();
            item.put("id", row.get("id"));
            item.put("taskId", row.get("task_id"));
            item.put("round", row.get("round"));
            item.put("reviewerId", row.get("reviewer_id"));
            item.put("decision", row.get("decision"));
            item.put("comment", valueOrEmpty(row.get("comment")));
            item.put("createdAt", row.get("created_at"));
            result.add(item);
        }

        return result;
    }

    private List<Map<String, Object>> mapAudit(List<Map<String, Object>> rows) {
        List<Map<String, Object>> result = new ArrayList<>();

        for (Map<String, Object> row : rows) {
            Map<String, Object> item = new HashMap<>();
            item.put("id", row.get("id"));
            item.put("projectId", row.get("team_id"));
            item.put("taskId", row.get("task_id"));
            item.put("actorId", row.get("actor_id"));
            item.put("action", row.get("action"));
            item.put("note", valueOrEmpty(row.get("note")));
            item.put("createdAt", row.get("created_at"));
            result.add(item);
        }

        return result;
    }

    private List<Map<String, Object>> mapNotifications(List<Map<String, Object>> rows) {
        List<Map<String, Object>> result = new ArrayList<>();

        for (Map<String, Object> row : rows) {
            Map<String, Object> item = new HashMap<>();
            item.put("id", row.get("id"));
            item.put("recipientId", row.get("recipient_id"));
            item.put("teamId", row.get("team_id"));
            item.put("taskId", row.get("task_id"));
            item.put("title", row.get("title"));
            item.put("body", valueOrEmpty(row.get("body")));
            item.put("targetPage", valueOrDefault(row.get("target_page"), "My Work"));
            item.put("readAt", row.get("read_at"));
            item.put("createdAt", row.get("created_at"));
            result.add(item);
        }

        return result;
    }

    private List<Map<String, Object>> mapHandovers(List<Map<String, Object>> rows) {
        List<Map<String, Object>> result = new ArrayList<>();

        for (Map<String, Object> row : rows) {
            Map<String, Object> item = new HashMap<>();
            item.put("id", row.get("id"));
            item.put("taskId", row.get("task_id"));
            item.put("requestedBy", row.get("requested_by"));
            item.put("reason", row.get("reason"));
            item.put("status", row.get("status"));
            item.put("resolvedBy", row.get("resolved_by"));
            item.put("resolvedTo", row.get("resolved_to"));
            item.put("resolutionNote", valueOrEmpty(row.get("resolution_note")));
            item.put("resolvedAt", row.get("resolved_at"));
            item.put("createdAt", row.get("created_at"));
            result.add(item);
        }

        return result;
    }

    private String valueOrEmpty(Object value) {
        return value == null ? "" : String.valueOf(value);
    }

    private String valueOrDefault(Object value, String defaultValue) {
        return value == null ? defaultValue : String.valueOf(value);
    }

    private String valueOrNull(Object value) {
        if (value == null) {
            return null;
        }

        String text = String.valueOf(value);
        return text.isEmpty() ? null : text;
    }

    private List<?> valueOrEmptyList(Object value) {
        if (value instanceof List<?>) {
            return (List<?>) value;
        }

        return new ArrayList<>();
    }
}
