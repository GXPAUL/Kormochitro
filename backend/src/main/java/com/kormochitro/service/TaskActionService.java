package com.kormochitro.service;

import com.kormochitro.exception.ApiException;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
public class TaskActionService {

    private final SupabaseService supabaseService;

    public TaskActionService(SupabaseService supabaseService) {
        this.supabaseService = supabaseService;
    }

    public Object createFlexibleTask(String token, UUID teamId, Map<String, Object> input) {
        String title = text(input.get("title")).trim();
        String description = text(input.get("description")).trim();
        String expectedResult = text(input.get("expectedResult")).trim();
        String taskType = text(input.get("taskType")).trim().toUpperCase(Locale.ROOT);
        String deadline = text(input.get("deadline")).trim();
        String assigneeId = text(input.get("assigneeId")).trim();

        if (title.length() < 2 || title.length() > 160) {
            throw new ApiException(400, "Task title must be between 2 and 160 characters.");
        }

        if (description.length() > 2000 || expectedResult.length() > 2000) {
            throw new ApiException(400, "Instructions and expected result must be 2,000 characters or fewer.");
        }

        if (taskType.isEmpty()) {
            taskType = "OTHER";
        }

        if (!isTaskType(taskType)) {
            throw new ApiException(400, "Choose a valid task category.");
        }

        try {
            LocalDate.parse(deadline);
        } catch (DateTimeParseException error) {
            throw new ApiException(400, "Choose a valid task deadline.");
        }

        String cleanAssignee = null;

        if (!assigneeId.isEmpty()) {
            try {
                cleanAssignee = UUID.fromString(assigneeId).toString();
            } catch (IllegalArgumentException error) {
                throw new ApiException(400, "Choose a valid team member.");
            }
        }

        Map<String, Object> task = new HashMap<>();
        task.put("title", title);
        task.put("description", description);
        task.put("expected_result", expectedResult);
        task.put("task_type", taskType);
        task.put("deadline", deadline);
        task.put("assignee_id", cleanAssignee);

        Map<String, Object> parameters = new HashMap<>();
        parameters.put("p_team_id", teamId.toString());
        parameters.put("p_task", task);

        return supabaseService.callRpc(token, "create_flexible_team_task", parameters);
    }

    public Object requestHandover(String token, UUID taskId, Map<String, Object> input) {
        String reason = text(input.get("reason")).trim();

        if (reason.length() < 2 || reason.length() > 500) {
            throw new ApiException(400, "Explain why you need this task handed over (2–500 characters).");
        }

        Map<String, Object> parameters = new HashMap<>();
        parameters.put("p_task_id", taskId.toString());
        parameters.put("p_reason", reason);

        return supabaseService.callRpc(token, "request_task_handover", parameters);
    }

    public Object resolveHandover(String token, UUID requestId, Map<String, Object> input) {
        String assigneeText = text(input.get("newAssigneeId")).trim();
        String note = text(input.get("resolutionNote")).trim();

        UUID newAssigneeId;

        try {
            newAssigneeId = UUID.fromString(assigneeText);
        } catch (IllegalArgumentException error) {
            throw new ApiException(400, "Choose another current team member.");
        }

        Map<String, Object> parameters = new HashMap<>();
        parameters.put("p_request_id", requestId.toString());
        parameters.put("p_new_assignee_id", newAssigneeId.toString());
        parameters.put("p_resolution_note", note);

        return supabaseService.callRpc(token, "resolve_task_handover", parameters);
    }

    public Object logProgress(String token, UUID taskId, Map<String, Object> input) {
        Object hoursValue = input.get("hours");
        String note = text(input.get("note")).trim();

        if (!(hoursValue instanceof Number)) {
            throw new ApiException(400, "Enter valid hours and a progress note.");
        }

        Number hours = (Number) hoursValue;
        double amount = hours.doubleValue();

        if (Double.isNaN(amount) || Double.isInfinite(amount)
                || amount <= 0 || amount > 1000 || note.isEmpty() || note.length() > 2000) {
            throw new ApiException(400, "Enter valid hours and a progress note.");
        }

        Map<String, Object> parameters = new HashMap<>();
        parameters.put("p_task_id", taskId.toString());
        parameters.put("p_hours", hours);
        parameters.put("p_note", note);

        return supabaseService.callRpc(token, "log_task_progress", parameters);
    }

    public Object releasePendingTask(String token, UUID taskId, Map<String, Object> input) {
        String newAssigneeId = readUuid(input.get("newAssigneeId"), "Choose another current team member.");
        String reason = text(input.get("reason")).trim();

        Map<String, Object> parameters = new HashMap<>();
        parameters.put("p_task_id", taskId.toString());
        parameters.put("p_new_assignee_id", newAssigneeId);
        parameters.put("p_assign_reason", reason);

        return supabaseService.callRpc(token, "release_pending_task", parameters);
    }

    public Object reassignTask(String token, UUID taskId, Map<String, Object> input) {
        String newAssigneeId = readUuid(input.get("newAssigneeId"), "Choose a different current team member.");
        String reason = text(input.get("reason")).trim();

        if (reason.isEmpty()) {
            reason = "Team lead reassigned the task.";
        }

        if (reason.length() > 240) {
            throw new ApiException(400, "The reassignment reason is too long.");
        }

        Map<String, Object> parameters = new HashMap<>();
        parameters.put("p_task_id", taskId.toString());
        parameters.put("p_new_assignee_id", newAssigneeId);
        parameters.put("p_reason", reason);

        return supabaseService.callRpc(token, "reassign_team_task", parameters);
    }

    public Object addTask(String token, UUID teamId, Map<String, Object> input) {
        Map<String, Object> task = cleanTask(input, true);

        Map<String, Object> parameters = new HashMap<>();
        parameters.put("p_team_id", teamId.toString());
        parameters.put("p_task", task);

        return supabaseService.callRpc(token, "add_team_task", parameters);
    }

    public Object addTaskParts(String token, UUID teamId, Map<String, Object> input) {
        Object value = input.get("tasks");

        if (!(value instanceof java.util.List<?>)) {
            throw new ApiException(400, "Task parts must be a list.");
        }

        java.util.List<?> sourceTasks = (java.util.List<?>) value;

        if (sourceTasks.isEmpty()) {
            throw new ApiException(400, "Add at least one task part.");
        }

        java.util.List<Map<String, Object>> tasks = new java.util.ArrayList<>();
        java.util.Set<String> assignees = new java.util.HashSet<>();

        for (int i = 0; i < sourceTasks.size(); i++) {
            Map<String, Object> source = readTask(sourceTasks.get(i), i);
            Map<String, Object> task = cleanTask(source, false);
            String assigneeId = String.valueOf(task.get("assignee_id"));

            if (assignees.contains(assigneeId)) {
                throw new ApiException(400, "Each team member must receive exactly one part.");
            }

            assignees.add(assigneeId);
            tasks.add(task);
        }

        Map<String, Object> parameters = new HashMap<>();
        parameters.put("p_team_id", teamId.toString());
        parameters.put("p_tasks", tasks);

        return supabaseService.callRpc(token, "add_team_task_parts", parameters);
    }

    public Object submitTask(String token, UUID taskId, Map<String, Object> input) {
        String storagePath = text(input.get("storagePath")).trim();
        String fileName = text(input.get("fileName")).trim();
        String mimeType = text(input.get("mimeType")).trim();
        String externalUrl = text(input.get("externalUrl")).trim();
        String note = text(input.get("note")).trim();

        if (storagePath.isEmpty() && externalUrl.isEmpty()) {
            throw new ApiException(400, "Upload a file or add a web link before submitting.");
        }

        if (externalUrl.length() > 2048) {
            throw new ApiException(400, "The web link is too long.");
        }

        if (!externalUrl.isEmpty()) {
            try {
                java.net.URI uri = new java.net.URI(externalUrl);

                if ((! "http".equalsIgnoreCase(uri.getScheme())
                        && ! "https".equalsIgnoreCase(uri.getScheme()))
                        || uri.getHost() == null
                        || externalUrl.matches(".*\\\\s+.*")) {
                    throw new ApiException(400, "Enter a valid web link beginning with http:// or https://.");
                }
            } catch (java.net.URISyntaxException error) {
                throw new ApiException(400, "Enter a valid web link beginning with http:// or https://.");
            }
        }

        if (note.length() > 2000) {
            throw new ApiException(400, "Submission note must be 2,000 characters or fewer.");
        }

        if (!storagePath.isEmpty()) {
            String[] pathParts = storagePath.split("/");

            if (pathParts.length != 5 || !pathParts[2].equals(taskId.toString())
                    || storagePath.contains("..") || fileName.isEmpty()
                    || fileName.length() > 160 || !isSubmissionMimeType(mimeType)) {
                throw new ApiException(400, "The uploaded file details are invalid.");
            }

            String userId = supabaseService.getAuthenticatedUserId(token);

            if (!pathParts[3].equals(userId)) {
                throw new ApiException(403, "The uploaded file does not belong to your account.");
            }
        } else if (!fileName.isEmpty() || !mimeType.isEmpty()) {
            throw new ApiException(400, "File details were provided without a stored file.");
        }

        Map<String, Object> parameters = new HashMap<>();
        parameters.put("p_task_id", taskId.toString());
        parameters.put("p_storage_path", storagePath.isEmpty() ? null : storagePath);
        parameters.put("p_file_name", fileName.isEmpty() ? null : fileName);
        parameters.put("p_mime_type", mimeType.isEmpty() ? null : mimeType);
        parameters.put("p_external_url", externalUrl.isEmpty() ? null : externalUrl);
        parameters.put("p_note", note);

        return supabaseService.callRpc(token, "submit_task_with_evidence", parameters);
    }

    private boolean isSubmissionMimeType(String mimeType) {
        return mimeType.equals("application/pdf")
                || mimeType.equals("application/msword")
                || mimeType.equals("application/vnd.openxmlformats-officedocument.wordprocessingml.document")
                || mimeType.equals("application/vnd.ms-powerpoint")
                || mimeType.equals("application/vnd.openxmlformats-officedocument.presentationml.presentation")
                || mimeType.equals("application/vnd.oasis.opendocument.text")
                || mimeType.equals("application/vnd.oasis.opendocument.presentation");
    }

    public Object castReviewVote(String token, UUID taskId, Map<String, Object> input) {
        String decision = text(input.get("decision")).trim().toUpperCase(Locale.ROOT);
        String comment = text(input.get("comment")).trim();

        if (!decision.equals("ACCEPT")
                && !decision.equals("NEEDS_CHANGES")
                && !decision.equals("REJECT")) {
            throw new ApiException(400, "Choose a valid review decision.");
        }

        if (!decision.equals("ACCEPT") && comment.isEmpty()) {
            throw new ApiException(400, "Add a comment when requesting changes or rejecting work.");
        }

        Map<String, Object> parameters = new HashMap<>();
        parameters.put("p_task_id", taskId.toString());
        parameters.put("p_decision", decision);
        parameters.put("p_comment", comment);

        return supabaseService.callRpc(token, "cast_task_review_vote", parameters);
    }

    public Object teacherDecision(String token, UUID taskId, Map<String, Object> input) {
        String decision = text(input.get("decision")).trim().toUpperCase(Locale.ROOT);
        String note = text(input.get("note")).trim();

        if (!decision.equals("ACCEPT") && !decision.equals("RETURN")) {
            throw new ApiException(400, "Choose Accept or Return.");
        }

        if (note.isEmpty()) {
            throw new ApiException(400, "Enter a reason for the teacher decision.");
        }

        Map<String, Object> parameters = new HashMap<>();
        parameters.put("p_task_id", taskId.toString());
        parameters.put("p_decision", decision);
        parameters.put("p_note", note);

        return supabaseService.callRpc(token, "teacher_override_task", parameters);
    }

    private Map<String, Object> cleanTask(Map<String, Object> input, boolean requireEffort) {
        String title = text(input.get("title")).trim();
        String description = text(input.get("description"));
        String taskType = text(input.get("task_type")).trim().toUpperCase(Locale.ROOT);
        String deadline = text(input.get("deadline")).trim();
        String assignReason = text(input.get("assign_reason"));
        String assigneeId = readUuid(input.get("assignee_id"), "Assign the task to a team member.");

        if (title.length() < 2 || title.length() > 160) {
            throw new ApiException(400, "Task title must be between 2 and 160 characters.");
        }

        if (!isTaskType(taskType)) {
            throw new ApiException(400, "Choose a valid task category.");
        }

        try {
            LocalDate.parse(deadline);
        } catch (DateTimeParseException error) {
            throw new ApiException(400, "Choose a valid task deadline.");
        }

        Map<String, Object> task = new HashMap<>();
        task.put("title", title);
        task.put("description", description);
        task.put("task_type", taskType);
        task.put("deadline", deadline);
        task.put("assignee_id", assigneeId);
        task.put("assign_reason", assignReason);

        if (requireEffort) {
            Object effortValue = input.get("effort_points");

            if (!(effortValue instanceof Number)) {
                throw new ApiException(400, "Effort points must be a whole number from 1 to 8.");
            }

            Number number = (Number) effortValue;
            double amount = number.doubleValue();
            int effort = number.intValue();

            if (Double.isNaN(amount) || Double.isInfinite(amount)
                    || amount != effort || effort < 1 || effort > 8) {
                throw new ApiException(400, "Effort points must be a whole number from 1 to 8.");
            }

            task.put("effort_points", effort);
        } else {
            task.put("effort_points", 1);
        }

        return task;
    }

    private Map<String, Object> readTask(Object value, int index) {
        if (!(value instanceof Map<?, ?>)) {
            throw new ApiException(400, "Task part " + (index + 1) + " has invalid details.");
        }

        Map<String, Object> result = new HashMap<>();
        Map<?, ?> source = (Map<?, ?>) value;

        for (Map.Entry<?, ?> entry : source.entrySet()) {
            result.put(String.valueOf(entry.getKey()), entry.getValue());
        }

        return result;
    }

    private String readUuid(Object value, String message) {
        try {
            return UUID.fromString(text(value).trim()).toString();
        } catch (IllegalArgumentException error) {
            throw new ApiException(400, message);
        }
    }

    private boolean isTaskType(String value) {
        return value.equals("CODE")
                || value.equals("DESIGN")
                || value.equals("DOCUMENT")
                || value.equals("CALCULATION")
                || value.equals("PRESENTATION")
                || value.equals("OTHER");
    }

    private String text(Object value) {
        return value == null ? "" : String.valueOf(value);
    }
}
