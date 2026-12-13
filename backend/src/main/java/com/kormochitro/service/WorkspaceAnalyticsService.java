package com.kormochitro.service;

import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@Service
public class WorkspaceAnalyticsService {

    private static final ZoneId APP_TIME_ZONE = ZoneId.of("Asia/Dhaka");
    private static final DateTimeFormatter DATE_FORMAT =
            DateTimeFormatter.ofPattern("d MMM yyyy", Locale.ENGLISH);

    public Map<String, Object> buildAnalytics(Map<String, Object> workspace, String userId) {
        return buildAnalytics(workspace, userId,
                LocalDate.now(APP_TIME_ZONE), Instant.now());
    }

    Map<String, Object> buildAnalytics(Map<String, Object> workspace, String userId,
                                       LocalDate today, Instant now) {
        List<Map<String, Object>> assignments = readMaps(workspace.get("assignments"));
        List<Map<String, Object>> projects = readMaps(workspace.get("projects"));
        List<Map<String, Object>> tasks = readMaps(workspace.get("tasks"));
        List<Map<String, Object>> users = readMaps(workspace.get("users"));
        List<Map<String, Object>> reviews = readMaps(workspace.get("reviews"));
        List<Map<String, Object>> audit = readMaps(workspace.get("audit"));
        List<Map<String, Object>> progress = readMaps(workspace.get("progress"));
        List<Map<String, Object>> submissions = readMaps(workspace.get("submissions"));
        List<Map<String, Object>> notifications = readMaps(workspace.get("notifications"));
        List<Map<String, Object>> handoverRequests = readMaps(workspace.get("handoverRequests"));

        Map<String, Integer> teamCompletion = new HashMap<>();
        Map<String, Map<String, Object>> teamStatusCounts = new HashMap<>();
        Map<String, List<Map<String, Object>>> memberTaskLoads = new HashMap<>();

        for (Map<String, Object> project : projects) {
            String teamId = text(project.get("id"));
            List<Map<String, Object>> teamTasks = tasksForTeam(tasks, teamId);
            int completed = 0;
            int inProgress = 0;
            int inReview = 0;
            int pending = 0;

            for (Map<String, Object> task : teamTasks) {
                String status = text(task.get("status"));
                if ("COMPLETED".equals(status)) {
                    completed++;
                } else if ("IN_PROGRESS".equals(status)) {
                    inProgress++;
                } else if ("IN_REVIEW".equals(status)) {
                    inReview++;
                } else if ("PENDING".equals(status)) {
                    pending++;
                }
            }

            Map<String, Object> statusCounts = new HashMap<>();
            statusCounts.put("completed", completed);
            statusCounts.put("inProgress", inProgress);
            statusCounts.put("inReview", inReview);
            statusCounts.put("pending", pending);
            statusCounts.put("taskCount", teamTasks.size());
            teamStatusCounts.put(teamId, statusCounts);

            int percentage = teamTasks.isEmpty()
                    ? 0 : Math.round(completed * 100.0f / teamTasks.size());
            teamCompletion.put(teamId, percentage);

            List<Map<String, Object>> loads = new ArrayList<>();
            for (String memberId : readStrings(project.get("memberIds"))) {
                int assigned = 0;
                int memberCompleted = 0;

                for (Map<String, Object> task : teamTasks) {
                    if (memberId.equals(text(task.get("assigneeId")))) {
                        assigned++;
                        if ("COMPLETED".equals(task.get("status"))) {
                            memberCompleted++;
                        }
                    }
                }

                Map<String, Object> load = new HashMap<>();
                load.put("userId", memberId);
                load.put("assigned", assigned);
                load.put("completed", memberCompleted);
                load.put("open", assigned - memberCompleted);
                load.put("percent", assigned == 0 ? 0 : Math.round(memberCompleted * 100.0f / assigned));
                loads.add(load);
            }

            memberTaskLoads.put(teamId, loads);
        }

        Map<String, Map<String, Object>> assignmentSummaries = new HashMap<>();

        for (Map<String, Object> assignment : assignments) {
            String assignmentId = text(assignment.get("id"));
            int teamCount = 0;
            int taskCount = 0;
            int completedTaskCount = 0;
            Set<String> studentIds = new HashSet<>();

            for (Map<String, Object> project : projects) {
                if (!assignmentId.equals(text(project.get("assignmentId")))) {
                    continue;
                }

                teamCount++;
                studentIds.addAll(readStrings(project.get("memberIds")));

                for (Map<String, Object> task : tasksForTeam(tasks, text(project.get("id")))) {
                    taskCount++;
                    if ("COMPLETED".equals(task.get("status"))) {
                        completedTaskCount++;
                    }
                }
            }

            Map<String, Object> summary = new HashMap<>();
            summary.put("teamCount", teamCount);
            summary.put("studentCount", studentIds.size());
            summary.put("taskCount", taskCount);
            summary.put("completedTaskCount", completedTaskCount);
            assignmentSummaries.put(assignmentId, summary);
        }

        Map<String, List<Map<String, Object>>> taskVotes = new HashMap<>();

        for (Map<String, Object> review : reviews) {
            String taskId = text(review.get("taskId"));
            taskVotes.computeIfAbsent(taskId, key -> new ArrayList<>()).add(review);
        }

        for (List<Map<String, Object>> votes : taskVotes.values()) {
            Collections.sort(votes, new Comparator<Map<String, Object>>() {
                @Override
                public int compare(Map<String, Object> first, Map<String, Object> second) {
                    int roundOrder = number(first.get("round")) - number(second.get("round"));
                    if (roundOrder != 0) {
                        return roundOrder;
                    }
                    return text(first.get("createdAt")).compareTo(text(second.get("createdAt")));
                }
            });
        }

        Set<String> memberTeams = new HashSet<>();
        for (Map<String, Object> project : projects) {
            if (readStrings(project.get("memberIds")).contains(userId)) {
                memberTeams.add(text(project.get("id")));
            }
        }

        List<String> reviewQueueTaskIds = new ArrayList<>();

        for (Map<String, Object> task : tasks) {
            String taskId = text(task.get("id"));
            String teamId = text(task.get("projectId"));
            String assigneeId = text(task.get("assigneeId"));

            if (!"IN_REVIEW".equals(task.get("status"))
                    || !memberTeams.contains(teamId)
                    || userId.equals(assigneeId)) {
                continue;
            }

            boolean alreadyVoted = false;
            for (Map<String, Object> review : taskVotes.getOrDefault(taskId, new ArrayList<>())) {
                if (userId.equals(text(review.get("reviewerId")))
                        && number(review.get("round")) == number(task.get("reviewRound"))) {
                    alreadyVoted = true;
                    break;
                }
            }

            if (!alreadyVoted) {
                reviewQueueTaskIds.add(taskId);
            }
        }

        List<Map<String, Object>> attentionItems =
                buildAttentionItems(assignments, projects, tasks, audit, userId, today, now);

        Map<String, List<Map<String, Object>>> reportRows = buildReportRows(
                assignments, projects, tasks, users, reviews, attentionItems, userId);

        Map<String, Object> result = new HashMap<>();
        result.put("teamCompletion", teamCompletion);
        result.put("teamStatusCounts", teamStatusCounts);
        result.put("assignmentSummaries", assignmentSummaries);
        result.put("memberTaskLoads", memberTaskLoads);
        result.put("taskVotes", taskVotes);
        result.put("reviewQueueTaskIds", reviewQueueTaskIds);
        result.put("attentionItems", attentionItems);
        result.put("reportRows", reportRows);
        result.put("studentPortfolio", buildStudentPortfolio(userId, projects, tasks, progress, today));
        result.put("acceptedResources", buildAcceptedResources(tasks, projects, submissions));
        result.put("unreadNotificationCount", countUnreadNotifications(notifications));
        result.put("openHandoverRequestsByTeam", groupOpenHandovers(handoverRequests, tasks));
        return result;
    }

    private List<Map<String, Object>> buildAcceptedResources(
            List<Map<String, Object>> tasks,
            List<Map<String, Object>> projects,
            List<Map<String, Object>> submissions) {
        Map<String, Map<String, Object>> projectById = new HashMap<>();
        for (Map<String, Object> project : projects) {
            projectById.put(text(project.get("id")), project);
        }

        List<Map<String, Object>> result = new ArrayList<>();

        for (Map<String, Object> task : tasks) {
            if (!"COMPLETED".equals(task.get("status"))) {
                continue;
            }

            Map<String, Object> project = projectById.get(text(task.get("projectId")));
            if (project == null) {
                continue;
            }

            for (Map<String, Object> submission : submissions) {
                if (text(task.get("id")).equals(text(submission.get("taskId")))
                        && number(task.get("reviewRound")) == number(submission.get("round"))) {
                    Map<String, Object> resource = new HashMap<>();
                    resource.put("task", task);
                    resource.put("entry", submission);
                    resource.put("project", project);
                    result.add(resource);
                }
            }
        }

        Collections.sort(result, new Comparator<Map<String, Object>>() {
            @Override
            public int compare(Map<String, Object> first, Map<String, Object> second) {
                Map<String, Object> firstEntry = readMap(first.get("entry"));
                Map<String, Object> secondEntry = readMap(second.get("entry"));
                return text(secondEntry.get("createdAt")).compareTo(text(firstEntry.get("createdAt")));
            }
        });

        return result;
    }

    private Map<String, List<Map<String, Object>>> groupOpenHandovers(
            List<Map<String, Object>> handovers,
            List<Map<String, Object>> tasks) {
        Map<String, String> teamByTask = new HashMap<>();
        for (Map<String, Object> task : tasks) {
            teamByTask.put(text(task.get("id")), text(task.get("projectId")));
        }

        Map<String, List<Map<String, Object>>> result = new HashMap<>();
        for (Map<String, Object> handover : handovers) {
            if (!"OPEN".equals(handover.get("status"))) {
                continue;
            }

            String teamId = teamByTask.get(text(handover.get("taskId")));
            if (teamId == null || teamId.isEmpty()) {
                continue;
            }

            result.computeIfAbsent(teamId, key -> new ArrayList<>()).add(handover);
        }

        return result;
    }

    private int countUnreadNotifications(List<Map<String, Object>> notifications) {
        int count = 0;
        for (Map<String, Object> notification : notifications) {
            Object readAt = notification.get("readAt");
            if (readAt == null || text(readAt).isEmpty()) {
                count++;
            }
        }
        return count;
    }

    private Map<String, Object> buildStudentPortfolio(
            String userId,
            List<Map<String, Object>> projects,
            List<Map<String, Object>> tasks,
            List<Map<String, Object>> progress,
            LocalDate today) {
        List<Map<String, Object>> userTasks = new ArrayList<>();
        List<Map<String, Object>> completedTasks = new ArrayList<>();
        Set<String> assignmentIds = new HashSet<>();
        Map<String, Map<String, Object>> projectById = new HashMap<>();

        for (Map<String, Object> project : projects) {
            projectById.put(text(project.get("id")), project);
        }

        for (Map<String, Object> task : tasks) {
            if (!userId.equals(text(task.get("assigneeId")))) {
                continue;
            }

            userTasks.add(task);
            if ("COMPLETED".equals(task.get("status"))) {
                completedTasks.add(task);
            }

            Map<String, Object> project = projectById.get(text(task.get("projectId")));
            if (project != null) {
                assignmentIds.add(text(project.get("assignmentId")));
            }
        }

        double hours = 0;
        for (Map<String, Object> entry : progress) {
            if (userId.equals(text(entry.get("memberId"))) && entry.get("hours") instanceof Number) {
                hours += ((Number) entry.get("hours")).doubleValue();
            }
        }

        String[] taskTypes = {
                "CODE", "DESIGN", "DOCUMENT", "CALCULATION", "PRESENTATION", "OTHER"
        };
        List<Map<String, Object>> skillRows = new ArrayList<>();

        for (String taskType : taskTypes) {
            boolean declared = false;

            for (Map<String, Object> project : projects) {
                Map<String, Object> skills = readMap(project.get("skills"));
                if (readStrings(skills.get(userId)).contains(taskType)) {
                    declared = true;
                    break;
                }
            }

            int submitted = 0;
            int verified = 0;
            int firstTime = 0;

            for (Map<String, Object> task : userTasks) {
                if (taskType.equals(text(task.get("taskType")))
                        && number(task.get("reviewRound")) > 0) {
                    submitted++;

                    if ("COMPLETED".equals(task.get("status"))) {
                        verified++;
                        if (number(task.get("reviewRound")) == 1) {
                            firstTime++;
                        }
                    }
                }
            }

            Map<String, Object> skill = new HashMap<>();
            skill.put("type", taskType);
            skill.put("declared", declared);
            skill.put("verified", verified);
            skill.put("contradicted", submitted >= 2 && firstTime * 2 < submitted);
            skill.put("submitted", submitted);
            skill.put("firstTime", firstTime);
            skillRows.add(skill);
        }

        Map<String, Object> result = new HashMap<>();
        result.put("tasks", userTasks);
        List<Map<String, Object>> openTasks = new ArrayList<>();
        List<Map<String, Object>> attentionTasks = new ArrayList<>();
        int firstTimeCompleted = 0;
        LocalDate attentionDate = today.plusDays(2);

        for (Map<String, Object> task : userTasks) {
            if (!"COMPLETED".equals(task.get("status"))) {
                openTasks.add(task);
                LocalDate deadline = readDate(task.get("deadline"));
                if (deadline != null && !deadline.isAfter(attentionDate)) {
                    attentionTasks.add(task);
                }
            } else if (number(task.get("reviewRound")) == 1) {
                firstTimeCompleted++;
            }
        }

        Collections.sort(attentionTasks, new Comparator<Map<String, Object>>() {
            @Override
            public int compare(Map<String, Object> first, Map<String, Object> second) {
                return text(first.get("deadline")).compareTo(text(second.get("deadline")));
            }
        });

        result.put("tasks", userTasks);
        result.put("openTasks", openTasks);
        result.put("attentionTasks", attentionTasks);
        result.put("completed", completedTasks);
        result.put("firstTimePercent", completedTasks.isEmpty() ? 0
                : Math.round(firstTimeCompleted * 100.0f / completedTasks.size()));
        result.put("hours", hours);
        result.put("skillRows", skillRows);
        result.put("assignmentCount", assignmentIds.size());
        return result;
    }

    private Map<String, Object> readMap(Object value) {
        Map<String, Object> result = new HashMap<>();
        if (value instanceof Map<?, ?>) {
            for (Map.Entry<?, ?> entry : ((Map<?, ?>) value).entrySet()) {
                result.put(String.valueOf(entry.getKey()), entry.getValue());
            }
        }
        return result;
    }

    private List<Map<String, Object>> buildAttentionItems(
            List<Map<String, Object>> assignments,
            List<Map<String, Object>> projects,
            List<Map<String, Object>> tasks,
            List<Map<String, Object>> audit,
            String teacherId,
            LocalDate today,
            Instant now) {
        Set<String> teacherAssignments = new HashSet<>();

        for (Map<String, Object> assignment : assignments) {
            if (teacherId.equals(text(assignment.get("teacherId")))) {
                teacherAssignments.add(text(assignment.get("id")));
            }
        }

        List<Map<String, Object>> result = new ArrayList<>();

        for (Map<String, Object> project : projects) {
            if (!teacherAssignments.contains(text(project.get("assignmentId")))) {
                continue;
            }

            String teamId = text(project.get("id"));
            String teamName = text(project.get("name"));

            for (Map<String, Object> task : tasksForTeam(tasks, teamId)) {
                String status = text(task.get("status"));
                String taskId = text(task.get("id"));
                String title = text(task.get("title"));
                String memberId = text(task.get("assigneeId"));
                LocalDate deadline = readDate(task.get("deadline"));

                if (!"COMPLETED".equals(status) && deadline != null && deadline.isBefore(today)) {
                    addAttention(result, teamId, memberId, teamName, "HIGH", "Overdue task",
                            title + " passed its deadline (" + deadline.format(DATE_FORMAT) + ").");
                }

                if ("IN_PROGRESS".equals(status)) {
                    String latestActivity = null;

                    for (Map<String, Object> entry : audit) {
                        if (taskId.equals(text(entry.get("taskId")))) {
                            String createdAt = text(entry.get("createdAt"));
                            if (latestActivity == null || createdAt.compareTo(latestActivity) > 0) {
                                latestActivity = createdAt;
                            }
                        }
                    }

                    if (latestActivity == null) {
                        latestActivity = text(task.get("submittedAt"));
                    }
                    if (latestActivity.isEmpty()) {
                        latestActivity = text(task.get("createdAt"));
                    }

                    Instant activityTime = readInstant(latestActivity);
                    if (activityTime != null
                            && activityTime.isBefore(now.minusSeconds(3L * 24 * 60 * 60))) {
                        addAttention(result, teamId, memberId, teamName, "MEDIUM", "Stalled task",
                                "No task activity for 3+ days: " + title + ".");
                    }
                }

                if ("IN_REVIEW".equals(status)) {
                    Instant submittedAt = readInstant(text(task.get("submittedAt")));
                    if (submittedAt != null
                            && submittedAt.isBefore(now.minusSeconds(2L * 24 * 60 * 60))) {
                        addAttention(result, teamId, memberId, teamName, "MEDIUM", "Slow review",
                                "Waiting for votes for 2+ days: " + title + ".");
                    }
                }
            }
        }

        Collections.sort(result, new Comparator<Map<String, Object>>() {
            @Override
            public int compare(Map<String, Object> first, Map<String, Object> second) {
                int firstRank = "HIGH".equals(first.get("level")) ? 0 : 1;
                int secondRank = "HIGH".equals(second.get("level")) ? 0 : 1;
                if (firstRank != secondRank) {
                    return firstRank - secondRank;
                }
                return text(first.get("team")).compareTo(text(second.get("team")));
            }
        });

        return result;
    }

    private void addAttention(List<Map<String, Object>> target,
                              String teamId, String memberId, String teamName,
                              String level, String type, String message) {
        Map<String, Object> item = new HashMap<>();
        item.put("projectId", teamId);
        item.put("memberId", memberId);
        item.put("team", teamName);
        item.put("level", level);
        item.put("type", type);
        item.put("message", message);
        target.add(item);
    }

    private Map<String, List<Map<String, Object>>> buildReportRows(
            List<Map<String, Object>> assignments,
            List<Map<String, Object>> projects,
            List<Map<String, Object>> tasks,
            List<Map<String, Object>> users,
            List<Map<String, Object>> reviews,
            List<Map<String, Object>> attentionItems,
            String teacherId) {
        Map<String, Map<String, Object>> userById = new HashMap<>();
        for (Map<String, Object> user : users) {
            userById.put(text(user.get("id")), user);
        }

        Map<String, List<Map<String, Object>>> result = new HashMap<>();

        for (Map<String, Object> assignment : assignments) {
            String assignmentId = text(assignment.get("id"));
            if (!teacherId.equals(text(assignment.get("teacherId")))) {
                continue;
            }

            List<Map<String, Object>> rows = new ArrayList<>();

            for (Map<String, Object> project : projects) {
                if (!assignmentId.equals(text(project.get("assignmentId")))) {
                    continue;
                }

                String teamId = text(project.get("id"));
                List<Map<String, Object>> teamTasks = tasksForTeam(tasks, teamId);

                for (String memberId : readStrings(project.get("memberIds"))) {
                    List<Map<String, Object>> mine = new ArrayList<>();
                    int completed = 0;
                    int firstTime = 0;
                    int onTime = 0;

                    for (Map<String, Object> task : teamTasks) {
                        if (!memberId.equals(text(task.get("assigneeId")))) {
                            continue;
                        }

                        mine.add(task);
                        if ("COMPLETED".equals(task.get("status"))) {
                            completed++;
                            if (number(task.get("reviewRound")) == 1) {
                                firstTime++;
                            }

                            LocalDate completedDate = readDate(task.get("completedAt"));
                            LocalDate deadline = readDate(task.get("deadline"));
                            if (completedDate != null && deadline != null
                                    && !completedDate.isAfter(deadline)) {
                                onTime++;
                            }
                        }
                    }

                    int reviewsGiven = 0;
                    for (Map<String, Object> review : reviews) {
                        if (!memberId.equals(text(review.get("reviewerId")))) {
                            continue;
                        }

                        for (Map<String, Object> task : teamTasks) {
                            if (text(task.get("id")).equals(text(review.get("taskId")))) {
                                reviewsGiven++;
                                break;
                            }
                        }
                    }

                    int flags = 0;
                    for (Map<String, Object> attention : attentionItems) {
                        if (teamId.equals(text(attention.get("projectId")))
                                && memberId.equals(text(attention.get("memberId")))) {
                            flags++;
                        }
                    }

                    Map<String, Object> person = userById.get(memberId);
                    Map<String, Object> row = new HashMap<>();
                    row.put("team", project.get("name"));
                    row.put("topic", project.get("topic"));
                    row.put("studentId", person == null ? "" : person.getOrDefault("loginId", ""));
                    row.put("name", person == null ? "Unknown member" : person.getOrDefault("name", "Unknown member"));
                    row.put("assigned", mine.size());
                    row.put("completed", completed);
                    row.put("firstTimePercent", completed == 0 ? 0 : Math.round(firstTime * 100.0f / completed));
                    row.put("firstTime", (completed == 0 ? 0 : Math.round(firstTime * 100.0f / completed)) + "%");
                    row.put("onTime", (completed == 0 ? 0 : Math.round(onTime * 100.0f / completed)) + "%");
                    row.put("reviewsGiven", reviewsGiven);
                    row.put("flags", flags);
                    rows.add(row);
                }
            }

            result.put(assignmentId, rows);
        }

        return result;
    }

    private List<Map<String, Object>> tasksForTeam(List<Map<String, Object>> tasks, String teamId) {
        List<Map<String, Object>> result = new ArrayList<>();

        for (Map<String, Object> task : tasks) {
            if (teamId.equals(text(task.get("projectId")))) {
                result.add(task);
            }
        }

        return result;
    }

    private List<Map<String, Object>> readMaps(Object value) {
        List<Map<String, Object>> result = new ArrayList<>();
        if (!(value instanceof List<?>)) {
            return result;
        }

        for (Object item : (List<?>) value) {
            if (item instanceof Map<?, ?>) {
                Map<String, Object> row = new HashMap<>();
                for (Map.Entry<?, ?> entry : ((Map<?, ?>) item).entrySet()) {
                    row.put(String.valueOf(entry.getKey()), entry.getValue());
                }
                result.add(row);
            }
        }

        return result;
    }

    private List<String> readStrings(Object value) {
        List<String> result = new ArrayList<>();
        if (value instanceof List<?>) {
            for (Object item : (List<?>) value) {
                result.add(text(item));
            }
        }
        return result;
    }

    private LocalDate readDate(Object value) {
        String text = text(value);
        if (text.length() >= 10) {
            try {
                return LocalDate.parse(text.substring(0, 10));
            } catch (DateTimeParseException ignored) {
                return null;
            }
        }
        return null;
    }

    private Instant readInstant(String value) {
        if (value == null || value.isEmpty()) {
            return null;
        }

        try {
            return Instant.parse(value);
        } catch (DateTimeParseException ignored) {
            try {
                return java.time.OffsetDateTime.parse(value).toInstant();
            } catch (DateTimeParseException ignoredAgain) {
                return null;
            }
        }
    }

    private int number(Object value) {
        if (value instanceof Number) {
            return ((Number) value).intValue();
        }
        try {
            return Integer.parseInt(text(value));
        } catch (NumberFormatException ignored) {
            return 0;
        }
    }

    private String text(Object value) {
        return value == null ? "" : String.valueOf(value);
    }
}
