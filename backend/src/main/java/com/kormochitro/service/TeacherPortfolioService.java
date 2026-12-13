package com.kormochitro.service;

import com.kormochitro.exception.ApiException;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.HashSet;
import java.util.UUID;

@Service
public class TeacherPortfolioService {

    private final SupabaseService supabaseService;

    public TeacherPortfolioService(SupabaseService supabaseService) {
        this.supabaseService = supabaseService;
    }

    public Map<String, Object> loadReport(String token, String teacherId, UUID studentId) {
        List<Map<String, Object>> teacherRows = supabaseService.selectRows(
                token, "profiles", "select=id,role&id=eq." + teacherId + "&limit=1");

        if (teacherRows == null || teacherRows.isEmpty()
                || !"TEACHER".equals(teacherRows.get(0).get("role"))) {
            throw new ApiException(403, "Only teachers can view student portfolio reports.");
        }

        List<Map<String, Object>> studentRows = supabaseService.selectRows(
                token, "profiles",
                "select=id,login_id,full_name,email,role&id=eq." + studentId + "&limit=1");

        if (studentRows == null || studentRows.isEmpty()
                || !"STUDENT".equals(studentRows.get(0).get("role"))) {
            throw new ApiException(404, "Student record not found in your classes.");
        }

        Map<String, Object> student = mapStudent(studentRows.get(0));

        List<Map<String, Object>> memberships = supabaseService.selectRows(
                token, "team_members", "select=team_id&user_id=eq." + studentId);

        List<String> teamIds = new ArrayList<>();
        for (Map<String, Object> membership : safeRows(memberships)) {
            String teamId = text(membership.get("team_id"));
            if (!teamId.isEmpty() && !teamIds.contains(teamId)) {
                teamIds.add(teamId);
            }
        }

        List<Map<String, Object>> teams = new ArrayList<>();
        if (!teamIds.isEmpty()) {
            teams = supabaseService.selectRows(token, "teams",
                    "select=id,assignment_id,name,topic,created_by&id=in.(" + String.join(",", teamIds) + ")");
        }

        List<String> assignmentIds = new ArrayList<>();
        for (Map<String, Object> team : safeRows(teams)) {
            String assignmentId = text(team.get("assignment_id"));
            if (!assignmentId.isEmpty() && !assignmentIds.contains(assignmentId)) {
                assignmentIds.add(assignmentId);
            }
        }

        List<Map<String, Object>> assignments = new ArrayList<>();
        if (!assignmentIds.isEmpty()) {
            assignments = supabaseService.selectRows(token, "assignments",
                    "select=id,title,course_name,assignment_type,start_date,deadline&id=in.("
                            + String.join(",", assignmentIds) + ")");
        }

        Map<String, Map<String, Object>> assignmentById = new HashMap<>();
        for (Map<String, Object> assignment : safeRows(assignments)) {
            assignmentById.put(text(assignment.get("id")), assignment);
        }

        List<Map<String, Object>> rawTasks = new ArrayList<>();
        if (!teamIds.isEmpty()) {
            rawTasks = supabaseService.selectRows(token, "tasks",
                    "select=id,team_id,title,task_type,description,expected_result,deadline,status,review_round,completed_at,created_at"
                            + "&team_id=in.(" + String.join(",", teamIds) + ")"
                            + "&assignee_id=eq." + studentId);
        }

        List<String> taskIds = new ArrayList<>();
        for (Map<String, Object> task : safeRows(rawTasks)) {
            String taskId = text(task.get("id"));
            if (!taskId.isEmpty()) {
                taskIds.add(taskId);
            }
        }

        List<Map<String, Object>> rawSubmissions = new ArrayList<>();
        List<Map<String, Object>> rawReviews = new ArrayList<>();

        if (!taskIds.isEmpty()) {
            String taskFilter = "task_id=in.(" + String.join(",", taskIds) + ")";
            rawSubmissions = supabaseService.selectRows(token, "task_submissions",
                    "select=task_id,round,file_name,external_url,note,created_at&" + taskFilter
                            + "&order=round.asc");
            rawReviews = supabaseService.selectRows(token, "reviews",
                    "select=task_id,round,decision,comment,created_at&" + taskFilter
                            + "&order=round.asc,created_at.asc");
        }

        Map<String, List<Map<String, Object>>> submissionsByTask = groupRows(rawSubmissions, "task_id");
        Map<String, List<Map<String, Object>>> reviewsByTask = groupRows(rawReviews, "task_id");
        Map<String, List<Map<String, Object>>> tasksByTeam = new HashMap<>();

        for (Map<String, Object> rawTask : safeRows(rawTasks)) {
            String taskId = text(rawTask.get("id"));
            Map<String, Object> task = mapTask(rawTask);
            task.put("submissions", mapSubmissions(submissionsByTask.get(taskId)));
            task.put("reviews", mapReviews(reviewsByTask.get(taskId)));

            String teamId = text(rawTask.get("team_id"));
            tasksByTeam.computeIfAbsent(teamId, key -> new ArrayList<>()).add(task);
        }

        List<Map<String, Object>> realProjects = new ArrayList<>();

        for (Map<String, Object> team : safeRows(teams)) {
            Map<String, Object> assignment = assignmentById.get(text(team.get("assignment_id")));
            if (assignment == null) {
                continue;
            }

            List<Map<String, Object>> projectTasks =
                    tasksByTeam.getOrDefault(text(team.get("id")), new ArrayList<>());

            Collections.sort(projectTasks, new Comparator<Map<String, Object>>() {
                @Override
                public int compare(Map<String, Object> first, Map<String, Object> second) {
                    int order = text(first.get("createdAt")).compareTo(text(second.get("createdAt")));
                    if (order != 0) {
                        return order;
                    }
                    return text(first.get("title")).compareTo(text(second.get("title")));
                }
            });

            Map<String, Object> project = new HashMap<>();
            project.put("id", team.get("id"));
            project.put("assignmentId", assignment.get("id"));
            project.put("title", assignment.get("title"));
            project.put("courseName", valueOrEmpty(assignment.get("course_name")));
            project.put("courseLabel", valueOrEmpty(assignment.get("course_name")));
            project.put("assignmentType", assignment.get("assignment_type"));
            project.put("startDate", assignment.get("start_date"));
            project.put("deadline", assignment.get("deadline"));
            project.put("teamName", team.get("name"));
            project.put("topic", team.get("topic"));
            project.put("roleTitle", studentId.toString().equals(text(team.get("created_by")))
                    ? "Team lead" : "Team member");
            project.put("summary", "Recorded participation in this Kormochitro assignment and team.");
            project.put("contribution", "Task ownership and accepted work are calculated from the student's assigned task records.");
            project.put("technologies", new ArrayList<>());
            project.put("isDemo", false);
            project.put("source", "Recorded Kormochitro activity");
            project.put("tasks", projectTasks);
            realProjects.add(project);
        }

        Collections.sort(realProjects, new Comparator<Map<String, Object>>() {
            @Override
            public int compare(Map<String, Object> first, Map<String, Object> second) {
                String firstDate = text(first.get("startDate"));
                String secondDate = text(second.get("startDate"));
                if (firstDate.isEmpty() && !secondDate.isEmpty()) return 1;
                if (!firstDate.isEmpty() && secondDate.isEmpty()) return -1;
                int dateOrder = firstDate.compareTo(secondDate);
                if (dateOrder != 0) return dateOrder;
                return text(first.get("title")).compareTo(text(second.get("title")));
            }
        });

        List<Map<String, Object>> sampleRows = supabaseService.selectRows(
                token, "student_portfolio_demo_projects",
                "select=*&student_id=eq." + studentId);

        List<Map<String, Object>> sampleProjects = new ArrayList<>();
        for (Map<String, Object> sample : safeRows(sampleRows)) {
            sampleProjects.add(mapSampleProject(sample));
        }

        Collections.sort(sampleProjects, new Comparator<Map<String, Object>>() {
            @Override
            public int compare(Map<String, Object> first, Map<String, Object> second) {
                String firstDate = text(first.get("startDate"));
                String secondDate = text(second.get("startDate"));
                if (firstDate.isEmpty() && !secondDate.isEmpty()) return 1;
                if (!firstDate.isEmpty() && secondDate.isEmpty()) return -1;
                int dateOrder = firstDate.compareTo(secondDate);
                if (dateOrder != 0) return dateOrder;
                return text(first.get("title")).compareTo(text(second.get("title")));
            }
        });

        Map<String, Object> report = new HashMap<>();
        report.put("student", student);
        report.put("projects", realProjects);
        report.put("sampleProjects", sampleProjects);
        report.put("generatedAt", Instant.now().toString());
        return report;
    }

    private Map<String, Object> mapStudent(Map<String, Object> row) {
        Map<String, Object> student = new HashMap<>();
        student.put("id", row.get("id"));
        student.put("loginId", row.get("login_id"));
        student.put("name", row.get("full_name"));
        student.put("email", row.get("email"));
        return student;
    }

    private Map<String, Object> mapTask(Map<String, Object> row) {
        Map<String, Object> task = new HashMap<>();
        task.put("id", row.get("id"));
        task.put("title", row.get("title"));
        task.put("taskType", row.get("task_type"));
        task.put("description", valueOrEmpty(row.get("description")));
        task.put("expectedResult", valueOrEmpty(row.get("expected_result")));
        task.put("deadline", row.get("deadline"));
        task.put("status", row.get("status"));
        task.put("reviewRound", row.get("review_round"));
        task.put("completedAt", row.get("completed_at"));
        task.put("createdAt", row.get("created_at"));
        return task;
    }

    private List<Map<String, Object>> mapSubmissions(List<Map<String, Object>> rows) {
        List<Map<String, Object>> result = new ArrayList<>();
        for (Map<String, Object> row : safeRows(rows)) {
            Map<String, Object> item = new HashMap<>();
            item.put("round", row.get("round"));
            item.put("fileName", row.get("file_name"));
            item.put("externalUrl", row.get("external_url"));
            item.put("note", valueOrEmpty(row.get("note")));
            item.put("createdAt", row.get("created_at"));
            result.add(item);
        }
        return result;
    }

    private List<Map<String, Object>> mapReviews(List<Map<String, Object>> rows) {
        List<Map<String, Object>> result = new ArrayList<>();
        for (Map<String, Object> row : safeRows(rows)) {
            Map<String, Object> item = new HashMap<>();
            item.put("round", row.get("round"));
            item.put("decision", row.get("decision"));
            item.put("comment", row.get("comment"));
            item.put("createdAt", row.get("created_at"));
            result.add(item);
        }
        return result;
    }

    private Map<String, Object> mapSampleProject(Map<String, Object> row) {
        Map<String, Object> project = new HashMap<>();
        project.put("id", row.get("id"));
        project.put("title", row.get("title"));
        project.put("courseName", valueOrEmpty(row.get("course_label")));
        project.put("courseLabel", valueOrEmpty(row.get("course_label")));
        project.put("assignmentType", row.get("assignment_type"));
        project.put("startDate", row.get("started_on"));
        project.put("deadline", row.get("completed_on"));
        project.put("teamName", valueOrEmpty(row.get("team_name")));
        project.put("topic", valueOrEmpty(row.get("topic")));
        project.put("roleTitle", valueOrEmpty(row.get("role_title")));
        project.put("summary", valueOrEmpty(row.get("summary")));
        project.put("contribution", valueOrEmpty(row.get("contribution")));
        project.put("technologies", row.get("technologies"));
        project.put("tasks", row.get("tasks"));
        project.put("isDemo", true);
        project.put("source", "Illustrative sample portfolio content");
        return project;
    }

    private Map<String, List<Map<String, Object>>> groupRows(
            List<Map<String, Object>> rows, String key) {
        Map<String, List<Map<String, Object>>> result = new HashMap<>();
        for (Map<String, Object> row : safeRows(rows)) {
            String id = text(row.get(key));
            result.computeIfAbsent(id, value -> new ArrayList<>()).add(row);
        }
        return result;
    }

    private List<Map<String, Object>> safeRows(List<Map<String, Object>> rows) {
        return rows == null ? new ArrayList<>() : rows;
    }

    private String valueOrEmpty(Object value) {
        return value == null ? "" : String.valueOf(value);
    }

    private String text(Object value) {
        return value == null ? "" : String.valueOf(value);
    }
}
